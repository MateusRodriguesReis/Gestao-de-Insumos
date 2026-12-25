"""Resolução de apresentação e unidade de medida para produtos."""
from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy.orm import Session

from app.models import Apresentacao, UnidadeMedida


def get_or_create_apresentacao(db: Session, nome: Optional[str]) -> Optional[str]:
    if not nome or not str(nome).strip():
        return None
    nome = str(nome).strip()
    row = db.query(Apresentacao).filter(Apresentacao.nome == nome).first()
    if row:
        return row.id
    row = Apresentacao(id=str(uuid.uuid4()), nome=nome)
    db.add(row)
    db.flush()
    return row.id


def get_or_create_unidade(db: Session, nome: Optional[str]) -> str:
    nome = (nome or "un").strip() or "un"
    row = db.query(UnidadeMedida).filter(UnidadeMedida.nome == nome).first()
    if row:
        return row.id
    row = UnidadeMedida(id=str(uuid.uuid4()), nome=nome)
    db.add(row)
    db.flush()
    return row.id


def validar_apresentacao_id(db: Session, apresentacao_id: Optional[str]) -> Optional[str]:
    if not apresentacao_id:
        return None
    row = db.query(Apresentacao).filter(Apresentacao.id == apresentacao_id).first()
    if not row:
        raise ValueError("Apresentação não encontrada")
    return row.id


def validar_unidade_id(db: Session, unidade_medida_id: str) -> str:
    if not unidade_medida_id:
        raise ValueError("Unidade de medida é obrigatória")
    row = db.query(UnidadeMedida).filter(UnidadeMedida.id == unidade_medida_id).first()
    if not row:
        raise ValueError("Unidade de medida não encontrada")
    return row.id


def buscar_produto_duplicado(
    db: Session,
    nome: str,
    unidade_medida_id: str,
    apresentacao_id: Optional[str] = None,
    excluir_id: Optional[str] = None,
):
    """Produto com mesmo nome, apresentação e unidade (case-insensitive no nome)."""
    from app.models import Produto

    nome_norm = (nome or "").strip()
    if not nome_norm or not unidade_medida_id:
        return None
    q = db.query(Produto).filter(
        Produto.nome.ilike(nome_norm),
        Produto.unidade_medida_id == unidade_medida_id,
    )
    if apresentacao_id:
        q = q.filter(Produto.apresentacao_id == apresentacao_id)
    else:
        q = q.filter(Produto.apresentacao_id.is_(None))
    if excluir_id:
        q = q.filter(Produto.id != excluir_id)
    return q.first()


def garantir_produto_unico(
    db: Session,
    nome: str,
    unidade_medida_id: str,
    apresentacao_id: Optional[str] = None,
    excluir_id: Optional[str] = None,
) -> None:
    dup = buscar_produto_duplicado(db, nome, unidade_medida_id, apresentacao_id, excluir_id)
    if dup:
        raise ValueError(
            "Já existe um produto com este nome, apresentação e unidade de medida"
        )
