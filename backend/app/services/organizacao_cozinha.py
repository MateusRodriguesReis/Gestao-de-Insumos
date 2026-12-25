"""Lista de insumos por professor após recebimento (organização da cozinha)."""
from collections import defaultdict
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func

from app.models import (
    Solicitacao,
    ItemSolicitacao,
    PedidoCompra,
    SolicitacaoFornecedor,
    ItemFornecedor,
    Estoque,
    Produto,
    PeriodoSolicitacao,
    PeriodoCategoria,
)
STATUS_SOL_APROVADA = ("aprovada",)


def _itens_enviaveis(sol: Solicitacao) -> List[ItemSolicitacao]:
    enviaveis = []
    for it in sol.itens:
        if it.produto_id is not None:
            enviaveis.append(it)
        elif it.sugerido and it.sugestao_status == "aprovada":
            enviaveis.append(it)
    return enviaveis


def _qtd_recebida_item_fornecedor(db: Session, item_fornecedor_id: str) -> float:
    row = (
        db.query(func.coalesce(func.sum(Estoque.quantidade_recebida), 0))
        .filter(Estoque.item_fornecedor_id == item_fornecedor_id)
        .scalar()
    )
    return float(row or 0)


def _map_recebido_por_produto_periodo(db: Session, periodo_id: str) -> Dict[str, float]:
    """Total recebido por produto_id nos envios do período (consolidado ou avulso)."""
    pedido = db.query(PedidoCompra).filter(PedidoCompra.periodo_id == periodo_id).first()
    totais: Dict[str, float] = defaultdict(float)

    envios_q = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.itens).joinedload(ItemFornecedor.item_pedido),
        joinedload(SolicitacaoFornecedor.itens).joinedload(ItemFornecedor.item_solicitacao),
    )
    if pedido:
        envios_q = envios_q.filter(SolicitacaoFornecedor.pedido_compra_id == pedido.id)
    else:
        envios_q = envios_q.join(Solicitacao, SolicitacaoFornecedor.solicitacao_id == Solicitacao.id).filter(
            Solicitacao.periodo_id == periodo_id
        )

    for envio in envios_q.filter(
        SolicitacaoFornecedor.status.in_(("em_entrega", "entregue"))
    ).all():
        for iforn in envio.itens:
            qtd = _qtd_recebida_item_fornecedor(db, iforn.id)
            if qtd <= 0:
                continue
            pid = None
            if iforn.item_pedido_id and iforn.item_pedido:
                pid = iforn.item_pedido.produto_id
            elif iforn.item_solicitacao_id and iforn.item_solicitacao:
                pid = iforn.item_solicitacao.produto_id
            if pid:
                totais[pid] += qtd
    return dict(totais)


def _map_comprar_por_produto(solicitacoes: List[Solicitacao]) -> Dict[str, float]:
    totais: Dict[str, float] = defaultdict(float)
    for sol in solicitacoes:
        if sol.status not in STATUS_SOL_APROVADA:
            continue
        for it in _itens_enviaveis(sol):
            if not it.produto_id:
                continue
            q = float(it.quantidade_comprar or 0)
            if q > 0:
                totais[it.produto_id] += q
    return dict(totais)


def _qtd_recebida_item_solicitacao(
    db: Session,
    it: ItemSolicitacao,
    recebido_produto: Dict[str, float],
    comprar_produto: Dict[str, float],
) -> float:
    """Recebido atribuído ao item (direto ou proporcional ao comprar no período)."""
    if not it.produto_id:
        return 0.0
    direct = (
        db.query(func.coalesce(func.sum(Estoque.quantidade_recebida), 0))
        .join(ItemFornecedor, Estoque.item_fornecedor_id == ItemFornecedor.id)
        .filter(ItemFornecedor.item_solicitacao_id == it.id)
        .scalar()
    )
    if direct and float(direct) > 0:
        return float(direct)

    q_comprar = float(it.quantidade_comprar or 0)
    if q_comprar <= 0:
        return 0.0
    total_rec = recebido_produto.get(it.produto_id, 0.0)
    total_comprar = comprar_produto.get(it.produto_id, 0.0)
    if total_comprar <= 0:
        return 0.0
    return total_rec * (q_comprar / total_comprar)


def periodo_tem_recebimento(db: Session, periodo_id: str) -> bool:
    recebido = _map_recebido_por_produto_periodo(db, periodo_id)
    return any(q > 0 for q in recebido.values())


def _carregar_solicitacoes_periodo(db: Session, periodo_id: str) -> List[Solicitacao]:
    return (
        db.query(Solicitacao)
        .options(
            joinedload(Solicitacao.docente),
            joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.categoria),
            joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.apresentacao_opcao),
            joinedload(Solicitacao.itens).joinedload(ItemSolicitacao.produto).joinedload(Produto.unidade_opcao),
        )
        .filter(Solicitacao.periodo_id == periodo_id, Solicitacao.status.in_(STATUS_SOL_APROVADA))
        .all()
    )


def listar_periodos_com_recebimento(db: Session) -> List[PeriodoSolicitacao]:
    periodos = (
        db.query(PeriodoSolicitacao)
        .options(joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria))
        .order_by(PeriodoSolicitacao.criado_em.desc())
        .all()
    )
    return [p for p in periodos if periodo_tem_recebimento(db, p.id)]


def montar_organizacao_periodo(
    db: Session,
    periodo_id: str,
    docente_id: Optional[str] = None,
) -> Tuple[Optional[PeriodoSolicitacao], List[dict], bool]:
    periodo = db.query(PeriodoSolicitacao).filter(PeriodoSolicitacao.id == periodo_id).first()
    if not periodo:
        return None, [], False
    tem_rec = periodo_tem_recebimento(db, periodo_id)
    solicitacoes = _carregar_solicitacoes_periodo(db, periodo_id)
    if docente_id:
        solicitacoes = [s for s in solicitacoes if s.docente_id == docente_id]

    recebido_produto = _map_recebido_por_produto_periodo(db, periodo_id)
    comprar_produto = _map_comprar_por_produto(
        _carregar_solicitacoes_periodo(db, periodo_id)
    )

    docentes_map: Dict[str, dict] = {}
    for sol in solicitacoes:
        doc_id = sol.docente_id
        if doc_id not in docentes_map:
            docentes_map[doc_id] = {
                "docente_id": doc_id,
                "docente_nome": sol.docente.nome if sol.docente else "—",
                "solicitacao_id": sol.id,
                "mes": sol.mes,
                "ano": sol.ano,
                "itens": [],
            }
        for it in _itens_enviaveis(sol):
            q_sol = float(it.quantidade_solicitada)
            q_comprar = float(it.quantidade_comprar or 0)
            q_rec = _qtd_recebida_item_solicitacao(db, it, recebido_produto, comprar_produto)
            q_esperado = q_comprar if q_comprar > 0 else q_sol
            q_falta = max(0.0, q_esperado - q_rec) if q_comprar > 0 else 0.0
            prod = it.produto
            docentes_map[doc_id]["itens"].append({
                "item_id": it.id,
                "produto_id": it.produto_id,
                "produto_nome": prod.nome if prod else (it.produto_nome or "—"),
                "apresentacao": prod.apresentacao if prod else None,
                "unidade_medida": prod.unidade_medida if prod else None,
                "categoria_nome": prod.categoria.nome if prod and prod.categoria else None,
                "quantidade_solicitada": q_sol,
                "quantidade_comprar": q_comprar,
                "quantidade_recebida": round(q_rec, 3),
                "quantidade_falta": round(q_falta, 3),
                "quantidade_separada": float(it.quantidade_separada or 0),
                "quantidade_baixada": float(it.quantidade_baixada or 0),
                "observacao": it.observacao,
            })

    docentes = sorted(docentes_map.values(), key=lambda d: d["docente_nome"])
    for d in docentes:
        d["itens"] = sorted(
            d["itens"],
            key=lambda i: (i.get("categoria_nome") or "", i.get("produto_nome") or ""),
        )
    return periodo, docentes, tem_rec
