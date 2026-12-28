"""Rotas de manutenção/apoio operacional (admin).
"""
from typing import Dict, List, Set

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import (
    Usuario,
    Solicitacao,
    ItemSolicitacao,
    PedidoCompra,
    ItemPedido,
    SolicitacaoFornecedor,
    ItemFornecedor,
    Estoque,
    MovimentacaoEstoque,
    AquisicaoDireta,
    Notificacao,
    Auditoria,
)

router = APIRouter()

CONFIRMACAO_TEXTO = "RESETAR"

GRUPOS: Dict[str, dict] = {
    "envios_fornecedor": {
        "label": "Envios e cotações a fornecedores",
        "descricao": "Pedidos enviados à direção/fornecedor e respostas de preço.",
        "modelos": [ItemFornecedor, SolicitacaoFornecedor],
    },
    "pedidos": {
        "label": "Pedidos consolidados",
        "descricao": "Pedidos montados pela direção a partir das solicitações.",
        "modelos": [ItemPedido, PedidoCompra],
    },
    "solicitacoes": {
        "label": "Solicitações de docentes",
        "descricao": "Solicitações preenchidas pelos docentes em cada período.",
        "modelos": [ItemSolicitacao, Solicitacao],
    },
    "movimentacoes": {
        "label": "Movimentações de estoque",
        "descricao": "Saídas, perdas e ajustes registrados na cozinha.",
        "modelos": [MovimentacaoEstoque],
    },
    "estoque": {
        "label": "Lotes de estoque",
        "descricao": "Saldo e lotes em estoque (entradas de fornecedor ou aquisição).",
        "modelos": [Estoque],
    },
    "aquisicoes": {
        "label": "Aquisições diretas",
        "descricao": "Compras avulsas registradas pela direção.",
        "modelos": [AquisicaoDireta],
    },
    "notificacoes": {
        "label": "Notificações",
        "descricao": "Alertas enviados aos usuários no sistema.",
        "modelos": [Notificacao],
    },
    "auditoria": {
        "label": "Logs de auditoria",
        "descricao": "Histórico de alterações registradas no sistema.",
        "modelos": [Auditoria],
    },
}

# Ordem segura respeitando chaves estrangeiras (filhos antes dos pais).
ORDEM_EXCLUSAO = [
    MovimentacaoEstoque,
    Estoque,
    ItemFornecedor,
    SolicitacaoFornecedor,
    ItemPedido,
    PedidoCompra,
    ItemSolicitacao,
    Solicitacao,
    AquisicaoDireta,
    Notificacao,
    Auditoria,
]

DEPENDENCIAS: Dict[str, List[str]] = {
    "estoque": ["movimentacoes"],
    "aquisicoes": ["movimentacoes", "estoque"],
    "solicitacoes": ["envios_fornecedor"],
    "pedidos": ["envios_fornecedor"],
}


def require_admin(current_user: Usuario = Depends(get_current_user)) -> Usuario:
    if current_user.perfil != "admin":
        raise HTTPException(status_code=403, detail="Acesso restrito ao administrador")
    if current_user.email == settings.DEMO_ADMIN_EMAIL and not settings.ALLOW_DEMO_MAINTENANCE:
        raise HTTPException(status_code=403, detail="Manutenção indisponível para o administrador demo")
    return current_user


def _expandir_grupos(selecionados: Set[str]) -> Set[str]:
    expandido = set(selecionados)
    mudou = True
    while mudou:
        mudou = False
        for grupo in list(expandido):
            for dep in DEPENDENCIAS.get(grupo, []):
                if dep not in expandido:
                    expandido.add(dep)
                    mudou = True
    return expandido


def _modelos_dos_grupos(grupos: Set[str]) -> Set[type]:
    modelos: Set[type] = set()
    for gid in grupos:
        if gid not in GRUPOS:
            raise HTTPException(status_code=422, detail=f"Grupo inválido: {gid}")
        for modelo in GRUPOS[gid]["modelos"]:
            modelos.add(modelo)
    return modelos


class GrupoManutencaoOut(BaseModel):
    id: str
    label: str
    descricao: str
    registros: int


class ManutencaoStatusOut(BaseModel):
    grupos: List[GrupoManutencaoOut]
    preservados: List[str]


class ManutencaoExecutarIn(BaseModel):
    grupos: List[str] = Field(min_length=1)
    confirmacao: str


class ManutencaoExecutarOut(BaseModel):
    grupos_executados: List[str]
    grupos_adicionados: List[str]
    removidos: Dict[str, int]


@router.get("/status", response_model=ManutencaoStatusOut)
def status_manutencao(
    db: Session = Depends(get_db),
    _admin: Usuario = Depends(require_admin),
):
    grupos_out: List[GrupoManutencaoOut] = []
    for gid, meta in GRUPOS.items():
        total = sum(db.query(func.count()).select_from(modelo).scalar() or 0 for modelo in meta["modelos"])
        grupos_out.append(GrupoManutencaoOut(
            id=gid,
            label=meta["label"],
            descricao=meta["descricao"],
            registros=total,
        ))
    return ManutencaoStatusOut(
        grupos=grupos_out,
        preservados=[
            "Usuários e fornecedores",
            "Categorias, produtos, apresentações e unidades",
            "Períodos de solicitação (configurações)",
        ],
    )


@router.post("/executar", response_model=ManutencaoExecutarOut)
def executar_manutencao(
    payload: ManutencaoExecutarIn,
    db: Session = Depends(get_db),
    _admin: Usuario = Depends(require_admin),
):
    if payload.confirmacao.strip().upper() != CONFIRMACAO_TEXTO:
        raise HTTPException(
            status_code=422,
            detail=f'Digite "{CONFIRMACAO_TEXTO}" para confirmar a operação',
        )

    selecionados = set(payload.grupos)
    expandido = _expandir_grupos(selecionados)
    adicionados = sorted(expandido - selecionados)
    modelos_alvo = _modelos_dos_grupos(expandido)

    removidos: Dict[str, int] = {}
    try:
        for modelo in ORDEM_EXCLUSAO:
            if modelo not in modelos_alvo:
                continue
            qtd = db.query(modelo).delete(synchronize_session=False)
            removidos[modelo.__tablename__] = qtd
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Falha ao limpar dados: {exc}") from exc

    return ManutencaoExecutarOut(
        grupos_executados=sorted(expandido),
        grupos_adicionados=adicionados,
        removidos=removidos,
    )
