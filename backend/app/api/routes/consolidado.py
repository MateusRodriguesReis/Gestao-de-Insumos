"""Consolidação de solicitações por período e envio unificado a fornecedores."""
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Dict, List, Tuple, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.api.deps import require_perfil, require_write
from app.api.routes.periodos import _to_out
from app.api.routes.resources import _envio_to_out, _itens_enviaveis, _tem_provisorio_pendente
from app.models import (
    PeriodoSolicitacao, PeriodoCategoria, Solicitacao, ItemSolicitacao, PedidoCompra, ItemPedido,
    SolicitacaoFornecedor, ItemFornecedor, Fornecedor, Produto, Estoque,
)
from app.schemas import (
    ConsolidadoOut, DocenteResumoOut, ItemConsolidadoOut, ItemConsolidadoDetalheOut,
    PedidoCompraOut, ItemPedidoOut, ProdutoOut, EnviarFornecedoresRequest,
    SolicitacaoFornecedorOut,
)
from app.services.notificacoes import criar_notificacao

router = APIRouter()

# Solicitações consideradas no consolidado (demanda do período)
STATUS_CONSOLIDADO = ("enviada", "em_analise", "aprovada")
# Apenas aprovadas entram no pedido ao fornecedor e na checagem de provisórios bloqueantes
STATUS_PEDIDO_FORNECEDOR = ("aprovada",)


def _carregar_periodo(db: Session, periodo_id: str) -> PeriodoSolicitacao:
    p = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    ).filter(PeriodoSolicitacao.id == periodo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Período não encontrado")
    return p


def _carregar_solicitacoes(db: Session, periodo_id: str) -> List[Solicitacao]:
    return db.query(Solicitacao).options(
        joinedload(Solicitacao.docente),
        joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.categoria),
        joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.apresentacao_opcao),
        joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.unidade_opcao),
        joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.unidade_opcao),
        joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.categoria_sugerida),
    ).filter(Solicitacao.periodo_id == periodo_id).all()


_PRODUTO_OPTS = (
    joinedload(Produto.categoria),
    joinedload(Produto.apresentacao_opcao),
    joinedload(Produto.unidade_opcao),
)


def _tem_provisorios_periodo(solicitacoes: List[Solicitacao]) -> bool:
    for sol in solicitacoes:
        if sol.status not in STATUS_PEDIDO_FORNECEDOR:
            continue
        if _tem_provisorio_pendente(sol):
            return True
    return False


def _estoque_disponivel_produto(db: Session, produto_id: str) -> Decimal:
    lotes = db.query(Estoque).filter(
        Estoque.produto_id == produto_id,
        Estoque.quantidade_atual > 0,
        Estoque.data_validade >= date.today(),
        Estoque.status.in_(["normal", "proximo_vencimento", "checado"]),
    ).all()
    return Decimal(str(sum(float(e.quantidade_atual) for e in lotes)))


def _chave_consolidado_item(it: ItemSolicitacao) -> Optional[str]:
    if it.produto_id:
        return it.produto_id
    if it.sugerido and it.sugestao_status == "aprovada":
        nome = (it.produto_nome or "").strip().lower()
        un = it.unidade_medida_id or ""
        ap = it.apresentacao_id or ""
        return f"sug:{nome}:{un}:{ap}"
    return None


def _calcular_consolidado(db: Session, solicitacoes: List[Solicitacao]) -> Tuple[List[ItemConsolidadoOut], bool]:
    grupos: Dict[str, dict] = {}
    tem_itens = False

    for sol in solicitacoes:
        if sol.status not in STATUS_CONSOLIDADO:
            continue
        docente_nome = sol.docente.nome if sol.docente else "Desconhecido"
        for it in _itens_enviaveis(sol):
            qtd_sol = Decimal(str(it.quantidade_solicitada or 0))
            if qtd_sol <= 0:
                continue
            key = _chave_consolidado_item(it)
            if not key:
                continue
            tem_itens = True
            if key not in grupos:
                prod = it.produto
                cat_nome = None
                if prod and prod.categoria:
                    cat_nome = prod.categoria.nome
                elif it.categoria_sugerida:
                    cat_nome = it.categoria_sugerida.nome
                grupos[key] = {
                    "produto_id": it.produto_id or key,
                    "produto_nome": prod.nome if prod else (it.produto_nome or "—"),
                    "apresentacao": prod.apresentacao if prod else None,
                    "unidade_medida": prod.unidade_medida if prod else (
                        it.unidade_opcao.nome if it.unidade_opcao else None
                    ),
                    "categoria_nome": cat_nome,
                    "quantidade_solicitada": Decimal("0"),
                    "produto_id_real": it.produto_id,
                    "detalhe_docentes": [],
                }
            grupos[key]["quantidade_solicitada"] += qtd_sol
            grupos[key]["detalhe_docentes"].append(
                ItemConsolidadoDetalheOut(
                    docente_nome=docente_nome,
                    quantidade=qtd_sol,
                    observacao=it.observacao.strip() if it.observacao and it.observacao.strip() else None,
                )
            )

    itens_out: List[ItemConsolidadoOut] = []
    for g in sorted(
        grupos.values(),
        key=lambda x: (x["categoria_nome"] or "Sem categoria", x["produto_nome"]),
    ):
        pid = g.get("produto_id_real")
        q_sol = g["quantidade_solicitada"]
        if pid:
            est = _estoque_disponivel_produto(db, pid)
            q_comprar = max(Decimal("0"), q_sol - est)
            q_estoque = q_sol - q_comprar
        else:
            q_comprar = q_sol
            q_estoque = Decimal("0")
        itens_out.append(ItemConsolidadoOut(
            produto_id=g["produto_id"],
            produto_nome=g["produto_nome"],
            apresentacao=g["apresentacao"],
            unidade_medida=g["unidade_medida"],
            categoria_nome=g["categoria_nome"],
            quantidade_total=q_sol,
            quantidade_estoque=q_estoque,
            quantidade_comprar=q_comprar,
            detalhe_docentes=g["detalhe_docentes"],
        ))

    tem_compra = any(i.quantidade_comprar > 0 for i in itens_out)
    return itens_out, tem_itens and tem_compra


def _pedido_to_out(pedido: PedidoCompra) -> PedidoCompraOut:
    itens = []
    for ip in pedido.itens:
        prod_out = ProdutoOut.model_validate(ip.produto) if ip.produto else None
        itens.append(ItemPedidoOut(
            id=ip.id,
            produto_id=ip.produto_id,
            produto=prod_out,
            quantidade_total=ip.quantidade_total,
            quantidade_estoque=ip.quantidade_estoque,
            quantidade_necessaria=ip.quantidade_necessaria,
        ))
    return PedidoCompraOut(
        id=pedido.id,
        criado_por=pedido.criado_por,
        periodo_id=pedido.periodo_id,
        mes=pedido.mes,
        ano=pedido.ano,
        status=pedido.status,
        criado_em=pedido.criado_em,
        itens=itens,
    )


def _sync_pedido_compra(
    db: Session,
    periodo: PeriodoSolicitacao,
    solicitacoes: List[Solicitacao],
    criado_por: str,
    itens_consolidados: List[ItemConsolidadoOut],
) -> PedidoCompra:
    hoje = date.today()
    pedido = db.query(PedidoCompra).options(
        joinedload(PedidoCompra.itens)
    ).filter(PedidoCompra.periodo_id == periodo.id).first()

    if not pedido:
        pedido = PedidoCompra(
            id=str(uuid.uuid4()),
            criado_por=criado_por,
            periodo_id=periodo.id,
            mes=hoje.month,
            ano=hoje.year,
            status="em_cotacao",
        )
        db.add(pedido)
        db.flush()
    else:
        for ip in list(pedido.itens):
            db.delete(ip)
        db.flush()

    for item in itens_consolidados:
        if item.quantidade_comprar <= 0:
            continue
        pid = item.produto_id
        if not pid or str(pid).startswith("sug:"):
            continue
        db.add(ItemPedido(
            id=str(uuid.uuid4()),
            pedido_id=pedido.id,
            produto_id=pid,
            quantidade_necessaria=item.quantidade_comprar,
            quantidade_estoque=Decimal("0"),
            quantidade_total=item.quantidade_comprar,
        ))
    pedido.status = "em_cotacao"
    db.flush()
    db.refresh(pedido)
    return db.query(PedidoCompra).options(
        joinedload(PedidoCompra.itens).joinedload(ItemPedido.produto).joinedload(Produto.apresentacao_opcao),
        joinedload(PedidoCompra.itens).joinedload(ItemPedido.produto).joinedload(Produto.unidade_opcao),
    ).filter(PedidoCompra.id == pedido.id).first()


def _listar_envios_periodo(db: Session, pedido_id: str) -> List[SolicitacaoFornecedorOut]:
    envios = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.pedido_compra).joinedload(PedidoCompra.periodo),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_pedido)
            .joinedload(ItemPedido.produto),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_solicitacao)
            .joinedload(ItemSolicitacao.produto),
    ).filter(SolicitacaoFornecedor.pedido_compra_id == pedido_id).all()
    return [_envio_to_out(e) for e in envios]


def _montar_consolidado(db: Session, periodo_id: str) -> ConsolidadoOut:
    periodo = _carregar_periodo(db, periodo_id)
    solicitacoes = _carregar_solicitacoes(db, periodo_id)

    docentes = [
        DocenteResumoOut(
            solicitacao_id=sol.id,
            docente_id=sol.docente_id,
            docente_nome=sol.docente.nome if sol.docente else "—",
            status=sol.status,
            qtd_itens=len(sol.itens),
        )
        for sol in sorted(solicitacoes, key=lambda s: (s.docente.nome if s.docente else ""))
        if sol.status in STATUS_CONSOLIDADO
    ]

    itens, tem_compra = _calcular_consolidado(db, solicitacoes)
    tem_provisorios = _tem_provisorios_periodo(solicitacoes)
    docentes_aprovados = sum(1 for s in solicitacoes if s.status in STATUS_PEDIDO_FORNECEDOR)
    docentes_no_periodo = sum(1 for s in solicitacoes if s.status in STATUS_CONSOLIDADO)

    pedido = db.query(PedidoCompra).options(
        joinedload(PedidoCompra.itens).joinedload(ItemPedido.produto).joinedload(Produto.apresentacao_opcao),
        joinedload(PedidoCompra.itens).joinedload(ItemPedido.produto).joinedload(Produto.unidade_opcao),
    ).filter(PedidoCompra.periodo_id == periodo_id).first()

    envios: List[SolicitacaoFornecedorOut] = []
    if pedido:
        envios = _listar_envios_periodo(db, pedido.id)

    return ConsolidadoOut(
        periodo=_to_out(periodo),
        docentes=docentes,
        itens=itens,
        pedido_compra=_pedido_to_out(pedido) if pedido else None,
        envios_fornecedor=envios,
        tem_provisorios_pendentes=tem_provisorios,
        pode_enviar=not tem_provisorios and tem_compra,
        docentes_enviados=docentes_aprovados,
        docentes_total=docentes_no_periodo,
    )


@router.get("/{periodo_id}/consolidado", response_model=ConsolidadoOut)
def obter_consolidado(
    periodo_id: str,
    db: Session = Depends(get_db),
    _=Depends(require_perfil("admin", "direcao", "coordenacao")),
):
    try:
        return _montar_consolidado(db, periodo_id)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao consolidar período: {exc}") from exc


@router.get("/{periodo_id}/fornecedores", response_model=List[SolicitacaoFornecedorOut])
def listar_fornecedores_periodo(
    periodo_id: str,
    db: Session = Depends(get_db),
    _=Depends(require_perfil("admin", "direcao", "coordenacao")),
):
    pedido = db.query(PedidoCompra).filter(PedidoCompra.periodo_id == periodo_id).first()
    if not pedido:
        return []
    return _listar_envios_periodo(db, pedido.id)


@router.post("/{periodo_id}/enviar-fornecedores", response_model=List[SolicitacaoFornecedorOut])
def enviar_fornecedores_periodo(
    periodo_id: str,
    payload: EnviarFornecedoresRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_write("direcao")),
):
    if not payload.fornecedor_ids:
        raise HTTPException(status_code=422, detail="Selecione ao menos um fornecedor")

    periodo = _carregar_periodo(db, periodo_id)
    solicitacoes = _carregar_solicitacoes(db, periodo_id)

    if _tem_provisorios_periodo(solicitacoes):
        raise HTTPException(
            status_code=400,
            detail="Existem itens provisórios pendentes de análise neste período",
        )

    itens_consolidados, tem_compra = _calcular_consolidado(db, solicitacoes)
    if not tem_compra:
        raise HTTPException(status_code=400, detail="Nenhum item válido para envio neste período")

    pedido = _sync_pedido_compra(db, periodo, solicitacoes, current_user.id, itens_consolidados)

    for forn_id in payload.fornecedor_ids:
        forn = db.query(Fornecedor).filter(Fornecedor.id == forn_id).first()
        if not forn:
            raise HTTPException(status_code=404, detail=f"Fornecedor {forn_id} não encontrado")

        envio = db.query(SolicitacaoFornecedor).filter(
            SolicitacaoFornecedor.pedido_compra_id == pedido.id,
            SolicitacaoFornecedor.fornecedor_id == forn_id,
        ).first()
        if not envio:
            envio = SolicitacaoFornecedor(
                id=str(uuid.uuid4()),
                pedido_compra_id=pedido.id,
                fornecedor_id=forn_id,
                status="enviada",
            )
            db.add(envio)
            db.flush()

        existentes = {
            r.item_pedido_id
            for r in db.query(ItemFornecedor).filter(
                ItemFornecedor.solicitacao_fornecedor_id == envio.id
            ).all()
            if r.item_pedido_id
        }
        for ip in pedido.itens:
            if ip.id not in existentes:
                db.add(ItemFornecedor(
                    id=str(uuid.uuid4()),
                    solicitacao_fornecedor_id=envio.id,
                    item_pedido_id=ip.id,
                ))

        if forn.usuario_id:
            criar_notificacao(
                db,
                usuario_id=forn.usuario_id,
                tipo="solicitacao_fornecedor",
                titulo="Novo pedido consolidado",
                mensagem=f"Pedido do período {periodo.nome} aguardando sua cotação.",
                referencia_tipo="solicitacao_fornecedor",
                referencia_id=envio.id,
            )

    for sol in solicitacoes:
        if sol.status in STATUS_CONSOLIDADO:
            sol.status = "aprovada"
            criar_notificacao(
                db,
                usuario_id=sol.docente_id,
                tipo="solicitacao_fornecedor",
                titulo="Solicitação aprovada",
                mensagem=f"Sua solicitação do período {periodo.nome} foi aprovada e incluída no pedido enviado aos fornecedores.",
                referencia_tipo="solicitacao",
                referencia_id=sol.id,
            )

    db.commit()
    return _listar_envios_periodo(db, pedido.id)


@router.post("/{periodo_id}/reenviar-fornecedor", response_model=List[SolicitacaoFornecedorOut])
def reenviar_fornecedor_periodo(
    periodo_id: str,
    fornecedor_id: str = Query(...),
    db: Session = Depends(get_db),
    _=Depends(require_write("direcao")),
):
    pedido = db.query(PedidoCompra).filter(PedidoCompra.periodo_id == periodo_id).first()
    if not pedido:
        raise HTTPException(status_code=404, detail="Pedido consolidado não encontrado")

    envio = db.query(SolicitacaoFornecedor).filter(
        SolicitacaoFornecedor.pedido_compra_id == pedido.id,
        SolicitacaoFornecedor.fornecedor_id == fornecedor_id,
    ).first()
    if not envio:
        raise HTTPException(status_code=404, detail="Envio não encontrado")
    if envio.status != "rejeitada":
        raise HTTPException(status_code=400, detail="Só é possível reenviar cotações rejeitadas")

    envio.status = "enviada"
    envio.observacao_rejeicao = None
    envio.reenviado_em = datetime.utcnow()
    envio.respondido_em = None
    for item in envio.itens:
        item.pode_entregar = None
        item.quantidade_entregavel = None
        item.preco_unitario = None
        item.preco_total = None
        item.observacao = None
    db.commit()
    return _listar_envios_periodo(db, pedido.id)
