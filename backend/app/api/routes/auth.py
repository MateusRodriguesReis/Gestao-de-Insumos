"""Rotas de autenticação (login/JWT e usuário atual).
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models import Usuario
from app.schemas import LoginRequest, TokenResponse, UsuarioOut, MinhaContaUpdate
from app.core.security import verify_password, create_access_token, get_password_hash
from app.api.deps import get_current_user

router = APIRouter()


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(Usuario).filter(
        Usuario.email == payload.email,
        Usuario.ativo == True
    ).first()
    if not user or not verify_password(payload.senha, user.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email ou senha incorretos",
        )
    token = create_access_token({"sub": user.id, "perfil": user.perfil})
    return TokenResponse(access_token=token, usuario=UsuarioOut.model_validate(user))


@router.get("/me", response_model=UsuarioOut)
def minha_conta(current_user: Usuario = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UsuarioOut)
def atualizar_minha_conta(
    payload: MinhaContaUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    if not verify_password(payload.senha_atual, current_user.senha_hash):
        raise HTTPException(status_code=400, detail="Senha atual incorreta")

    if payload.email:
        novo_email = payload.email.strip()
        if novo_email.lower() != current_user.email.lower():
            if db.query(Usuario).filter(
                Usuario.email == novo_email,
                Usuario.id != current_user.id,
            ).first():
                raise HTTPException(status_code=400, detail="E-mail já cadastrado")
            current_user.email = novo_email

    if payload.senha_nova:
        if len(payload.senha_nova) < 4:
            raise HTTPException(status_code=400, detail="A nova senha deve ter pelo menos 4 caracteres")
        current_user.senha_hash = get_password_hash(payload.senha_nova)

    if not payload.email and not payload.senha_nova:
        raise HTTPException(status_code=400, detail="Informe um novo e-mail ou uma nova senha")

    db.commit()
    db.refresh(current_user)
    return current_user
