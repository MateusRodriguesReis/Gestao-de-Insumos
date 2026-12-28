#!/bin/sh
set -e

python -c "from app.db.session import Base, engine; import app.models; Base.metadata.create_all(bind=engine)"
python seed.py
if [ "${SEED_DEMO:-0}" = "1" ]; then
  python seed_demo.py
fi

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
