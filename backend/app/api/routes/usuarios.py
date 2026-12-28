"""Rotas de gestão de usuários (CRUD/ativação/perfis).
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import secrets
from app.db.session import get_db
from app.api.deps import get_current_user, require_perfil
from app.models import Usuario
from app.schemas import UsuarioCreate, UsuarioUpdate, UsuarioOut, UsuarioResetSenhaOut
from app.core.security import get_password_hash
import uuid

router = APIRouter()


@router.get("", response_model=List[UsuarioOut])
def listar(db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    return db.query(Usuario).all()


@router.post("", response_model=UsuarioOut, status_code=201)
def criar(payload: UsuarioCreate, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    if payload.perfil == "fornecedor":
        raise HTTPException(
            status_code=400,
            detail="Usuários fornecedor devem ser criados pelo menu Fornecedores",
        )
    if db.query(Usuario).filter(Usuario.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email já cadastrado")
    user = Usuario(
        id=str(uuid.uuid4()),
        nome=payload.nome,
        email=payload.email,
        senha_hash=get_password_hash(payload.senha),
        perfil=payload.perfil,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.get("/{user_id}", response_model=UsuarioOut)
def buscar(user_id: str, db: Session = Depends(get_db), _=Depends(get_current_user)):
    user = db.query(Usuario).filter(Usuario.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    return user


@router.put("/{user_id}", response_model=UsuarioOut)
def atualizar(user_id: str, payload: UsuarioUpdate, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    user = db.query(Usuario).filter(Usuario.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    if user.perfil == "fornecedor":
        raise HTTPException(
            status_code=400,
            detail="Usuários fornecedor devem ser editados pelo menu Fornecedores",
        )
    if payload.perfil == "fornecedor":
        raise HTTPException(
            status_code=400,
            detail="Usuários fornecedor devem ser criados pelo menu Fornecedores",
        )
    for field, value in payload.model_dump(exclude_none=True).items():
        if field == "senha":
            user.senha_hash = get_password_hash(value)
        else:
            setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=204)
def deletar(user_id: str, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    user = db.query(Usuario).filter(Usuario.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    if user.perfil == "fornecedor":
        raise HTTPException(
            status_code=400,
            detail="Usuários fornecedor devem ser desativados pelo menu Fornecedores",
        )
    user.ativo = False
    db.commit()


@router.post("/{user_id}/reset-senha", response_model=UsuarioResetSenhaOut)
def resetar_senha(
    user_id: str,
    db: Session = Depends(get_db),
    _=Depends(require_perfil("admin")),
):
    user = db.query(Usuario).filter(Usuario.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    senha_temporaria = secrets.token_urlsafe(12)
    user.senha_hash = get_password_hash(senha_temporaria)
    db.commit()
    db.refresh(user)
    return {"usuario": user, "senha_temporaria": senha_temporaria}
