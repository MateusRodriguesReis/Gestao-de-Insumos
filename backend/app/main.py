"""Ponto de entrada da API FastAPI.

Responsabilidades:
- criar tabelas/migrações no startup (desativável via INIT_DB=0 para testes)
- configurar CORS
- registrar os routers por domínio
"""
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings


def create_app(*, init_db: bool = True) -> FastAPI:
    if init_db:
        from app.db.session import Base, engine
        from app.db.migrate import run_migrations

        Base.metadata.create_all(bind=engine)
        run_migrations()

    from app.api.routes.auth import router as auth_router
    from app.api.routes.dashboard import router as dashboard_router
    from app.api.routes.usuarios import router as usuarios_router
    from app.api.routes.catalogo import router_cat, router_prod
    from app.api.routes.resources import router_sol, router_est, router_aq, router_forn, router_rel
    from app.api.routes.periodos import router as periodos_router
    from app.api.routes.consolidado import router as consolidado_router
    from app.api.routes.fornecedor_portal import router as fornecedor_portal_router
    from app.api.routes.cotacoes import router as cotacoes_router
    from app.api.routes.notificacoes import router as notificacoes_router
    from app.api.routes.opcoes_produto import router_apres, router_unid
    from app.api.routes.manutencao import router as manutencao_router
    from app.api.routes.avisos_aula import router as avisos_aula_router

    app = FastAPI(title="Gestão de Insumos API", version="1.0.0", docs_url="/api/docs")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth_router,      prefix="/api/auth",        tags=["Auth"])
    app.include_router(dashboard_router, prefix="/api/dashboard",   tags=["Dashboard"])
    app.include_router(usuarios_router,  prefix="/api/usuarios",    tags=["Usuários"])
    app.include_router(router_cat,       prefix="/api/categorias",  tags=["Categorias"])
    app.include_router(router_prod,      prefix="/api/produtos",    tags=["Produtos"])
    app.include_router(router_apres,     prefix="/api/apresentacoes", tags=["Apresentações"])
    app.include_router(router_unid,      prefix="/api/unidades",    tags=["Unidades de Medida"])
    app.include_router(router_sol,       prefix="/api/solicitacoes",tags=["Solicitações"])
    app.include_router(router_est,       prefix="/api/estoque",     tags=["Estoque"])
    app.include_router(router_aq,        prefix="/api/aquisicoes",  tags=["Aquisições"])
    app.include_router(router_forn,      prefix="/api/fornecedores",tags=["Fornecedores"])
    app.include_router(router_rel,       prefix="/api/relatorios",      tags=["Relatórios"])
    app.include_router(periodos_router,  prefix="/api/periodos",          tags=["Períodos de Solicitação"])
    app.include_router(consolidado_router, prefix="/api/periodos", tags=["Consolidado"])
    app.include_router(cotacoes_router,  prefix="/api/cotacoes",          tags=["Cotações"])
    app.include_router(notificacoes_router, prefix="/api/notificacoes",    tags=["Notificações"])
    app.include_router(fornecedor_portal_router, prefix="/api/fornecedor", tags=["Portal do Fornecedor"])
    app.include_router(manutencao_router, prefix="/api/manutencao", tags=["Manutenção"])
    app.include_router(avisos_aula_router, prefix="/api/avisos-aula", tags=["Avisos de aula"])

    @app.get("/api/health")
    def health():
        return {"status": "ok", "features": ["consolidado"]}

    return app


app = create_app(init_db=os.getenv("INIT_DB", "1") == "1")
