"""Configurações da aplicação (env/settings).

Centraliza variáveis de ambiente como banco, JWT e CORS.
"""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "mysql+pymysql://gestao:gestao123@localhost:3306/gestao_insumos"
    SECRET_KEY: str = "troque-por-uma-chave-secreta"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    DEFAULT_PASSWORD: str = "Q!w2e3r4"
    CORS_ORIGINS: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173"
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    class Config:
        env_file = ".env"


settings = Settings()
