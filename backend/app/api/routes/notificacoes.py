"""Rotas de notificações para o usuário.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models import Notificacao
from app.schemas import NotificacaoOut

router = APIRouter()


@router.get("", response_model=List[NotificacaoOut])
def listar(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return (
        db.query(Notificacao)
        .filter(Notificacao.usuario_id == current_user.id)
        .order_by(Notificacao.criado_em.desc())
        .limit(50)
        .all()
    )


@router.get("/nao-lidas/count")
def contar_nao_lidas(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    count = (
        db.query(Notificacao)
        .filter(Notificacao.usuario_id == current_user.id, Notificacao.lido == False)
        .count()
    )
    return {"count": count}


@router.put("/{notif_id}/lida", response_model=NotificacaoOut)
def marcar_lida(notif_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    n = db.query(Notificacao).filter(
        Notificacao.id == notif_id,
        Notificacao.usuario_id == current_user.id,
    ).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notificação não encontrada")
    n.lido = True
    db.commit()
    db.refresh(n)
    return n


@router.put("/marcar-todas-lidas")
def marcar_todas_lidas(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    db.query(Notificacao).filter(
        Notificacao.usuario_id == current_user.id,
        Notificacao.lido == False,
    ).update({"lido": True})
    db.commit()
    return {"ok": True}


@router.delete("/lidas")
def apagar_lidas(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    deleted = (
        db.query(Notificacao)
        .filter(Notificacao.usuario_id == current_user.id, Notificacao.lido == True)
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"deleted": deleted}
