"""Configurações da aplicação (env/settings).

Centraliza variáveis de ambiente como banco, JWT e CORS.
Nada de credenciais reais hardcoded: use .env / variáveis de ambiente.
"""
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Ex.: postgresql+psycopg://user:pass@db:5432/gestao_insumos
    DATABASE_URL: str = "postgresql+psycopg://gestao:gestao@localhost:5432/gestao_insumos"
    SECRET_KEY: str = "CHANGE-ME-IN-PRODUCTION"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    DEFAULT_PASSWORD: str = "Q!w2e3r4"
    DEMO_ADMIN_EMAIL: str = "admin@admin.com"
    ALLOW_DEMO_MAINTENANCE: bool = False
    CORS_ORIGINS: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://localhost:8080"
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def _driver_postgres(cls, v: str) -> str:
        """Aceita connection strings padrão de PaaS (postgres://) e força psycopg."""
        if v.startswith("postgresql://"):
            return "postgresql+psycopg://" + v[len("postgresql://"):]
        if v.startswith("postgres://"):
            return "postgresql+psycopg://" + v[len("postgres://"):]
        return v

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
