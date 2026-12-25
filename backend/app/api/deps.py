"""Dependências compartilhadas das rotas (auth/permissões).

- get_db: sessão de banco por request
- get_current_user: valida JWT e carrega usuário
- role_required: guarda de autorização por perfil
"""
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import decode_token
from app.models import Usuario

bearer = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> Usuario:
    token = credentials.credentials
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    user = db.query(Usuario).filter(Usuario.id == user_id, Usuario.ativo == True).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuário não encontrado")
    return user


def require_perfil(*perfis: str):
    def dependency(current_user: Usuario = Depends(get_current_user)) -> Usuario:
        if current_user.perfil not in perfis and current_user.perfil != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acesso restrito. Perfis permitidos: {', '.join(perfis)}"
            )
        return current_user
    return dependency


def require_write(*perfis: str):
    """Exige perfil autorizado e bloqueia coordenação (somente leitura)."""
    def dependency(current_user: Usuario = Depends(get_current_user)) -> Usuario:
        if current_user.perfil == "coordenacao":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Coordenação possui acesso somente leitura",
            )
        if current_user.perfil not in perfis and current_user.perfil != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acesso restrito. Perfis permitidos: {', '.join(perfis)}",
            )
        return current_user
    return dependency
