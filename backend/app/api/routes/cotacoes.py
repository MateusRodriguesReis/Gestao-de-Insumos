"""Rotas de cotações/envios para fornecedores.
"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.api.deps import require_write, require_perfil
from app.models import (
    SolicitacaoFornecedor, ItemFornecedor, ItemSolicitacao, Solicitacao,
    PedidoCompra, ItemPedido,
)
from app.schemas import SolicitacaoFornecedorOut, RejeitarCotacaoRequest
from app.api.routes.resources import envio_to_out, listar_todos_envios, _carregar_envio_completo, _listar_envios
from app.services.notificacoes import criar_notificacao

router = APIRouter()


@router.get("/envios", response_model=List[SolicitacaoFornecedorOut])
def listar_envios(
    status: Optional[str] = None,
    status_in: Optional[str] = Query(None, description="Status separados por vírgula"),
    db: Session = Depends(get_db),
    _=Depends(require_perfil("admin", "direcao", "coordenacao")),
):
    statuses = [s.strip() for s in status_in.split(",") if s.strip()] if status_in else None
    return listar_todos_envios(db, status=status, status_in=statuses)


@router.get("/pendentes", response_model=List[SolicitacaoFornecedorOut])
def listar_pendentes(db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
    return listar_todos_envios(db, status="aguardando_direcao")


@router.post("/{envio_id}/aprovar", response_model=SolicitacaoFornecedorOut)
def aprovar_cotacao(
    envio_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(require_write("direcao")),
):
    envio = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.solicitacao),
    ).filter(SolicitacaoFornecedor.id == envio_id).first()
    if not envio:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")
    if envio.status != "aguardando_direcao":
        raise HTTPException(status_code=400, detail="Cotação não está aguardando aprovação")

    envio.status = "aprovada"
    envio.aprovado_por = current_user.id
    envio.aprovado_em = datetime.utcnow()

    forn = envio.fornecedor
    if forn and forn.usuario_id:
        criar_notificacao(
            db,
            usuario_id=forn.usuario_id,
            tipo="cotacao_aprovada",
            titulo="Cotação aprovada",
            mensagem="A Direção aprovou seus preços. Você pode confirmar o envio.",
            referencia_tipo="solicitacao_fornecedor",
            referencia_id=envio.id,
        )
    db.commit()
    envio = _carregar_envio_completo(db, envio_id)
    return envio_to_out(db, envio) if envio else None


@router.post("/{envio_id}/rejeitar", response_model=SolicitacaoFornecedorOut)
def rejeitar_cotacao(
    envio_id: str,
    payload: RejeitarCotacaoRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_write("direcao")),
):
    if not payload.observacao or not payload.observacao.strip():
        raise HTTPException(status_code=422, detail="Observação obrigatória ao rejeitar")

    envio = db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
    ).filter(SolicitacaoFornecedor.id == envio_id).first()
    if not envio:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")
    if envio.status != "aguardando_direcao":
        raise HTTPException(status_code=400, detail="Cotação não está aguardando aprovação")

    envio.status = "rejeitada"
    envio.observacao_rejeicao = payload.observacao.strip()
    envio.aprovado_por = current_user.id
    envio.aprovado_em = datetime.utcnow()

    forn = envio.fornecedor
    if forn and forn.usuario_id:
        criar_notificacao(
            db,
            usuario_id=forn.usuario_id,
            tipo="cotacao_rejeitada",
            titulo="Cotação rejeitada",
            mensagem=payload.observacao.strip(),
            referencia_tipo="solicitacao_fornecedor",
            referencia_id=envio.id,
        )
    db.commit()
    envio = _carregar_envio_completo(db, envio_id)
    return envio_to_out(db, envio) if envio else None


def _carregar_envio(db: Session, envio_id: str) -> SolicitacaoFornecedor:
    return db.query(SolicitacaoFornecedor).options(
        joinedload(SolicitacaoFornecedor.fornecedor),
        joinedload(SolicitacaoFornecedor.solicitacao).joinedload(Solicitacao.docente),
        joinedload(SolicitacaoFornecedor.pedido_compra).joinedload(PedidoCompra.periodo),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_solicitacao)
            .joinedload(ItemSolicitacao.produto),
        joinedload(SolicitacaoFornecedor.itens)
            .joinedload(ItemFornecedor.item_pedido)
            .joinedload(ItemPedido.produto),
    ).filter(SolicitacaoFornecedor.id == envio_id).first()


@router.post("/solicitacoes/{sol_id}/reenviar-fornecedor", response_model=List[SolicitacaoFornecedorOut])
def reenviar_fornecedor(
    sol_id: str,
    fornecedor_id: str = Query(...),
    db: Session = Depends(get_db),
    _=Depends(require_write("direcao")),
):
    envio = db.query(SolicitacaoFornecedor).filter(
        SolicitacaoFornecedor.solicitacao_id == sol_id,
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
    return _listar_envios(db, sol_id)
