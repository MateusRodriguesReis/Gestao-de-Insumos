import os
import uuid
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Config de teste ANTES de importar a app (evita create_all no banco real)
os.environ.setdefault("SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("INIT_DB", "0")

from app.db.session import Base, get_db  # noqa: E402
import app.models  # noqa: F401,E402
from app.models import (  # noqa: E402
    Usuario,
    Categoria,
    Produto,
    UnidadeMedida,
    Apresentacao,
    PeriodoSolicitacao,
    PeriodoCategoria,
    Fornecedor,
)
from app.core.security import get_password_hash  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db_session):
    app = create_app(init_db=False)

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _mk_user(db, *, nome, email, perfil, senha="senha123"):
    u = Usuario(
        id=str(uuid.uuid4()),
        nome=nome,
        email=email,
        senha_hash=get_password_hash(senha),
        perfil=perfil,
        ativo=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


@pytest.fixture()
def admin_user(db_session):
    return _mk_user(db_session, nome="Admin", email="admin@test.com", perfil="admin")


@pytest.fixture()
def docente_user(db_session):
    return _mk_user(db_session, nome="Docente", email="docente@test.com", perfil="docente")


@pytest.fixture()
def direcao_user(db_session):
    return _mk_user(db_session, nome="Direção", email="direcao@test.com", perfil="direcao")


@pytest.fixture()
def coordenacao_user(db_session):
    return _mk_user(db_session, nome="Coordenação", email="coordenacao@test.com", perfil="coordenacao")


@pytest.fixture()
def fornecedor_user(db_session):
    u = _mk_user(db_session, nome="Fornecedor User", email="forn@test.com", perfil="fornecedor")
    f = Fornecedor(
        id=str(uuid.uuid4()),
        usuario_id=u.id,
        razao_social="Fornecedor Demo LTDA",
        cnpj="00.000.000/0001-00",
        contato="11999990000",
    )
    db_session.add(f)
    db_session.commit()
    db_session.refresh(f)
    return u, f


def login_token(client: TestClient, email: str, senha: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "senha": senha})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def auth_headers(client: TestClient, email: str, senha: str) -> dict:
    return {"Authorization": f"Bearer {login_token(client, email, senha)}"}


@pytest.fixture()
def base_catalog(db_session):
    cat = Categoria(id=str(uuid.uuid4()), nome="Mercearia e Secos", descricao="Básicos")
    un = UnidadeMedida(id=str(uuid.uuid4()), nome="kg")
    ap = Apresentacao(id=str(uuid.uuid4()), nome="Pacote")
    db_session.add_all([cat, un, ap])
    db_session.commit()
    prod = Produto(
        id=str(uuid.uuid4()),
        nome="Arroz",
        categoria_id=cat.id,
        unidade_medida_id=un.id,
        apresentacao_id=ap.id,
        ativo=True,
    )
    db_session.add(prod)
    db_session.commit()
    return {"categoria": cat, "unidade": un, "apresentacao": ap, "produto": prod}


@pytest.fixture()
def periodo_aberto(db_session, admin_user, base_catalog):
    hoje = date.today()
    p = PeriodoSolicitacao(
        id=str(uuid.uuid4()),
        nome="Período Teste",
        descricao="Período para testes",
        tipo="avulso",
        ativo=True,
        data_inicio=hoje - timedelta(days=1),
        data_fim=hoje + timedelta(days=10),
        criado_por=admin_user.id,
    )
    db_session.add(p)
    db_session.flush()
    db_session.add(PeriodoCategoria(periodo_id=p.id, categoria_id=base_catalog["categoria"].id))
    db_session.commit()
    db_session.refresh(p)
    return p
