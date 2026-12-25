"""Script de execução local do backend (uvicorn em modo reload).
"""
import os
import uvicorn

os.environ.setdefault("DATABASE_URL", "mysql+pymysql://gestao:gestao123@localhost:3306/gestao_insumos")

from app.db.migrate import run_migrations


def main():
    n = run_migrations()
    if n:
        print(f"Migração: {n} alteração(ões) aplicada(s)")

    reload = os.environ.get("DEV", "1") != "0"
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=reload)


if __name__ == "__main__":
    main()
