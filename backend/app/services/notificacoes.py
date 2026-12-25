"""Serviço de notificações de domínio (criação/consulta de avisos).
"""
import uuid
from sqlalchemy.orm import Session
from app.models import Notificacao, Usuario


def criar_notificacao(
    db: Session,
    *,
    usuario_id: str,
    tipo: str,
    titulo: str,
    mensagem: str | None = None,
    referencia_tipo: str | None = None,
    referencia_id: str | None = None,
) -> Notificacao:
    n = Notificacao(
        id=str(uuid.uuid4()),
        usuario_id=usuario_id,
        tipo=tipo,
        titulo=titulo,
        mensagem=mensagem,
        referencia_tipo=referencia_tipo,
        referencia_id=referencia_id,
    )
    db.add(n)
    return n


def notificar_perfis(
    db: Session,
    perfis: list[str],
    *,
    tipo: str,
    titulo: str,
    mensagem: str | None = None,
    referencia_tipo: str | None = None,
    referencia_id: str | None = None,
) -> None:
    usuarios = db.query(Usuario).filter(Usuario.perfil.in_(perfis), Usuario.ativo == True).all()
    for u in usuarios:
        criar_notificacao(
            db,
            usuario_id=u.id,
            tipo=tipo,
            titulo=titulo,
            mensagem=mensagem,
            referencia_tipo=referencia_tipo,
            referencia_id=referencia_id,
        )
