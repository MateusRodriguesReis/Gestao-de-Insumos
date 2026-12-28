"""Rotas principais de recursos do domínio.

Agrupa endpoints de solicitações, estoque, aquisições, fornecedores e relatórios.
"""
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from typing import List, Optional, Dict
from datetime import date, datetime, timedelta
from decimal import Decimal
from app.db.session import get_db
from app.api.deps import get_current_user, require_perfil, require_write
from app.models import (
    Solicitacao, ItemSolicitacao, Estoque, MovimentacaoEstoque,
    AquisicaoDireta, Fornecedor, Usuario, Produto,
    SolicitacaoFornecedor, ItemFornecedor, PeriodoSolicitacao, PeriodoCategoria,
    PedidoCompra, ItemPedido,
)
from app.schemas import (
    SolicitacaoCreate, SolicitacaoOut, ItemSolicitacaoCreate, ItemSolicitacaoUpdate, ItemSolicitacaoOut,
    SolicitacaoItensLote,
    EstoqueCreate, EstoqueOut, EstoqueChecarRequest, MovimentacaoCreate, MovimentacaoOut,
    AquisicaoCreate, AquisicaoOut,
    FornecedorCreate, FornecedorUpdate, FornecedorOut,
    AprovarSugestaoRequest,
    EnviarFornecedoresRequest, SolicitacaoFornecedorOut, ItemFornecedorOut,
    PeriodoOut, UsuarioOut,
    CustoDocenteOut, CustoDocenteItemOut,
    ReceberEnvioIn,
    SolicitarMovimentacaoIn,
    OperacaoItensIn,
    OrganizacaoPeriodoOut,
    OrganizacaoDocenteOut,
    OrganizacaoItemOut,
)
from app.services.notificacoes import criar_notificacao, notificar_perfis
from app.services.organizacao_cozinha import (
    montar_organizacao_periodo,
)
from app.services.produto_opcoes import (
    get_or_create_unidade,
    get_or_create_apresentacao,
    validar_apresentacao_id,
    validar_unidade_id,
    buscar_produto_duplicado,
    garantir_produto_unico,
)
from app.api.routes.periodos import get_categorias_permitidas_ids, _to_out as periodo_to_out
from app.core.security import get_password_hash
import os
import uuid

# ── Solicitações ──────────────────────────────────────────────────────────────

router_sol = APIRouter()

_SOLICITACAO_LOAD_OPTS = (
    joinedload(Solicitacao.docente),
    joinedload(Solicitacao.periodo).joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.categoria),
    joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.apresentacao_opcao),
    joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.unidade_opcao),
    joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.unidade_opcao),
    joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.apresentacao_opcao),
    joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.categoria_sugerida),
)

_PRODUTO_ITEM_OPTS = (
    joinedload(ItemSolicitacao.produto).joinedload(Produto.categoria),
    joinedload(ItemSolicitacao.produto).joinedload(Produto.apresentacao_opcao),
    joinedload(ItemSolicitacao.produto).joinedload(Produto.unidade_opcao),
    joinedload(ItemSolicitacao.unidade_opcao),
    joinedload(ItemSolicitacao.apresentacao_opcao),
    joinedload(ItemSolicitacao.categoria_sugerida),
)

_PRODUTO_ESTOQUE_OPTS = (
    joinedload(Estoque.produto).joinedload(Produto.categoria),
    joinedload(Estoque.produto).joinedload(Produto.apresentacao_opcao),
    joinedload(Estoque.produto).joinedload(Produto.unidade_opcao),
)


def _sort_itens_por_categoria(itens: List[ItemSolicitacao]) -> List[ItemSolicitacao]:
    def key(it: ItemSolicitacao):
        cat = ""
        nome = it.produto_nome or ""
        if it.produto:
            nome = it.produto.nome or nome
            if it.produto.categoria:
                cat = it.produto.categoria.nome or ""
        if not cat:
            cat = "Sem categoria"
        return (cat, nome)

    return sorted(itens, key=key)


def _item_solicitacao_to_out(item: ItemSolicitacao) -> ItemSolicitacaoOut:
    apres = item.apresentacao_opcao.nome if item.apresentacao_opcao else None
    unid = item.unidade_opcao.nome if item.unidade_opcao else None
    cat_nome = item.categoria_sugerida.nome if item.categoria_sugerida else None
    if item.produto:
        if not apres:
            apres = item.produto.apresentacao
        if not unid:
            unid = item.produto.unidade_medida
    out = ItemSolicitacaoOut.model_validate(item)
    out.apresentacao = apres
    out.unidade_medida = unid
    out.categoria_nome = cat_nome
    return out


def _solicitacao_to_out(sol: Solicitacao) -> SolicitacaoOut:
    """Serializa solicitação sem confundir PeriodoCategoria com CategoriaOut."""
    itens_ordenados = _sort_itens_por_categoria(sol.itens or [])
    out = SolicitacaoOut(
        id=sol.id,
        docente_id=sol.docente_id,
        periodo_id=sol.periodo_id,
        mes=sol.mes,
        ano=sol.ano,
        status=sol.status,
        criado_em=sol.criado_em,
        itens=[_item_solicitacao_to_out(i) for i in itens_ordenados],
    )
    if sol.docente:
        out.docente = UsuarioOut.model_validate(sol.docente)
    if sol.periodo:
        out.periodo = periodo_to_out(sol.periodo)
    return out


def _carregar_solicitacao(db: Session, sol_id: str) -> Optional[Solicitacao]:
    return db.query(Solicitacao).options(*_SOLICITACAO_LOAD_OPTS).filter(Solicitacao.id == sol_id).first()


@router_sol.get("", response_model=List[SolicitacaoOut])
def listar(
    mes: Optional[int] = None,
    ano: Optional[int] = None,
    periodo_id: Optional[str] = None,
    status: Optional[str] = None,
    docente_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = db.query(Solicitacao).options(*_SOLICITACAO_LOAD_OPTS)
    if current_user.perfil == "docente":
        q = q.filter(Solicitacao.docente_id == current_user.id)
    elif current_user.perfil == "coordenacao" and docente_id:
        q = q.filter(Solicitacao.docente_id == docente_id)
    elif docente_id:
        q = q.filter(Solicitacao.docente_id == docente_id)
    if mes:
        q = q.filter(Solicitacao.mes == mes)
    if ano:
        q = q.filter(Solicitacao.ano == ano)
    if periodo_id:
        q = q.filter(Solicitacao.periodo_id == periodo_id)
    if status:
        q = q.filter(Solicitacao.status == status)
    sols = q.order_by(Solicitacao.criado_em.desc()).all()
    return [_solicitacao_to_out(sol) for sol in sols]


@router_sol.post("", response_model=SolicitacaoOut, status_code=201)
def criar(payload: SolicitacaoCreate, db: Session = Depends(get_db), current_user=Depends(require_perfil("docente", "direcao", "coordenacao"))):
    sol = Solicitacao(
        id=str(uuid.uuid4()),
        docente_id=current_user.id,
        periodo_id=payload.periodo_id,
        mes=payload.mes,
        ano=payload.ano,
    )
    db.add(sol)
    db.commit()
    sol = _carregar_solicitacao(db, sol.id)
    if not sol:
        raise HTTPException(status_code=500, detail="Erro ao criar solicitação")
    return _solicitacao_to_out(sol)


@router_sol.get("/{sol_id}", response_model=SolicitacaoOut)
def obter(
    sol_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sol = _carregar_solicitacao(db, sol_id)
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if current_user.perfil == "docente" and sol.docente_id != current_user.id:
        raise HTTPException(status_code=403, detail="Sem permissão")
    return _solicitacao_to_out(sol)


STATUS_FINALIZADOS = ("aprovada", "rejeitada")
PERFIS_SOLICITANTE = ("docente", "coordenacao")


def _eh_solicitante(user) -> bool:
    return user.perfil in PERFIS_SOLICITANTE


def _pode_editar_solicitacao(sol, user):
    if sol.status in STATUS_FINALIZADOS:
        return False
    if user.perfil in ("admin", "direcao"):
        return True
    if _eh_solicitante(user) and sol.docente_id == user.id and sol.status == "rascunho":
        return True
    return False


def _tem_provisorio_pendente(sol: Solicitacao) -> bool:
    return any(it.sugerido and it.sugestao_status == "pendente" for it in sol.itens)


def _resolver_unidade_id(db: Session, unidade_medida_id: Optional[str], unidade_medida: Optional[str]) -> Optional[str]:
    if unidade_medida_id:
        return validar_unidade_id(db, unidade_medida_id)
    if unidade_medida:
        return get_or_create_unidade(db, unidade_medida)
    return None


def _resolver_apresentacao_id(
    db: Session,
    apresentacao_id: Optional[str],
    apresentacao_nome: Optional[str] = None,
) -> Optional[str]:
    if apresentacao_id:
        return validar_apresentacao_id(db, apresentacao_id)
    if apresentacao_nome and str(apresentacao_nome).strip():
        return get_or_create_apresentacao(db, apresentacao_nome.strip())
    return None


PERFIS_GERENCIAR_PROVISORIOS = ("admin", "direcao")


def _dono_solicitacao_e_docente(db: Session, sol: Solicitacao) -> bool:
    if sol.docente:
        return sol.docente.perfil == "docente"
    owner = db.query(Usuario).filter(Usuario.id == sol.docente_id).first()
    return bool(owner and owner.perfil == "docente")


def _pode_alterar_status_como_gestor(db: Session, sol: Solicitacao, user) -> bool:
    if user.perfil in ("admin", "direcao"):
        return True
    if user.perfil == "coordenacao":
        return _dono_solicitacao_e_docente(db, sol)
    return False


def _pode_gerenciar_provisorios(user) -> bool:
    return user.perfil in PERFIS_GERENCIAR_PROVISORIOS


def _pode_editar_provisorio_gerencial(sol: Solicitacao, user) -> bool:
    if sol.status in STATUS_FINALIZADOS:
        return False
    return _pode_gerenciar_provisorios(user)


def _pode_editar_item_sugerido(item: ItemSolicitacao, user) -> bool:
    if not item.sugerido:
        return False
    if item.sugestao_status in (None, "pendente"):
        return True
    return user.perfil in PERFIS_GERENCIAR_PROVISORIOS


def _carregar_item_out(db: Session, item_id: str) -> ItemSolicitacao:
    item = db.query(ItemSolicitacao).options(*_PRODUTO_ITEM_OPTS).filter(ItemSolicitacao.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    return item


@router_sol.post("/{sol_id}/itens", response_model=ItemSolicitacaoOut, status_code=201)
def adicionar_item(
    sol_id: str,
    payload: ItemSolicitacaoCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sol = db.query(Solicitacao).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if not _pode_editar_solicitacao(sol, current_user):
        raise HTTPException(status_code=403, detail="Sem permissão para editar esta solicitação")

    if payload.produto_id and sol.periodo_id:
        periodo = db.query(PeriodoSolicitacao).options(
            joinedload(PeriodoSolicitacao.categorias)
        ).filter(PeriodoSolicitacao.id == sol.periodo_id).first()
        if periodo:
            permitidas = get_categorias_permitidas_ids(periodo)
            if permitidas is not None:
                prod = db.query(Produto).filter(Produto.id == payload.produto_id).first()
                if not prod or prod.categoria_id not in permitidas:
                    raise HTTPException(
                        status_code=400,
                        detail="Produto fora das categorias permitidas neste período",
                    )

    if payload.produto_id:
        estoque_disp = db.query(Estoque).filter(
            Estoque.produto_id == payload.produto_id,
            Estoque.quantidade_atual > 0,
            Estoque.data_validade >= date.today(),
            Estoque.status.notin_(["baixado", "perdido", "vencido"]),
        ).all()
        qtd_estoque = sum(float(e.quantidade_atual) for e in estoque_disp)
        qtd_comprar = max(0, float(payload.quantidade_solicitada) - qtd_estoque)
    else:
        qtd_estoque = 0
        qtd_comprar = 0

    unidade_id = None
    apresentacao_id = None
    categoria_id = payload.categoria_id or None
    if not payload.produto_id:
        if not payload.produto_nome or not str(payload.produto_nome).strip():
            raise HTTPException(status_code=422, detail="Informe o nome do item fora do catálogo")
        try:
            unidade_id = _resolver_unidade_id(db, payload.unidade_medida_id, payload.unidade_medida)
            if not unidade_id:
                raise HTTPException(status_code=422, detail="Unidade de medida é obrigatória para itens fora do catálogo")
            apresentacao_id = _resolver_apresentacao_id(
                db, payload.apresentacao_id, payload.apresentacao
            )
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))

    item = ItemSolicitacao(
        id=str(uuid.uuid4()),
        solicitacao_id=sol_id,
        produto_id=payload.produto_id or None,
        variacao=payload.variacao or None,
        produto_nome=payload.produto_nome or None,
        sugerido=payload.produto_id is None,
        sugestao_status="pendente" if payload.produto_id is None else None,
        quantidade_solicitada=payload.quantidade_solicitada,
        quantidade_estoque=Decimal(str(min(qtd_estoque, float(payload.quantidade_solicitada)))),
        quantidade_comprar=Decimal(str(qtd_comprar)),
        observacao=payload.observacao,
        unidade_medida_id=unidade_id,
        apresentacao_id=apresentacao_id,
        categoria_id=categoria_id,
    )
    db.add(item)
    db.commit()
    return _item_solicitacao_to_out(_carregar_item_out(db, item.id))


@router_sol.put("/{sol_id}/itens/lote", response_model=SolicitacaoOut)
def salvar_itens_lote(
    sol_id: str,
    payload: SolicitacaoItensLote,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sol = db.query(Solicitacao).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if not _pode_editar_solicitacao(sol, current_user):
        raise HTTPException(status_code=403, detail="Sem permissão para editar esta solicitação")

    ids_recebidos = {it.produto_id for it in payload.itens}
    if len(ids_recebidos) != len(payload.itens):
        raise HTTPException(status_code=422, detail="Não envie o mesmo produto mais de uma vez")

    permitidas = None
    if sol.periodo_id:
        periodo = db.query(PeriodoSolicitacao).options(
            joinedload(PeriodoSolicitacao.categorias)
        ).filter(PeriodoSolicitacao.id == sol.periodo_id).first()
        if periodo:
            permitidas = get_categorias_permitidas_ids(periodo)

    existentes = {
        it.produto_id: it
        for it in sol.itens
        if it.produto_id
    }

    for item in sol.itens:
        if item.produto_id and item.produto_id not in ids_recebidos:
            db.delete(item)

    for payload_item in payload.itens:
        produto = db.query(Produto).filter(Produto.id == payload_item.produto_id).first()
        if not produto:
            raise HTTPException(status_code=404, detail="Produto não encontrado")
        if permitidas is not None and produto.categoria_id not in permitidas:
            raise HTTPException(
                status_code=400,
                detail="Produto fora das categorias permitidas neste período",
            )

        estoque_disp = db.query(Estoque).filter(
            Estoque.produto_id == produto.id,
            Estoque.quantidade_atual > 0,
            Estoque.data_validade >= date.today(),
            Estoque.status.notin_(["baixado", "perdido", "vencido"]),
        ).all()
        qtd_estoque = sum(float(e.quantidade_atual) for e in estoque_disp)
        qtd_comprar = max(0, float(payload_item.quantidade_solicitada) - qtd_estoque)

        item = existentes.get(produto.id)
        if item:
            item.quantidade_solicitada = payload_item.quantidade_solicitada
            item.observacao = payload_item.observacao
            item.quantidade_estoque = Decimal(str(min(qtd_estoque, float(payload_item.quantidade_solicitada))))
            item.quantidade_comprar = Decimal(str(qtd_comprar))
        else:
            db.add(ItemSolicitacao(
                id=str(uuid.uuid4()),
                solicitacao_id=sol_id,
                produto_id=produto.id,
                quantidade_solicitada=payload_item.quantidade_solicitada,
                quantidade_estoque=Decimal(str(min(qtd_estoque, float(payload_item.quantidade_solicitada)))),
                quantidade_comprar=Decimal(str(qtd_comprar)),
                observacao=payload_item.observacao,
            ))

    db.commit()
    return _solicitacao_to_out(_carregar_solicitacao(db, sol_id))


@router_sol.put("/{sol_id}/itens/{item_id}", response_model=ItemSolicitacaoOut)
def atualizar_item(
    sol_id: str,
    item_id: str,
    payload: ItemSolicitacaoUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sol = db.query(Solicitacao).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    item = db.query(ItemSolicitacao).filter(
        ItemSolicitacao.id == item_id,
        ItemSolicitacao.solicitacao_id == sol_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    pode_editar_sol = _pode_editar_solicitacao(sol, current_user)
    pode_editar_prov = item.sugerido and _pode_editar_provisorio_gerencial(sol, current_user)
    if not pode_editar_sol and not pode_editar_prov:
        raise HTTPException(status_code=403, detail="Sem permissão para editar esta solicitação")
    if item.sugerido and not _pode_editar_item_sugerido(item, current_user):
        raise HTTPException(status_code=403, detail="Este item provisório não pode mais ser editado")
    if payload.quantidade_solicitada is not None:
        if item.produto_id:
            estoque_disp = db.query(Estoque).filter(
                Estoque.produto_id == item.produto_id,
                Estoque.quantidade_atual > 0,
                Estoque.data_validade >= date.today(),
                Estoque.status.notin_(["baixado", "perdido", "vencido"]),
            ).all()
            qtd_estoque = sum(float(e.quantidade_atual) for e in estoque_disp)
        else:
            qtd_estoque = 0
        item.quantidade_solicitada = payload.quantidade_solicitada
        item.quantidade_estoque = Decimal(str(min(qtd_estoque, float(payload.quantidade_solicitada))))
        item.quantidade_comprar = Decimal(str(max(0, float(payload.quantidade_solicitada) - qtd_estoque)))
    if payload.variacao is not None:
        item.variacao = payload.variacao
    if payload.produto_nome is not None and item.sugerido:
        item.produto_nome = payload.produto_nome
    if "observacao" in payload.model_fields_set:
        item.observacao = payload.observacao
    if item.sugerido:
        try:
            if (
                "unidade_medida_id" in payload.model_fields_set
                or "unidade_medida" in payload.model_fields_set
                or payload.unidade_medida is not None
            ):
                unid = _resolver_unidade_id(db, payload.unidade_medida_id, payload.unidade_medida)
                if unid:
                    item.unidade_medida_id = unid
            if "apresentacao_id" in payload.model_fields_set or "apresentacao" in payload.model_fields_set:
                item.apresentacao_id = _resolver_apresentacao_id(
                    db,
                    payload.apresentacao_id if "apresentacao_id" in payload.model_fields_set else None,
                    payload.apresentacao if "apresentacao" in payload.model_fields_set else None,
                )
            if "categoria_id" in payload.model_fields_set:
                item.categoria_id = payload.categoria_id or None
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
    db.commit()
    return _item_solicitacao_to_out(_carregar_item_out(db, item.id))


TRANSICOES_VALIDAS = {
    "rascunho": {"enviada"},
    "enviada": {"em_analise", "aprovada", "rejeitada"},
    "em_analise": {"aprovada", "rejeitada"},
    "aprovada": {"em_analise"},
    "rejeitada": {"em_analise"},
}


@router_sol.put("/{sol_id}/status")
def atualizar_status(sol_id: str, status: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    sol = db.query(Solicitacao).options(joinedload(Solicitacao.docente)).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    eh_propria = sol.docente_id == current_user.id
    # Docente ou coordenação na própria solicitação: só pode enviar para análise
    if current_user.perfil == "docente" or (current_user.perfil == "coordenacao" and eh_propria):
        if not eh_propria:
            raise HTTPException(status_code=403, detail="Você só pode alterar suas próprias solicitações")
        if status != "enviada":
            raise HTTPException(status_code=403, detail="Só é possível enviar a solicitação para análise")
        if sol.status != "rascunho":
            raise HTTPException(status_code=403, detail="Não é possível enviar uma solicitação neste estado")
    elif _pode_alterar_status_como_gestor(db, sol, current_user):
        if status not in TRANSICOES_VALIDAS.get(sol.status, set()):
            raise HTTPException(status_code=400, detail=f"Transição inválida: {sol.status} → {status}")
    else:
        raise HTTPException(status_code=403, detail="Sem permissão para alterar status")

    if status in ("aprovada", "em_analise"):
        if _tem_provisorio_pendente(sol):
            pendentes = [
                it.produto_nome or "Item sem nome"
                for it in sol.itens
                if it.sugerido and it.sugestao_status == "pendente"
            ]
            raise HTTPException(
                status_code=400,
                detail=f"Existem itens provisórios pendentes de análise: {', '.join(pendentes)}. Resolva antes de alterar o status.",
            )

    if status == "em_analise" and sol.status in ("aprovada", "rejeitada"):
        envio_existente = db.query(SolicitacaoFornecedor).filter(
            SolicitacaoFornecedor.solicitacao_id == sol.id
        ).first()
        if envio_existente:
            raise HTTPException(
                status_code=400,
                detail="Não é possível desfazer uma solicitação que já foi enviada ao fornecedor",
            )

    status_anterior = sol.status

    if status == "enviada":
        notificar_perfis(
            db,
            ["direcao", "coordenacao", "admin"],
            tipo="solicitacao_enviada",
            titulo="Nova solicitação enviada",
            mensagem=f"{current_user.nome} enviou uma solicitação para análise.",
            referencia_tipo="solicitacao",
            referencia_id=sol_id,
        )

    if status == "aprovada":
        criar_notificacao(
            db,
            usuario_id=sol.docente_id,
            tipo="solicitacao_aprovada",
            titulo="Solicitação aprovada",
            mensagem="Sua solicitação foi aprovada.",
            referencia_tipo="solicitacao",
            referencia_id=sol_id,
        )

    if status == "rejeitada":
        rejeitador = "Coordenação" if current_user.perfil == "coordenacao" else "Direção"
        criar_notificacao(
            db,
            usuario_id=sol.docente_id,
            tipo="solicitacao_rejeitada",
            titulo="Solicitação rejeitada",
            mensagem=f"Sua solicitação foi rejeitada pela {rejeitador}.",
            referencia_tipo="solicitacao",
            referencia_id=sol_id,
        )

    sol.status = status
    db.commit()
    return {"ok": True, "status_anterior": status_anterior, "status": status}


@router_sol.delete("/{sol_id}", status_code=204)
def deletar_solicitacao(sol_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    sol = db.query(Solicitacao).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if _eh_solicitante(current_user) and sol.docente_id != current_user.id:
        raise HTTPException(status_code=403, detail="Você só pode excluir suas próprias solicitações")
    if _eh_solicitante(current_user) and sol.status != "rascunho":
        raise HTTPException(status_code=403, detail="Não é possível excluir uma solicitação enviada")
    db.delete(sol)
    db.commit()


@router_sol.delete("/{sol_id}/itens/{item_id}", status_code=204)
def remover_item(sol_id: str, item_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    sol = db.query(Solicitacao).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    item = db.query(ItemSolicitacao).filter(
        ItemSolicitacao.id == item_id,
        ItemSolicitacao.solicitacao_id == sol_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    pode_editar_sol = _pode_editar_solicitacao(sol, current_user)
    pode_editar_prov = item.sugerido and _pode_editar_provisorio_gerencial(sol, current_user)
    if not pode_editar_sol and not pode_editar_prov:
        raise HTTPException(status_code=403, detail="Sem permissão para editar esta solicitação")
    if item.sugerido and not _pode_editar_item_sugerido(item, current_user):
        raise HTTPException(status_code=403, detail="Este item provisório não pode mais ser removido")
    db.delete(item)
    db.commit()


@router_sol.put("/{sol_id}/itens/{item_id}/aprovar-sugestao", response_model=ItemSolicitacaoOut)
def aprovar_sugestao(
    sol_id: str,
    item_id: str,
    payload: AprovarSugestaoRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("admin", "direcao")),
):
    item = db.query(ItemSolicitacao).options(
        joinedload(ItemSolicitacao.produto)
    ).filter(
        ItemSolicitacao.id == item_id,
        ItemSolicitacao.solicitacao_id == sol_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    if not item.sugerido or item.sugestao_status != "pendente":
        raise HTTPException(status_code=400, detail="Item não está como sugestão pendente")

    if payload.criar_produto:
        categoria_id = payload.categoria_id or item.categoria_id
        if not categoria_id:
            raise HTTPException(
                status_code=422,
                detail="categoria_id é obrigatório ao criar um novo produto"
            )
        nome_prod = (payload.nome or item.produto_nome or "Produto").strip()
        unidade_id = payload.unidade_medida_id or item.unidade_medida_id
        if not unidade_id and payload.unidade_medida:
            unidade_id = get_or_create_unidade(db, payload.unidade_medida)
        if not unidade_id:
            unidade_id = get_or_create_unidade(db, "un")
        apresentacao_id = (
            payload.apresentacao_id if payload.apresentacao_id is not None else item.apresentacao_id
        )
        existente = buscar_produto_duplicado(db, nome_prod, unidade_id, apresentacao_id)
        if existente:
            item.produto_id = existente.id
        else:
            try:
                garantir_produto_unico(db, nome_prod, unidade_id, apresentacao_id)
            except ValueError as e:
                raise HTTPException(status_code=400, detail=str(e))
            novo = Produto(
                id=str(uuid.uuid4()),
                nome=nome_prod,
                unidade_medida_id=unidade_id,
                apresentacao_id=apresentacao_id,
                categoria_id=categoria_id,
            )
            db.add(novo)
            db.flush()
            item.produto_id = novo.id
    elif payload.produto_id:
        prod = db.query(Produto).filter(Produto.id == payload.produto_id).first()
        if not prod:
            raise HTTPException(status_code=404, detail="Produto não encontrado")
        item.produto_id = prod.id
    else:
        raise HTTPException(status_code=400, detail="Informe produto_id ou criar_produto=true")

    item.sugestao_status = "aprovada"
    # Recalcular quantidade_comprar após vincular produto
    if item.produto_id:
        estoque_disp = db.query(Estoque).filter(
            Estoque.produto_id == item.produto_id,
            Estoque.quantidade_atual > 0,
            Estoque.data_validade >= date.today(),
            Estoque.status.notin_(["baixado", "perdido", "vencido"]),
        ).all()
        qtd_estoque = sum(float(e.quantidade_atual) for e in estoque_disp)
        qtd_sol = float(item.quantidade_solicitada)
        item.quantidade_estoque = Decimal(str(min(qtd_estoque, qtd_sol)))
        item.quantidade_comprar = Decimal(str(max(0, qtd_sol - qtd_estoque)))
    db.commit()
    return _item_solicitacao_to_out(_carregar_item_out(db, item.id))


@router_sol.put("/{sol_id}/itens/{item_id}/rejeitar-sugestao", response_model=ItemSolicitacaoOut)
def rejeitar_sugestao(
    sol_id: str,
    item_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("admin", "direcao")),
):
    item = db.query(ItemSolicitacao).options(
        joinedload(ItemSolicitacao.produto)
    ).filter(
        ItemSolicitacao.id == item_id,
        ItemSolicitacao.solicitacao_id == sol_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    if not item.sugerido or item.sugestao_status != "pendente":
        raise HTTPException(status_code=400, detail="Item não está como sugestão pendente")

    item.sugestao_status = "rejeitada"
    db.commit()
    return _item_solicitacao_to_out(_carregar_item_out(db, item.id))


# ── Envio a Fornecedores ────────────────────────────────────────────────────────

def _itens_enviaveis(sol: Solicitacao) -> List[ItemSolicitacao]:
    """Itens válidos para enviar a fornecedores: do catálogo ou sugestões aprovadas."""
    enviaveis = []
    for it in sol.itens:
        if it.produto_id is not None:
            enviaveis.append(it)
        elif it.sugerido and it.sugestao_status == "aprovada":
            enviaveis.append(it)
    return enviaveis


@router_sol.post("/{sol_id}/enviar-fornecedores", response_model=List[SolicitacaoFornecedorOut])
def enviar_fornecedores(
    sol_id: str,
    payload: EnviarFornecedoresRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_write("direcao")),
):
    sol = db.query(Solicitacao).options(
        joinedload(Solicitacao.itens)
    ).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if not payload.fornecedor_ids:
        raise HTTPException(status_code=422, detail="Selecione ao menos um fornecedor")

    if _tem_provisorio_pendente(sol):
        pendentes = [
            it.produto_nome or "Item sem nome"
            for it in sol.itens
            if it.sugerido and it.sugestao_status == "pendente"
        ]
        raise HTTPException(
            status_code=400,
            detail=f"Existem itens provisórios pendentes de análise: {', '.join(pendentes)}",
        )

    itens = _itens_enviaveis(sol)
    if not itens:
        raise HTTPException(status_code=400, detail="A solicitação não possui itens válidos para envio")

    for forn_id in payload.fornecedor_ids:
        forn = db.query(Fornecedor).filter(Fornecedor.id == forn_id).first()
        if not forn:
            raise HTTPException(status_code=404, detail=f"Fornecedor {forn_id} não encontrado")
        envio = db.query(SolicitacaoFornecedor).filter(
            SolicitacaoFornecedor.solicitacao_id == sol_id,
            SolicitacaoFornecedor.fornecedor_id == forn_id,
        ).first()
        if not envio:
            envio = SolicitacaoFornecedor(
                id=str(uuid.uuid4()),
                solicitacao_id=sol_id,
                fornecedor_id=forn_id,
                status="enviada",
            )
            db.add(envio)
            db.flush()
        # Garante uma linha de resposta para cada item enviável (sem duplicar)
        existentes = {
            r.item_solicitacao_id
            for r in db.query(ItemFornecedor).filter(
                ItemFornecedor.solicitacao_fornecedor_id == envio.id
            ).all()
        }
        for it in itens:
            if it.id not in existentes:
                db.add(ItemFornecedor(
                    id=str(uuid.uuid4()),
                    solicitacao_fornecedor_id=envio.id,
                    item_solicitacao_id=it.id,
                ))
    sol.status = "aprovada"
    criar_notificacao(
        db,
        usuario_id=sol.docente_id,
        tipo="solicitacao_fornecedor",
        titulo="Solicitação aprovada",
        mensagem="Sua solicitação foi aprovada e incluída no pedido enviado aos fornecedores.",
        referencia_tipo="solicitacao",
        referencia_id=sol_id,
    )
    db.commit()
    return _listar_envios(db, sol_id)


def _map_quantidades_recebidas(db: Session, envio: SolicitacaoFornecedor) -> Dict[str, float]:
    ids = [it.id for it in envio.itens]
    if not ids:
        return {}
    rows = (
        db.query(Estoque.item_fornecedor_id, func.coalesce(func.sum(Estoque.quantidade_recebida), 0))
        .filter(Estoque.item_fornecedor_id.in_(ids))
        .group_by(Estoque.item_fornecedor_id)
        .all()
    )
    return {rid: float(qty) for rid, qty in rows if rid}


def _envio_query_options():
    return [
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.solicitacao).joinedload(Solicitacao.docente),
        joinedload(SolicitacaoFornecedor.pedido_compra).joinedload(PedidoCompra.periodo),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_solicitacao)
            .joinedload(ItemSolicitacao.produto),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_pedido)
            .joinedload(ItemPedido.produto),
    ]


def _carregar_envio_completo(db: Session, envio_id: str) -> Optional[SolicitacaoFornecedor]:
    return db.query(SolicitacaoFornecedor).options(*_envio_query_options()).filter(
        SolicitacaoFornecedor.id == envio_id
    ).first()


def envio_to_out(db: Session, envio: SolicitacaoFornecedor) -> SolicitacaoFornecedorOut:
    return _envio_to_out(envio, _map_quantidades_recebidas(db, envio))


def _envio_to_out(
    envio: SolicitacaoFornecedor,
    recebidas: Optional[Dict[str, float]] = None,
) -> SolicitacaoFornecedorOut:
    out = SolicitacaoFornecedorOut.model_validate(envio)
    out.fornecedor_nome = envio.fornecedor.razao_social if envio.fornecedor else None

    if envio.pedido_compra_id and envio.pedido_compra:
        pedido = envio.pedido_compra
        out.tipo_envio = "consolidado"
        out.pedido_compra_id = envio.pedido_compra_id
        out.periodo_nome = pedido.periodo.nome if pedido.periodo else None
        out.mes = pedido.mes
        out.ano = pedido.ano
    elif envio.solicitacao:
        out.tipo_envio = "docente"
        out.solicitacao_id = envio.solicitacao_id
        out.docente_nome = envio.solicitacao.docente.nome if envio.solicitacao.docente else None
        out.mes = envio.solicitacao.mes
        out.ano = envio.solicitacao.ano

    recebidas = recebidas or {}
    itens_out = []
    for r in envio.itens:
        qtd_rec = recebidas.get(r.id)
        if r.item_pedido_id and r.item_pedido:
            ip = r.item_pedido
            prod = ip.produto if ip else None
            itens_out.append(ItemFornecedorOut(
                id=r.id,
                item_pedido_id=r.item_pedido_id,
                pode_entregar=r.pode_entregar,
                quantidade_entregavel=r.quantidade_entregavel,
                preco_unitario=r.preco_unitario,
                preco_total=r.preco_total,
                observacao=r.observacao,
                produto_nome=prod.nome if prod else None,
                apresentacao=prod.apresentacao if prod else None,
                unidade_medida=prod.unidade_medida if prod else None,
                quantidade_solicitada=ip.quantidade_total if ip else None,
                quantidade_recebida=qtd_rec if qtd_rec else None,
            ))
        elif r.item_solicitacao_id:
            it = r.item_solicitacao
            prod = it.produto if it else None
            itens_out.append(ItemFornecedorOut(
                id=r.id,
                item_solicitacao_id=r.item_solicitacao_id,
                pode_entregar=r.pode_entregar,
                quantidade_entregavel=r.quantidade_entregavel,
                preco_unitario=r.preco_unitario,
                preco_total=r.preco_total,
                observacao=r.observacao,
                produto_nome=(prod.nome if prod else (it.produto_nome if it else None)),
                apresentacao=(prod.apresentacao if prod else None),
                unidade_medida=(prod.unidade_medida if prod else None),
                quantidade_solicitada=(it.quantidade_solicitada if it else None),
                quantidade_recebida=qtd_rec if qtd_rec else None,
            ))
    out.itens = itens_out
    out.total_itens = len(itens_out)
    return out


def _listar_envios(db: Session, sol_id: str) -> List[SolicitacaoFornecedorOut]:
    envios = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.solicitacao).joinedload(Solicitacao.docente),
        joinedload(SolicitacaoFornecedor.pedido_compra).joinedload(PedidoCompra.periodo),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_solicitacao)
            .joinedload(ItemSolicitacao.produto),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_pedido)
            .joinedload(ItemPedido.produto),
    ).filter(SolicitacaoFornecedor.solicitacao_id == sol_id).all()
    return [envio_to_out(db, e) for e in envios]


def listar_todos_envios(
    db: Session,
    status: Optional[str] = None,
    status_in: Optional[List[str]] = None,
) -> List[SolicitacaoFornecedorOut]:
    q = db.query(SolicitacaoFornecedor).options(*_envio_query_options())
    if status:
        q = q.filter(SolicitacaoFornecedor.status == status)
    elif status_in:
        q = q.filter(SolicitacaoFornecedor.status.in_(status_in))
    envios = q.order_by(SolicitacaoFornecedor.criado_em.desc()).all()
    return [envio_to_out(db, e) for e in envios]


@router_sol.get("/{sol_id}/fornecedores", response_model=List[SolicitacaoFornecedorOut])
def listar_fornecedores_solicitacao(
    sol_id: str,
    db: Session = Depends(get_db),
    _=Depends(require_perfil("admin", "direcao", "coordenacao")),
):
    sol = db.query(Solicitacao).filter(Solicitacao.id == sol_id).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    return _listar_envios(db, sol_id)


# ── Estoque ───────────────────────────────────────────────────────────────────

router_est = APIRouter()


def _derivar_origem_entrada(fornecedor_id: Optional[str], origem_entrada: Optional[str]) -> str:
    if origem_entrada in ("fornecedor", "aquisicao_direta"):
        return origem_entrada
    return "fornecedor" if fornecedor_id else "aquisicao_direta"


def _estoque_origem_label(e: Estoque) -> str:
    if e.origem_entrada == "fornecedor":
        if e.fornecedor:
            return e.fornecedor.razao_social
        return "Fornecedor"
    if e.aquisicao and e.aquisicao.estabelecimento:
        return e.aquisicao.estabelecimento
    return "Aquisição direta"


def _estoque_query(db: Session):
    return db.query(Estoque).options(
        *_PRODUTO_ESTOQUE_OPTS,
        joinedload(Estoque.fornecedor),
        joinedload(Estoque.aquisicao),
    )


def _estoque_to_out(e: Estoque) -> EstoqueOut:
    data = EstoqueOut.model_validate(e).model_dump()
    data["origem_label"] = _estoque_origem_label(e)
    return EstoqueOut(**data)


@router_est.get("", response_model=List[EstoqueOut])
def listar_estoque(
    produto_id: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    q = _estoque_query(db)
    if produto_id:
        q = q.filter(Estoque.produto_id == produto_id)
    if status:
        q = q.filter(Estoque.status == status)
    items = q.all()
    items = sorted(
        items,
        key=lambda e: (
            (e.produto.categoria.nome if e.produto and e.produto.categoria else ""),
            (e.produto.nome if e.produto else ""),
            e.data_validade or date.min,
        ),
    )
    return [_estoque_to_out(e) for e in items]


@router_est.post("", response_model=EstoqueOut, status_code=201)
def entrada_estoque(payload: EstoqueCreate, db: Session = Depends(get_db), current_user=Depends(require_perfil("cozinha", "admin"))):
    data = payload.model_dump(exclude={"origem_entrada"})
    data["origem_entrada"] = _derivar_origem_entrada(payload.fornecedor_id, payload.origem_entrada)
    est = Estoque(
        id=str(uuid.uuid4()),
        recebido_por=current_user.id,
        quantidade_atual=payload.quantidade_recebida,
        **data,
    )
    db.add(est)
    db.commit()
    row = _estoque_query(db).filter(Estoque.id == est.id).first()
    return _estoque_to_out(row)


@router_est.put("/{estoque_id}/checar", response_model=EstoqueOut)
def checar_estoque(
    estoque_id: str,
    payload: EstoqueChecarRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("cozinha", "admin")),
):
    est = db.query(Estoque).filter(Estoque.id == estoque_id).first()
    if not est:
        raise HTTPException(status_code=404, detail="Lote não encontrado")
    if est.status != "chegada":
        raise HTTPException(status_code=400, detail="Apenas itens com status 'chegada' podem ser conferidos")
    est.quantidade_atual = payload.quantidade_atual
    est.status = "checado"
    db.commit()
    row = _estoque_query(db).filter(Estoque.id == estoque_id).first()
    return _estoque_to_out(row)


@router_est.post("/{estoque_id}/descartar", response_model=EstoqueOut)
def descartar_vencido(
    estoque_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("cozinha", "direcao", "admin")),
):
    est = db.query(Estoque).filter(Estoque.id == estoque_id).first()
    if not est:
        raise HTTPException(status_code=404, detail="Lote não encontrado")
    if est.status != "vencido":
        raise HTTPException(status_code=400, detail="Apenas itens vencidos podem ser descartados")

    qtd = float(est.quantidade_atual)
    if qtd > 0:
        db.add(MovimentacaoEstoque(
            id=str(uuid.uuid4()),
            estoque_id=est.id,
            usuario_id=current_user.id,
            tipo="perda",
            quantidade=qtd,
            motivo="Descarte por vencimento",
        ))
    est.quantidade_atual = 0
    est.status = "perdido"
    db.commit()
    row = _estoque_query(db).filter(Estoque.id == estoque_id).first()
    return _estoque_to_out(row)


def _produto_id_item_fornecedor(it: ItemFornecedor) -> Optional[str]:
    if it.item_pedido_id and it.item_pedido:
        return it.item_pedido.produto_id
    if it.item_solicitacao_id and it.item_solicitacao:
        return it.item_solicitacao.produto_id
    return None


STATUS_MOVIMENTACAO_ELEGIVEL = ("enviada", "em_analise", "aprovada")


def _qtd_estoque_disponivel_produto(db: Session, produto_id: str) -> float:
    lotes = db.query(Estoque).filter(
        Estoque.produto_id == produto_id,
        Estoque.quantidade_atual > 0,
        Estoque.data_validade >= date.today(),
        Estoque.status.in_(["normal", "proximo_vencimento", "checado"]),
    ).all()
    return sum(float(e.quantidade_atual) for e in lotes)


def _debitar_estoque_fifo(
    db: Session,
    produto_id: str,
    qtd: float,
    usuario_id: str,
    docente_id: str,
    item_solicitacao_id: str,
    motivo: str,
) -> None:
    restante = qtd
    lotes = (
        db.query(Estoque)
        .filter(
            Estoque.produto_id == produto_id,
            Estoque.quantidade_atual > 0,
            Estoque.data_validade >= date.today(),
            Estoque.status.in_(["normal", "proximo_vencimento", "checado"]),
        )
        .order_by(Estoque.data_validade.asc(), Estoque.data_entrada.asc())
        .all()
    )
    disponivel = sum(float(e.quantidade_atual) for e in lotes)
    if disponivel < restante - 0.001:
        raise HTTPException(
            status_code=400,
            detail=f"Estoque insuficiente (disponível: {disponivel})",
        )
    for est in lotes:
        if restante <= 0.001:
            break
        take = min(float(est.quantidade_atual), restante)
        est.quantidade_atual = Decimal(str(float(est.quantidade_atual) - take))
        if float(est.quantidade_atual) <= 0.001:
            est.quantidade_atual = Decimal("0")
            est.status = "baixado"
        db.add(MovimentacaoEstoque(
            id=str(uuid.uuid4()),
            estoque_id=est.id,
            usuario_id=usuario_id,
            docente_id=docente_id,
            item_solicitacao_id=item_solicitacao_id,
            tipo="saida",
            quantidade=Decimal(str(take)),
            motivo=motivo,
        ))
        restante -= take


def _map_organizacao_itens(db: Session, periodo_id: str, docente_id: str) -> Dict[str, dict]:
    _, docentes, _ = montar_organizacao_periodo(db, periodo_id, docente_id=docente_id)
    out: Dict[str, dict] = {}
    for bloco in docentes:
        for linha in bloco["itens"]:
            out[linha["item_id"]] = linha
    return out


def _organizacao_periodo_out(db: Session, periodo_id: str, docente_id: Optional[str] = None) -> OrganizacaoPeriodoOut:
    periodo, docentes, tem_rec = montar_organizacao_periodo(db, periodo_id, docente_id=docente_id)
    if not periodo:
        raise HTTPException(status_code=404, detail="Período não encontrado")
    docentes_out = []
    for d in docentes:
        itens = [OrganizacaoItemOut(**row) for row in d["itens"]]
        docentes_out.append(OrganizacaoDocenteOut(
            docente_id=d["docente_id"],
            docente_nome=d["docente_nome"],
            solicitacao_id=d["solicitacao_id"],
            mes=d["mes"],
            ano=d["ano"],
            itens=itens,
        ))
    return OrganizacaoPeriodoOut(
        periodo_id=periodo.id,
        periodo_nome=periodo.nome,
        tem_recebimento=tem_rec,
        docentes=docentes_out,
    )


@router_est.get("/organizacao/periodos", response_model=List[PeriodoOut])
def listar_periodos_organizacao(
    db: Session = Depends(get_db),
    _=Depends(require_perfil("cozinha", "direcao", "coordenacao", "admin")),
):
    periodos = db.query(PeriodoSolicitacao).order_by(PeriodoSolicitacao.criado_em.desc()).all()
    return [periodo_to_out(p) for p in periodos]


@router_est.get("/organizacao", response_model=OrganizacaoPeriodoOut)
def detalhe_organizacao(
    periodo_id: str = Query(...),
    docente_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if current_user.perfil in ("docente", "coordenacao") and docente_id and docente_id != current_user.id:
        raise HTTPException(status_code=403, detail="Sem permissão")
    if current_user.perfil in ("docente", "coordenacao"):
        docente_id = current_user.id
    if current_user.perfil not in ("cozinha", "direcao", "coordenacao", "admin", "docente"):
        raise HTTPException(status_code=403, detail="Sem permissão")
    return _organizacao_periodo_out(db, periodo_id, docente_id=docente_id)


@router_sol.post("/{sol_id}/solicitar-movimentacao", response_model=SolicitacaoOut)
def solicitar_movimentacao(
    sol_id: str,
    payload: SolicitarMovimentacaoIn,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("docente", "coordenacao")),
):
    sol = _carregar_solicitacao(db, sol_id)
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if sol.docente_id != current_user.id:
        raise HTTPException(status_code=403, detail="Sem permissão")
    if sol.status not in STATUS_MOVIMENTACAO_ELEGIVEL:
        raise HTTPException(status_code=400, detail="Solicitação precisa estar enviada para solicitar movimentação")

    itens_map = {it.id: it for it in sol.itens}
    enviados = {linha.item_id: float(linha.quantidade) for linha in payload.itens}
    marcou_algo = False

    for item_id, qtd in enviados.items():
        it = itens_map.get(item_id)
        if not it:
            raise HTTPException(status_code=400, detail=f"Item {item_id} não pertence a esta solicitação")
        if not it.produto_id or (it.sugerido and it.sugestao_status == "pendente"):
            raise HTTPException(status_code=400, detail="Item provisório não pode ser movimentado")
        if qtd <= 0:
            if it.movimentacao_status == "pendente":
                it.movimentacao_status = None
                it.quantidade_movimentacao = Decimal("0")
            continue
        restante = float(it.quantidade_solicitada) - float(it.quantidade_separada or 0)
        if qtd > restante + 0.001:
            raise HTTPException(
                status_code=400,
                detail=f"Quantidade excede o saldo da lista para {it.produto.nome if it.produto else 'item'}",
            )
        it.quantidade_movimentacao = Decimal(str(qtd))
        it.movimentacao_status = "pendente"
        it.movimentacao_solicitada_em = datetime.utcnow()
        marcou_algo = True

    for it in sol.itens:
        if it.movimentacao_status == "pendente" and it.id not in enviados:
            it.movimentacao_status = None
            it.quantidade_movimentacao = Decimal("0")

    if not marcou_algo:
        raise HTTPException(status_code=400, detail="Informe ao menos um item com quantidade para separação")

    notificar_perfis(
        db,
        ["cozinha", "admin"],
        tipo="movimentacao_solicitada",
        titulo="Pedido de separação",
        mensagem=f"{current_user.nome} solicitou separação de itens para aula prática.",
        referencia_tipo="solicitacao",
        referencia_id=sol.id,
    )
    db.commit()
    sol = _carregar_solicitacao(db, sol_id)
    return _solicitacao_to_out(sol)


@router_est.get("/separacoes", response_model=List[SolicitacaoOut])
def listar_separacoes(
    fase: str = Query("pendentes", pattern="^(pendentes|historico)$"),
    db: Session = Depends(get_db),
    _=Depends(require_perfil("cozinha", "direcao", "coordenacao", "admin")),
):
    q = db.query(Solicitacao).options(*_SOLICITACAO_LOAD_OPTS).join(ItemSolicitacao)
    if fase == "pendentes":
        q = q.filter(ItemSolicitacao.movimentacao_status == "pendente")
    else:
        q = q.filter(ItemSolicitacao.quantidade_separada > 0)
    sols = q.distinct().order_by(Solicitacao.criado_em.desc()).all()
    return [_solicitacao_to_out(sol) for sol in sols]


@router_est.get("/separacoes/{sol_id}", response_model=SolicitacaoOut)
def detalhe_separacao(
    sol_id: str,
    db: Session = Depends(get_db),
    _=Depends(require_perfil("cozinha", "direcao", "coordenacao", "admin")),
):
    sol = _carregar_solicitacao(db, sol_id)
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    tem_mov = any(
        it.movimentacao_status == "pendente" or float(it.quantidade_separada or 0) > 0
        for it in sol.itens
    )
    if not tem_mov:
        raise HTTPException(status_code=404, detail="Nenhuma movimentação para esta solicitação")
    return _solicitacao_to_out(sol)


@router_est.post("/separacoes/{sol_id}/confirmar", response_model=SolicitacaoOut)
def confirmar_separacao(
    sol_id: str,
    payload: Optional[OperacaoItensIn] = Body(None),
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("cozinha", "admin")),
):
    """Confirma separação lógica (não debita estoque). Aviso ao docente."""
    sol = _carregar_solicitacao(db, sol_id)
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if sol.status != "aprovada":
        raise HTTPException(status_code=400, detail="Solicitação precisa estar aprovada")
    if not sol.periodo_id:
        raise HTTPException(status_code=400, detail="Solicitação sem período vinculado")

    itens_map = {it.id: it for it in sol.itens}
    linhas_org = _map_organizacao_itens(db, sol.periodo_id, sol.docente_id)
    operacoes: List[tuple[ItemSolicitacao, float]] = []

    if payload and payload.itens:
        for linha in payload.itens:
            qtd = float(linha.quantidade)
            if qtd <= 0:
                continue
            it = itens_map.get(linha.item_id)
            if not it:
                raise HTTPException(status_code=400, detail=f"Item {linha.item_id} inválido")
            org = linhas_org.get(it.id)
            if not org:
                raise HTTPException(status_code=400, detail="Item não disponível na organização do período")
            max_sep = float(org["quantidade_recebida"]) - float(it.quantidade_separada or 0)
            if qtd > max_sep + 0.001:
                raise HTTPException(
                    status_code=400,
                    detail=f"Quantidade excede o recebido disponível para separação ({org['produto_nome']})",
                )
            operacoes.append((it, qtd))
    else:
        pendentes = [it for it in sol.itens if it.movimentacao_status == "pendente"]
        for it in pendentes:
            qtd = float(it.quantidade_movimentacao or 0)
            if qtd > 0:
                operacoes.append((it, qtd))

    if not operacoes:
        raise HTTPException(status_code=400, detail="Informe ao menos um item com quantidade para separação")

    separou_algo = False
    for it, qtd in operacoes:
        if not it.produto_id:
            raise HTTPException(status_code=400, detail="Produto não identificado em um dos itens")
        it.quantidade_separada = Decimal(str(float(it.quantidade_separada or 0) + qtd))
        it.quantidade_movimentacao = Decimal("0")
        it.movimentacao_status = None
        it.movimentacao_separada_em = datetime.utcnow()
        separou_algo = True

    if not separou_algo:
        raise HTTPException(status_code=400, detail="Nenhum item com quantidade para separar")

    criar_notificacao(
        db,
        usuario_id=sol.docente_id,
        tipo="movimentacao_separada",
        titulo="Itens separados",
        mensagem="A cozinha confirmou a separação dos produtos para suas aulas (retirada física será registrada em baixa).",
        referencia_tipo="solicitacao",
        referencia_id=sol.id,
    )
    db.commit()
    sol = _carregar_solicitacao(db, sol_id)
    return _solicitacao_to_out(sol)


@router_est.post("/separacoes/{sol_id}/registrar-baixa", response_model=SolicitacaoOut)
def registrar_baixa_separacao(
    sol_id: str,
    payload: OperacaoItensIn,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("cozinha", "admin")),
):
    """Debita estoque (FIFO) conforme o que efetivamente saiu."""
    sol = _carregar_solicitacao(db, sol_id)
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if sol.status != "aprovada":
        raise HTTPException(status_code=400, detail="Solicitação precisa estar aprovada")

    itens_map = {it.id: it for it in sol.itens}
    baixou_algo = False
    for linha in payload.itens:
        qtd = float(linha.quantidade)
        if qtd <= 0:
            continue
        it = itens_map.get(linha.item_id)
        if not it:
            raise HTTPException(status_code=400, detail=f"Item {linha.item_id} inválido")
        if not it.produto_id:
            raise HTTPException(status_code=400, detail="Produto não identificado em um dos itens")
        max_baixa = float(it.quantidade_separada or 0) - float(it.quantidade_baixada or 0)
        if qtd > max_baixa + 0.001:
            raise HTTPException(
                status_code=400,
                detail=f"Quantidade de baixa excede o separado pendente ({it.produto.nome if it.produto else 'item'})",
            )
        motivo = f"Baixa estoque → docente (solicitação {sol.mes:02d}/{sol.ano})"
        _debitar_estoque_fifo(
            db, it.produto_id, qtd, current_user.id, sol.docente_id, it.id, motivo,
        )
        it.quantidade_baixada = Decimal(str(float(it.quantidade_baixada or 0) + qtd))
        baixou_algo = True

    if not baixou_algo:
        raise HTTPException(status_code=400, detail="Informe ao menos um item com quantidade para baixa")

    db.commit()
    sol = _carregar_solicitacao(db, sol_id)
    return _solicitacao_to_out(sol)


@router_est.get("/envios-para-receber", response_model=List[SolicitacaoFornecedorOut])
def listar_envios_para_receber(
    db: Session = Depends(get_db),
    _=Depends(require_perfil("cozinha", "direcao", "coordenacao", "admin")),
):
    return listar_todos_envios(db, status="em_entrega")


@router_est.get("/recebimentos", response_model=List[SolicitacaoFornecedorOut])
def listar_recebimentos(
    fase: str = Query("pendentes", pattern="^(pendentes|historico)$"),
    db: Session = Depends(get_db),
    _=Depends(require_perfil("cozinha", "direcao", "coordenacao", "admin")),
):
    status = "em_entrega" if fase == "pendentes" else "entregue"
    return listar_todos_envios(db, status=status)


@router_est.get("/envios-para-receber/{envio_id}", response_model=SolicitacaoFornecedorOut)
def detalhe_envio_para_receber(
    envio_id: str,
    db: Session = Depends(get_db),
    _=Depends(require_perfil("cozinha", "direcao", "coordenacao", "admin")),
):
    envio = _carregar_envio_completo(db, envio_id)
    if not envio:
        raise HTTPException(status_code=404, detail="Envio não encontrado")
    if envio.status not in ("em_entrega", "entregue"):
        raise HTTPException(status_code=400, detail="Este envio não está disponível para recebimento")
    return envio_to_out(db, envio)


@router_est.post("/receber-envio/{envio_id}", response_model=SolicitacaoFornecedorOut)
def receber_envio(
    envio_id: str,
    payload: ReceberEnvioIn,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("cozinha", "admin")),
):
    envio = _carregar_envio_completo(db, envio_id)
    if not envio:
        raise HTTPException(status_code=404, detail="Envio não encontrado")
    if envio.status != "em_entrega":
        raise HTTPException(status_code=400, detail="Apenas pedidos em entrega podem ser recebidos")

    itens_map = {it.id: it for it in envio.itens}
    recebidas = _map_quantidades_recebidas(db, envio)
    hoje = date.today()
    recebeu_algo = False

    for linha in payload.itens:
        it = itens_map.get(linha.item_fornecedor_id)
        if not it:
            raise HTTPException(status_code=400, detail=f"Item {linha.item_fornecedor_id} não pertence a este envio")
        qtd = float(linha.quantidade_recebida)
        if qtd < 0:
            raise HTTPException(status_code=400, detail="Quantidade recebida inválida")
        if qtd == 0:
            continue
        if not it.pode_entregar:
            raise HTTPException(status_code=400, detail="Item não está marcado para entrega")
        max_qtd = float(it.quantidade_entregavel or 0)
        ja = recebidas.get(it.id, 0)
        if ja + qtd > max_qtd + 0.001:
            raise HTTPException(status_code=400, detail="Quantidade recebida excede o pedido")
        prod_id = _produto_id_item_fornecedor(it)
        if not prod_id:
            raise HTTPException(status_code=400, detail="Produto não identificado para um dos itens")

        validade = linha.data_validade or (hoje + timedelta(days=30))
        db.add(Estoque(
            id=str(uuid.uuid4()),
            produto_id=prod_id,
            fornecedor_id=envio.fornecedor_id,
            item_fornecedor_id=it.id,
            origem_entrada="fornecedor",
            recebido_por=current_user.id,
            quantidade_recebida=Decimal(str(qtd)),
            quantidade_atual=Decimal(str(qtd)),
            data_entrada=hoje,
            data_validade=validade,
            status="checado",
        ))
        recebidas[it.id] = ja + qtd
        recebeu_algo = True

    if not recebeu_algo:
        raise HTTPException(status_code=400, detail="Informe ao menos um item com quantidade recebida")

    envio.status = "entregue"
    envio.entregue_em = datetime.utcnow()

    forn = envio.fornecedor
    if forn and forn.usuario_id:
        criar_notificacao(
            db,
            usuario_id=forn.usuario_id,
            tipo="pedido_entregue",
            titulo="Pedido recebido na cozinha",
            mensagem="A cozinha confirmou o recebimento dos produtos.",
            referencia_tipo="solicitacao_fornecedor",
            referencia_id=envio.id,
        )
    notificar_perfis(
        db,
        ["direcao", "coordenacao", "admin"],
        tipo="pedido_entregue",
        titulo="Pedido entregue",
        mensagem=f"Recebimento confirmado — {forn.razao_social if forn else 'fornecedor'}.",
        referencia_tipo="solicitacao_fornecedor",
        referencia_id=envio.id,
    )
    db.commit()
    envio = _carregar_envio_completo(db, envio_id)
    return envio_to_out(db, envio)


@router_est.post("/movimentacoes", response_model=MovimentacaoOut, status_code=201)
def registrar_movimentacao(payload: MovimentacaoCreate, db: Session = Depends(get_db), current_user=Depends(require_perfil("cozinha", "admin"))):
    est = db.query(Estoque).filter(Estoque.id == payload.estoque_id).first()
    if not est:
        raise HTTPException(status_code=404, detail="Lote não encontrado")
    if payload.tipo in ("saida", "perda") and est.quantidade_atual < payload.quantidade:
        raise HTTPException(status_code=400, detail="Quantidade insuficiente no estoque")

    if payload.tipo == "entrada":
        est.quantidade_atual += payload.quantidade
    elif payload.tipo in ("saida", "perda"):
        est.quantidade_atual -= payload.quantidade
        if est.quantidade_atual == 0:
            est.status = "baixado" if payload.tipo == "saida" else "perdido"

    mov = MovimentacaoEstoque(
        id=str(uuid.uuid4()),
        estoque_id=payload.estoque_id,
        usuario_id=current_user.id,
        docente_id=payload.docente_id,
        tipo=payload.tipo,
        quantidade=payload.quantidade,
        motivo=payload.motivo,
    )
    db.add(mov)
    db.commit()
    db.refresh(mov)
    return mov


def _movimentacao_to_out(mov: MovimentacaoEstoque) -> MovimentacaoOut:
    data = MovimentacaoOut.model_validate(mov).model_dump()
    prod = mov.estoque.produto if mov.estoque else None
    if prod:
        data["produto_nome"] = prod.nome
        data["unidade_medida"] = prod.unidade_medida
    return MovimentacaoOut(**data)


@router_est.get("/movimentacoes", response_model=List[MovimentacaoOut])
def listar_movimentacoes(
    estoque_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = db.query(MovimentacaoEstoque).options(
        joinedload(MovimentacaoEstoque.estoque).joinedload(Estoque.produto).joinedload(Produto.unidade_opcao),
        joinedload(MovimentacaoEstoque.estoque).joinedload(Estoque.produto).joinedload(Produto.apresentacao_opcao),
    )
    if _eh_solicitante(current_user):
        q = q.filter(MovimentacaoEstoque.docente_id == current_user.id)
    if estoque_id:
        q = q.filter(MovimentacaoEstoque.estoque_id == estoque_id)
    movs = q.order_by(MovimentacaoEstoque.criado_em.desc()).all()
    return [_movimentacao_to_out(m) for m in movs]


# ── Aquisições Diretas ────────────────────────────────────────────────────────

router_aq = APIRouter()


@router_aq.get("", response_model=List[AquisicaoOut])
def listar_aquisicoes(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.query(AquisicaoDireta).options(joinedload(AquisicaoDireta.produto)).order_by(AquisicaoDireta.data_aquisicao.desc()).all()


@router_aq.post("", response_model=AquisicaoOut, status_code=201)
def criar_aquisicao(payload: AquisicaoCreate, db: Session = Depends(get_db), current_user=Depends(require_perfil("admin", "direcao"))):
    from datetime import timedelta
    data_validade = payload.data_validade or (payload.data_aquisicao + timedelta(days=30))
    aq = AquisicaoDireta(
        id=str(uuid.uuid4()),
        responsavel_id=current_user.id,
        data_validade=data_validade,
        **payload.model_dump(exclude={"data_validade"}),
    )
    db.add(aq)
    db.flush()
    est = Estoque(
        id=str(uuid.uuid4()),
        produto_id=payload.produto_id,
        recebido_por=current_user.id,
        quantidade_recebida=payload.quantidade,
        quantidade_atual=payload.quantidade,
        data_entrada=payload.data_aquisicao,
        data_validade=data_validade,
        status="checado",
        origem_entrada="aquisicao_direta",
        aquisicao_direta_id=aq.id,
    )
    db.add(est)
    db.commit()
    db.refresh(aq)
    return db.query(AquisicaoDireta).options(joinedload(AquisicaoDireta.produto)).filter(AquisicaoDireta.id == aq.id).first()


# ── Fornecedores ──────────────────────────────────────────────────────────────

router_forn = APIRouter()


@router_forn.get("", response_model=List[FornecedorOut])
def listar_fornecedores(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.query(Fornecedor).options(joinedload(Fornecedor.usuario)).all()


@router_forn.post("", response_model=FornecedorOut, status_code=201)
def criar_fornecedor(payload: FornecedorCreate, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    if db.query(Usuario).filter(Usuario.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email já cadastrado")
    user = Usuario(
        id=str(uuid.uuid4()),
        nome=payload.razao_social,
        email=payload.email,
        senha_hash=get_password_hash(payload.senha),
        perfil="fornecedor",
    )
    db.add(user)
    db.flush()
    forn = Fornecedor(
        id=str(uuid.uuid4()),
        usuario_id=user.id,
        razao_social=payload.razao_social,
        cnpj=payload.cnpj,
        contato=payload.contato,
    )
    db.add(forn)
    db.commit()
    db.refresh(forn)
    return db.query(Fornecedor).options(joinedload(Fornecedor.usuario)).filter(Fornecedor.id == forn.id).first()


@router_forn.put("/{forn_id}", response_model=FornecedorOut)
def atualizar_fornecedor(forn_id: str, payload: FornecedorUpdate, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    forn = db.query(Fornecedor).options(joinedload(Fornecedor.usuario)).filter(Fornecedor.id == forn_id).first()
    if not forn:
        raise HTTPException(status_code=404, detail="Fornecedor não encontrado")
    data = payload.model_dump(exclude_none=True)
    email = data.pop("email", None)
    senha = data.pop("senha", None)
    for field, value in data.items():
        setattr(forn, field, value)
    user = forn.usuario
    if not user:
        raise HTTPException(status_code=400, detail="Usuário vinculado ao fornecedor não encontrado")
    if email is not None:
        email = email.strip()
        if not email:
            raise HTTPException(status_code=422, detail="E-mail é obrigatório")
        if email != user.email and db.query(Usuario).filter(Usuario.email == email).first():
            raise HTTPException(status_code=400, detail="Email já cadastrado")
        user.email = email
    if senha:
        user.senha_hash = get_password_hash(senha)
    db.commit()
    db.refresh(forn)
    return db.query(Fornecedor).options(joinedload(Fornecedor.usuario)).filter(Fornecedor.id == forn.id).first()


# ── Relatórios ────────────────────────────────────────────────────────────────

router_rel = APIRouter()

_STATUS_CUSTO_DOCENTE = ("enviada", "em_analise", "aprovada")


def _preco_unitario_cotacao(it: ItemFornecedor) -> Optional[float]:
    if it.pode_entregar is False:
        return None
    if it.preco_unitario is not None:
        return float(it.preco_unitario)
    if it.preco_total and it.quantidade_entregavel and float(it.quantidade_entregavel) > 0:
        return float(it.preco_total) / float(it.quantidade_entregavel)
    return None


def _custo_item_legado(it: ItemFornecedor) -> float:
    if it.preco_total is not None:
        return float(it.preco_total)
    pu = _preco_unitario_cotacao(it)
    if pu and it.item_solicitacao:
        qtd = float(it.item_solicitacao.quantidade_comprar or it.item_solicitacao.quantidade_solicitada or 0)
        return pu * qtd
    return 0.0


def _periodo_nome_solicitacao(sol: Solicitacao) -> str:
    if sol.periodo:
        return sol.periodo.nome
    return f"{sol.mes:02d}/{sol.ano}"


def _carregar_solicitacoes_periodo(
    db: Session,
    periodo_id: str,
    cache: Dict[str, List[Solicitacao]],
) -> List[Solicitacao]:
    if periodo_id not in cache:
        cache[periodo_id] = db.query(Solicitacao).options(
            joinedload(Solicitacao.docente),
            joinedload(Solicitacao.periodo),
            joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto),
        ).filter(
            Solicitacao.periodo_id == periodo_id,
            Solicitacao.status.in_(_STATUS_CUSTO_DOCENTE),
        ).all()
    return cache[periodo_id]


def _acumular_custo_docente(
    por_docente: dict,
    docente_nome: str,
    detalhe: CustoDocenteItemOut,
) -> None:
    if docente_nome not in por_docente:
        por_docente[docente_nome] = {"custo": 0.0, "itens": []}
    por_docente[docente_nome]["custo"] += detalhe.custo
    por_docente[docente_nome]["itens"].append(detalhe)


@router_rel.get("/estoque-atual")
def estoque_atual(db: Session = Depends(get_db), _=Depends(get_current_user)):
    items = db.query(Estoque).options(
        *_PRODUTO_ESTOQUE_OPTS,
        joinedload(Estoque.fornecedor),
        joinedload(Estoque.aquisicao),
    ).filter(Estoque.status.notin_(["baixado", "perdido"])).all()
    items = sorted(
        items,
        key=lambda e: (
            (e.produto.categoria.nome if e.produto.categoria else ""),
            e.produto.nome,
        ),
    )
    return [
        {
            "produto": e.produto.nome,
            "apresentacao": e.produto.apresentacao,
            "categoria": e.produto.categoria.nome if e.produto.categoria else "",
            "quantidade_atual": float(e.quantidade_atual),
            "unidade": e.produto.unidade_medida,
            "data_validade": str(e.data_validade),
            "status": e.status,
            "origem_entrada": e.origem_entrada,
            "origem_label": _estoque_origem_label(e),
        }
        for e in items
    ]


@router_rel.get("/consumo-docente")
def consumo_docente(mes: int, ano: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    sols = db.query(Solicitacao).options(
        joinedload(Solicitacao.docente),
        joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto),
    ).filter(Solicitacao.mes == mes, Solicitacao.ano == ano).all()
    result = []
    for s in sols:
        for item in s.itens:
            result.append({
                "docente": s.docente.nome,
                "produto": item.produto.nome if item.produto else (item.produto_nome or ""),
                "quantidade": float(item.quantidade_solicitada),
                "unidade": item.produto.unidade_medida if item.produto else "",
            })
    return result


@router_rel.get("/custo-total")
def custo_total(
    data_inicio: date,
    data_fim: date,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    from sqlalchemy import func
    cotacoes = db.query(ItemFornecedor).join(SolicitacaoFornecedor).filter(
        SolicitacaoFornecedor.status.in_(["aprovada", "em_entrega", "entregue"]),
        SolicitacaoFornecedor.aprovado_em >= datetime.combine(data_inicio, datetime.min.time()),
        SolicitacaoFornecedor.aprovado_em <= datetime.combine(data_fim, datetime.max.time()),
    ).all()
    total_cotacoes = sum(float(c.preco_total or 0) for c in cotacoes)
    aquisicoes = db.query(AquisicaoDireta).filter(
        AquisicaoDireta.data_aquisicao >= data_inicio,
        AquisicaoDireta.data_aquisicao <= data_fim,
    ).all()
    total_aquisicoes = sum(float(a.valor_total) for a in aquisicoes)
    return {
        "data_inicio": str(data_inicio),
        "data_fim": str(data_fim),
        "total_cotacoes": total_cotacoes,
        "total_aquisicoes": total_aquisicoes,
        "total": total_cotacoes + total_aquisicoes,
    }


@router_rel.get("/custo-docente", response_model=List[CustoDocenteOut])
def custo_docente(
    data_inicio: date,
    data_fim: date,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    envios = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.solicitacao).joinedload(Solicitacao.docente),
        joinedload(SolicitacaoFornecedor.solicitacao).joinedload(Solicitacao.periodo),
        joinedload(SolicitacaoFornecedor.pedido_compra).joinedload(PedidoCompra.periodo),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_solicitacao)
            .joinedload(ItemSolicitacao.produto),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_pedido)
            .joinedload(ItemPedido.produto),
    ).filter(
        SolicitacaoFornecedor.status.in_(["aprovada", "em_entrega", "entregue"]),
        SolicitacaoFornecedor.aprovado_em >= datetime.combine(data_inicio, datetime.min.time()),
        SolicitacaoFornecedor.aprovado_em <= datetime.combine(data_fim, datetime.max.time()),
    ).all()

    # #region agent log
    import json as _json
    _log_path = os.path.join(os.path.dirname(__file__), "..", "..", "..", "debug-68b23d.log")
    try:
        with open(_log_path, "a", encoding="utf-8") as _f:
            _f.write(_json.dumps({"sessionId": "68b23d", "hypothesisId": "E", "location": "resources.py:custo_docente", "message": "envios_aprovados", "data": {"count": len(envios), "data_inicio": str(data_inicio), "data_fim": str(data_fim)}, "timestamp": int(datetime.now().timestamp() * 1000)}) + "\n")
    except Exception:
        pass
    # #endregion

    por_docente: dict = {}
    solicitacoes_cache: Dict[str, List[Solicitacao]] = {}

    for envio in envios:
        forn_nome = envio.fornecedor.razao_social if envio.fornecedor else None

        if envio.solicitacao_id and envio.solicitacao:
            sol = envio.solicitacao
            docente_nome = sol.docente.nome if sol.docente else "Desconhecido"
            periodo_nome = _periodo_nome_solicitacao(sol)
            for it in envio.itens:
                if not it.item_solicitacao_id or not it.item_solicitacao:
                    continue
                item_sol = it.item_solicitacao
                prod = item_sol.produto
                custo = _custo_item_legado(it)
                if custo <= 0:
                    continue
                qtd = float(item_sol.quantidade_comprar or item_sol.quantidade_solicitada or 0)
                pu = _preco_unitario_cotacao(it)
                _acumular_custo_docente(por_docente, docente_nome, CustoDocenteItemOut(
                    periodo=periodo_nome,
                    produto=prod.nome if prod else (item_sol.produto_nome or "—"),
                    quantidade=qtd,
                    unidade=prod.unidade_medida if prod else None,
                    preco_unitario=pu,
                    custo=custo,
                    fornecedor=forn_nome,
                ))
            continue

        if not envio.pedido_compra_id or not envio.pedido_compra:
            continue

        pedido = envio.pedido_compra
        if not pedido.periodo_id:
            continue

        periodo_nome = pedido.periodo.nome if pedido.periodo else "—"
        solicitacoes = _carregar_solicitacoes_periodo(db, pedido.periodo_id, solicitacoes_cache)

        for it in envio.itens:
            if not it.item_pedido_id or not it.item_pedido:
                continue
            item_pedido = it.item_pedido
            produto_id = item_pedido.produto_id
            preco_unit = _preco_unitario_cotacao(it)
            if preco_unit is None:
                continue
            prod = item_pedido.produto

            for sol in solicitacoes:
                docente_nome = sol.docente.nome if sol.docente else "Desconhecido"
                for item_sol in _itens_enviaveis(sol):
                    if item_sol.produto_id != produto_id:
                        continue
                    qtd = float(item_sol.quantidade_comprar)
                    if qtd <= 0:
                        continue
                    custo_linha = qtd * preco_unit
                    _acumular_custo_docente(por_docente, docente_nome, CustoDocenteItemOut(
                        periodo=periodo_nome,
                        produto=prod.nome if prod else (item_sol.produto_nome or "—"),
                        quantidade=qtd,
                        unidade=prod.unidade_medida if prod else None,
                        preco_unitario=preco_unit,
                        custo=custo_linha,
                        fornecedor=forn_nome,
                    ))

    return [
        CustoDocenteOut(docente=nome, custo=round(dados["custo"], 2), itens=dados["itens"])
        for nome, dados in sorted(por_docente.items())
    ]


@router_rel.get("/custo-fornecedor")
def custo_fornecedor(
    data_inicio: date,
    data_fim: date,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    envios = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.itens),
    ).filter(
        SolicitacaoFornecedor.status.in_(["aprovada", "em_entrega", "entregue"]),
        SolicitacaoFornecedor.aprovado_em >= datetime.combine(data_inicio, datetime.min.time()),
        SolicitacaoFornecedor.aprovado_em <= datetime.combine(data_fim, datetime.max.time()),
    ).all()
    por_fornecedor: dict = {}
    for envio in envios:
        nome = envio.fornecedor.razao_social if envio.fornecedor else "Desconhecido"
        total = sum(float(it.preco_total or 0) for it in envio.itens)
        por_fornecedor[nome] = por_fornecedor.get(nome, 0) + total
    return [{"fornecedor": k, "custo": v} for k, v in sorted(por_fornecedor.items())]
