"""Rotas do portal do fornecedor (respostas de disponibilidade/preço).
"""
from datetime import datetime, date
from decimal import Decimal
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models import (
    Fornecedor, SolicitacaoFornecedor, ItemFornecedor, ItemSolicitacao, Solicitacao,
    ItemPedido, PedidoCompra,
)
from app.schemas import SolicitacaoFornecedorOut, ItemFornecedorResposta, ConfirmarEntregaRequest
from app.api.routes.resources import envio_to_out
from app.services.notificacoes import notificar_perfis

router = APIRouter()


def get_current_fornecedor(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> Fornecedor:
    if current_user.perfil != "fornecedor":
        raise HTTPException(status_code=403, detail="Acesso restrito a fornecedores")
    forn = db.query(Fornecedor).filter(Fornecedor.usuario_id == current_user.id).first()
    if not forn:
        raise HTTPException(status_code=404, detail="Cadastro de fornecedor não encontrado")
    return forn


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


def _carregar_envio(db: Session, envio_id: str, forn_id: str) -> SolicitacaoFornecedor:
    q = db.query(SolicitacaoFornecedor).options(*_envio_query_options())
    envio = q.filter(SolicitacaoFornecedor.id == envio_id).first()
    if not envio:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if envio.fornecedor_id != forn_id:
        raise HTTPException(status_code=403, detail="Esta solicitação não foi enviada para você")
    return envio


def _quantidade_item(resp: ItemFornecedor) -> float:
    if resp.item_pedido:
        return float(resp.item_pedido.quantidade_total)
    if resp.item_solicitacao:
        return float(resp.item_solicitacao.quantidade_solicitada)
    return 0


@router.get("/solicitacoes", response_model=List[SolicitacaoFornecedorOut])
def minhas_solicitacoes(
    db: Session = Depends(get_db),
    forn: Fornecedor = Depends(get_current_fornecedor),
):
    envios = db.query(SolicitacaoFornecedor).options(
        *_envio_query_options()
    ).filter(
        SolicitacaoFornecedor.fornecedor_id == forn.id
    ).order_by(SolicitacaoFornecedor.criado_em.desc()).all()
    return [envio_to_out(db, e) for e in envios]


@router.get("/solicitacoes/{envio_id}", response_model=SolicitacaoFornecedorOut)
def detalhe_solicitacao(
    envio_id: str,
    db: Session = Depends(get_db),
    forn: Fornecedor = Depends(get_current_fornecedor),
):
    envio = _carregar_envio(db, envio_id, forn.id)
    return envio_to_out(db, envio)


@router.put("/itens/{item_fornecedor_id}", response_model=SolicitacaoFornecedorOut)
def responder_item(
    item_fornecedor_id: str,
    payload: ItemFornecedorResposta,
    db: Session = Depends(get_db),
    forn: Fornecedor = Depends(get_current_fornecedor),
):
    resp = db.query(ItemFornecedor).options(
        joinedload(ItemFornecedor.envio),
        joinedload(ItemFornecedor.item_solicitacao),
        joinedload(ItemFornecedor.item_pedido),
    ).filter(ItemFornecedor.id == item_fornecedor_id).first()
    if not resp:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    if not resp.envio or resp.envio.fornecedor_id != forn.id:
        raise HTTPException(status_code=403, detail="Item não pertence a você")
    if resp.envio.status not in ("enviada", "respondida", "rejeitada"):
        raise HTTPException(status_code=400, detail="Não é possível alterar itens neste estado")

    resp.pode_entregar = payload.pode_entregar
    if payload.pode_entregar:
        qtd_sol = _quantidade_item(resp)
        qtd_ent = float(payload.quantidade_entregavel) if payload.quantidade_entregavel is not None else qtd_sol
        if qtd_ent < 0 or qtd_ent > qtd_sol:
            raise HTTPException(status_code=400, detail="Quantidade entregável inválida")
        resp.quantidade_entregavel = Decimal(str(qtd_ent))
        resp.preco_unitario = payload.preco_unitario
        if resp.preco_unitario is not None:
            resp.preco_total = Decimal(str(qtd_ent)) * resp.preco_unitario
        else:
            resp.preco_total = None
    else:
        resp.quantidade_entregavel = Decimal("0")
        resp.preco_unitario = None
        resp.preco_total = None
    resp.observacao = payload.observacao

    envio_id = resp.envio.id
    todos_respondidos = all(
        it.pode_entregar is not None for it in resp.envio.itens
    )
    if todos_respondidos:
        resp.envio.status = "respondida"
        resp.envio.respondido_em = datetime.utcnow()
    db.commit()

    return envio_to_out(db, _carregar_envio(db, envio_id, forn.id))


@router.post("/solicitacoes/{envio_id}/enviar-cotacao", response_model=SolicitacaoFornecedorOut)
def enviar_cotacao(
    envio_id: str,
    db: Session = Depends(get_db),
    forn: Fornecedor = Depends(get_current_fornecedor),
):
    envio = _carregar_envio(db, envio_id, forn.id)
    if envio.status not in ("enviada", "respondida", "rejeitada"):
        raise HTTPException(status_code=400, detail="Cotação não pode ser enviada neste estado")

    for it in envio.itens:
        if it.pode_entregar is None:
            raise HTTPException(status_code=400, detail="Responda todos os itens antes de enviar a cotação")

    envio.status = "aguardando_direcao"
    envio.respondido_em = datetime.utcnow()
    notificar_perfis(
        db,
        ["direcao", "admin"],
        tipo="cotacao_recebida",
        titulo="Nova cotação de fornecedor",
        mensagem=f"{forn.razao_social} enviou preços para análise.",
        referencia_tipo="solicitacao_fornecedor",
        referencia_id=envio.id,
    )
    db.commit()
    return envio_to_out(db, _carregar_envio(db, envio_id, forn.id))


@router.post("/solicitacoes/{envio_id}/confirmar-entrega", response_model=SolicitacaoFornecedorOut)
def confirmar_entrega(
    envio_id: str,
    payload: ConfirmarEntregaRequest,
    db: Session = Depends(get_db),
    forn: Fornecedor = Depends(get_current_fornecedor),
):
    envio = _carregar_envio(db, envio_id, forn.id)

    if envio.status != "aprovada":
        raise HTTPException(status_code=400, detail="Cotação precisa estar aprovada para encerrar a preparação")

    if payload.data_prevista_entrega < date.today():
        raise HTTPException(status_code=422, detail="A data prevista de entrega não pode ser no passado")

    envio.data_prevista_entrega = payload.data_prevista_entrega
    envio.preparacao_encerrada_em = datetime.utcnow()
    envio.status = "em_entrega"
    data_fmt = payload.data_prevista_entrega.strftime("%d/%m/%Y")
    notificar_perfis(
        db,
        ["cozinha", "direcao", "admin"],
        tipo="pedido_em_entrega",
        titulo="Pedido em entrega",
        mensagem=f"{forn.razao_social} encerrou a preparação. Entrega prevista para {data_fmt}.",
        referencia_tipo="solicitacao_fornecedor",
        referencia_id=envio.id,
    )
    db.commit()
    return envio_to_out(db, _carregar_envio(db, envio_id, forn.id))
