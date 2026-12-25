"""Rotas do dashboard (indicadores/resumos).
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from datetime import date, timedelta
from app.db.session import get_db
from app.api.deps import get_current_user
from app.models import Solicitacao, Estoque, PedidoCompra, Produto, SolicitacaoFornecedor
from app.schemas import DashboardStats

router = APIRouter()


@router.get("/stats", response_model=DashboardStats)
def get_stats(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    hoje = date.today()
    alerta_dias = hoje + timedelta(days=7)

    total_sol = db.query(Solicitacao).filter(
        Solicitacao.mes == hoje.month, Solicitacao.ano == hoje.year
    ).count()
    sol_pend = db.query(Solicitacao).filter(
        Solicitacao.mes == hoje.month,
        Solicitacao.ano == hoje.year,
        Solicitacao.status.in_(["rascunho", "enviada", "em_analise"]),
    ).count()
    prox_venc = db.query(Estoque).filter(
        Estoque.data_validade <= alerta_dias,
        Estoque.data_validade >= hoje,
        Estoque.quantidade_atual > 0,
    ).count()
    vencidos = db.query(Estoque).filter(
        Estoque.data_validade < hoje,
        Estoque.status.notin_(["baixado", "perdido"]),
    ).count()
    pedidos_ab = db.query(PedidoCompra).filter(
        PedidoCompra.status.in_(["aberto", "em_cotacao"])
    ).count()
    total_prod = db.query(Produto).filter(Produto.ativo == True).count()
    cotacoes_pend = db.query(SolicitacaoFornecedor).filter(
        SolicitacaoFornecedor.status == "aguardando_direcao"
    ).count()
    receb_pend = db.query(SolicitacaoFornecedor).filter(
        SolicitacaoFornecedor.status == "em_entrega"
    ).count()

    return DashboardStats(
        total_solicitacoes_mes=total_sol,
        solicitacoes_pendentes=sol_pend,
        itens_proximos_vencimento=prox_venc,
        itens_vencidos=vencidos,
        pedidos_abertos=pedidos_ab,
        total_produtos_ativos=total_prod,
        cotacoes_pendentes=cotacoes_pend,
        recebimentos_pendentes=receb_pend,
    )
