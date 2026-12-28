"""Script de execução local do backend (uvicorn).

Configuração via env: DATABASE_URL, HOST, PORT, DEV.
"""
import os

import uvicorn

from app.db.migrate import run_migrations


def main():
    n = run_migrations()
    if n:
        print(f"Migração: {n} alteração(ões) aplicada(s)")

    reload = os.environ.get("DEV", "1") != "0"
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("app.main:app", host=host, port=port, reload=reload)


if __name__ == "__main__":
    main()
