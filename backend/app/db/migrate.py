"""Migrações incrementais do schema.

Para instalações novas (Postgres no Docker), o schema é criado por
`Base.metadata.create_all`. As migrações manuais abaixo são legadas e
específicas de MySQL (ALTER/MODIFY/ENUM) para bancos existentes; em outros
dialetos elas são ignoradas com segurança.
"""
from sqlalchemy import inspect, text

from app.db.session import engine, Base, SessionLocal
import app.models  # noqa: F401 — registra todos os modelos


def _vincular_produtos_opcoes(eng) -> None:
    """Preenche apresentacao_id e unidade_medida_id a partir das colunas legadas."""
    from app.services.produto_opcoes import get_or_create_apresentacao, get_or_create_unidade

    inspector = inspect(eng)
    if not inspector.has_table("produto"):
        return
    cols = [c["name"] for c in inspector.get_columns("produto")]
    if "apresentacao_id" not in cols or "unidade_medida_id" not in cols:
        return

    legacy = "apresentacao" in cols and "unidade_medida" in cols
    db = SessionLocal()
    try:
        if legacy:
            with eng.connect() as conn:
                rows = conn.execute(text(
                    "SELECT id, apresentacao, unidade_medida FROM produto"
                )).fetchall()
            for row in rows:
                apres_id = get_or_create_apresentacao(db, row.apresentacao)
                unid_id = get_or_create_unidade(db, row.unidade_medida)
                db.execute(
                    text(
                        "UPDATE produto SET apresentacao_id = :ap, unidade_medida_id = :un "
                        "WHERE id = :id"
                    ),
                    {"ap": apres_id, "un": unid_id, "id": row.id},
                )
            db.commit()

        pendentes = db.execute(text(
            "SELECT id FROM produto WHERE unidade_medida_id IS NULL"
        )).fetchall()
        for row in pendentes:
            unid_id = get_or_create_unidade(db, "un")
            db.execute(
                text("UPDATE produto SET unidade_medida_id = :un WHERE id = :id"),
                {"un": unid_id, "id": row.id},
            )
        db.commit()
    finally:
        db.close()


def run_migrations() -> int:
    # Garante schema em banco novo (Postgres/dev/docker).
    Base.metadata.create_all(bind=engine)

    if engine.dialect.name != "mysql":
        # Migrações incrementais abaixo usam DDL específico de MySQL.
        return 0

    with engine.connect() as conn:
        inspector = inspect(engine)
        alter: list[str] = []

        if inspector.has_table("item_solicitacao"):
            cols_item = [c["name"] for c in inspector.get_columns("item_solicitacao")]
            if "variacao" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN variacao VARCHAR(100) NULL")
            if "produto_nome" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN produto_nome VARCHAR(120) NULL")
            if "sugerido" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN sugerido BOOLEAN NOT NULL DEFAULT FALSE")
            if "sugestao_status" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN sugestao_status VARCHAR(20) NULL")
            if "quantidade_movimentacao" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN quantidade_movimentacao DECIMAL(10,3) NOT NULL DEFAULT 0")
            if "quantidade_separada" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN quantidade_separada DECIMAL(10,3) NOT NULL DEFAULT 0")
            if "movimentacao_status" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN movimentacao_status VARCHAR(20) NULL")
            if "movimentacao_solicitada_em" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN movimentacao_solicitada_em DATETIME NULL")
            if "movimentacao_separada_em" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN movimentacao_separada_em DATETIME NULL")
            if "quantidade_baixada" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN quantidade_baixada DECIMAL(10,3) NOT NULL DEFAULT 0")
            if "unidade_medida_id" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN unidade_medida_id VARCHAR(36) NULL")
            if "apresentacao_id" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN apresentacao_id VARCHAR(36) NULL")
            if "categoria_id" not in cols_item:
                alter.append("ALTER TABLE item_solicitacao ADD COLUMN categoria_id VARCHAR(36) NULL")
            col_prod = next((c for c in inspector.get_columns("item_solicitacao") if c["name"] == "produto_id"), None)
            if col_prod and not col_prod.get("nullable", True):
                alter.append("ALTER TABLE item_solicitacao MODIFY COLUMN produto_id VARCHAR(36) NULL")

        if inspector.has_table("aquisicao_direta"):
            cols_aq = [c["name"] for c in inspector.get_columns("aquisicao_direta")]
            if "data_validade" not in cols_aq:
                alter.append("ALTER TABLE aquisicao_direta ADD COLUMN data_validade DATE NULL")

        if inspector.has_table("solicitacao"):
            cols_sol = [c["name"] for c in inspector.get_columns("solicitacao")]
            if "periodo_id" not in cols_sol:
                alter.append("ALTER TABLE solicitacao ADD COLUMN periodo_id VARCHAR(36) NULL")
                alter.append(
                    "ALTER TABLE solicitacao ADD CONSTRAINT fk_solicitacao_periodo "
                    "FOREIGN KEY (periodo_id) REFERENCES periodo_solicitacao(id) ON DELETE SET NULL"
                )

        if inspector.has_table("periodo_solicitacao"):
            cols_periodo = [c["name"] for c in inspector.get_columns("periodo_solicitacao")]
            if "descricao" not in cols_periodo:
                alter.append("ALTER TABLE periodo_solicitacao ADD COLUMN descricao VARCHAR(500) NULL")

        if not inspector.has_table("periodo_categoria"):
            alter.append("""CREATE TABLE periodo_categoria (
                periodo_id VARCHAR(36) NOT NULL,
                categoria_id VARCHAR(36) NOT NULL,
                PRIMARY KEY (periodo_id, categoria_id),
                FOREIGN KEY (periodo_id) REFERENCES periodo_solicitacao(id) ON DELETE CASCADE,
                FOREIGN KEY (categoria_id) REFERENCES categoria(id) ON DELETE CASCADE
            )""")

        if inspector.has_table("solicitacao_fornecedor"):
            cols_sf = [c["name"] for c in inspector.get_columns("solicitacao_fornecedor")]
            for col, ddl in [
                ("observacao_rejeicao", "ALTER TABLE solicitacao_fornecedor ADD COLUMN observacao_rejeicao VARCHAR(500) NULL"),
                ("aprovado_por", "ALTER TABLE solicitacao_fornecedor ADD COLUMN aprovado_por VARCHAR(36) NULL"),
                ("aprovado_em", "ALTER TABLE solicitacao_fornecedor ADD COLUMN aprovado_em DATETIME NULL"),
                ("reenviado_em", "ALTER TABLE solicitacao_fornecedor ADD COLUMN reenviado_em DATETIME NULL"),
                ("entregue_em", "ALTER TABLE solicitacao_fornecedor ADD COLUMN entregue_em DATETIME NULL"),
                ("preparacao_encerrada_em", "ALTER TABLE solicitacao_fornecedor ADD COLUMN preparacao_encerrada_em DATETIME NULL"),
                ("data_prevista_entrega", "ALTER TABLE solicitacao_fornecedor ADD COLUMN data_prevista_entrega DATE NULL"),
            ]:
                if col not in cols_sf:
                    alter.append(ddl)

        if inspector.has_table("item_fornecedor"):
            cols_if = [c["name"] for c in inspector.get_columns("item_fornecedor")]
            for col, ddl in [
                ("quantidade_entregavel", "ALTER TABLE item_fornecedor ADD COLUMN quantidade_entregavel DECIMAL(10,3) NULL"),
                ("preco_total", "ALTER TABLE item_fornecedor ADD COLUMN preco_total DECIMAL(14,2) NULL"),
            ]:
                if col not in cols_if:
                    alter.append(ddl)

        if inspector.has_table("estoque"):
            cols_est = [c["name"] for c in inspector.get_columns("estoque")]
            if "item_fornecedor_id" not in cols_est:
                alter.append("ALTER TABLE estoque ADD COLUMN item_fornecedor_id VARCHAR(36) NULL")
            if "origem_entrada" not in cols_est:
                alter.append(
                    "ALTER TABLE estoque ADD COLUMN origem_entrada VARCHAR(30) NOT NULL DEFAULT 'aquisicao_direta'"
                )
            if "aquisicao_direta_id" not in cols_est:
                alter.append("ALTER TABLE estoque ADD COLUMN aquisicao_direta_id VARCHAR(36) NULL")
                alter.append(
                    "ALTER TABLE estoque ADD CONSTRAINT fk_estoque_aquisicao_direta "
                    "FOREIGN KEY (aquisicao_direta_id) REFERENCES aquisicao_direta(id) ON DELETE SET NULL"
                )
            status_col = next((c for c in inspector.get_columns("estoque") if c["name"] == "status"), None)
            if status_col:
                col_type = str(status_col.get("type", "")).lower()
                if "checado" not in col_type or "chegada" not in col_type:
                    alter.append(
                        "ALTER TABLE estoque MODIFY COLUMN status "
                        "ENUM('normal','proximo_vencimento','vencido','baixado','perdido','chegada','checado') "
                        "NOT NULL DEFAULT 'normal'"
                    )

        if inspector.has_table("movimentacao_estoque"):
            cols_mov = [c["name"] for c in inspector.get_columns("movimentacao_estoque")]
            if "docente_id" not in cols_mov:
                alter.append("ALTER TABLE movimentacao_estoque ADD COLUMN docente_id VARCHAR(36) NULL")
            if "item_solicitacao_id" not in cols_mov:
                alter.append("ALTER TABLE movimentacao_estoque ADD COLUMN item_solicitacao_id VARCHAR(36) NULL")

        if inspector.has_table("pedido_compra"):
            cols_pc = [c["name"] for c in inspector.get_columns("pedido_compra")]
            if "periodo_id" not in cols_pc:
                alter.append("ALTER TABLE pedido_compra ADD COLUMN periodo_id VARCHAR(36) NULL")
                alter.append(
                    "ALTER TABLE pedido_compra ADD CONSTRAINT fk_pedido_compra_periodo "
                    "FOREIGN KEY (periodo_id) REFERENCES periodo_solicitacao(id) ON DELETE SET NULL"
                )

        if inspector.has_table("solicitacao_fornecedor"):
            cols_sf2 = [c["name"] for c in inspector.get_columns("solicitacao_fornecedor")]
            if "pedido_compra_id" not in cols_sf2:
                alter.append("ALTER TABLE solicitacao_fornecedor ADD COLUMN pedido_compra_id VARCHAR(36) NULL")
                alter.append(
                    "ALTER TABLE solicitacao_fornecedor ADD CONSTRAINT fk_sf_pedido_compra "
                    "FOREIGN KEY (pedido_compra_id) REFERENCES pedido_compra(id) ON DELETE CASCADE"
                )
            col_sol = next((c for c in inspector.get_columns("solicitacao_fornecedor") if c["name"] == "solicitacao_id"), None)
            if col_sol and not col_sol.get("nullable", True):
                alter.append("ALTER TABLE solicitacao_fornecedor MODIFY COLUMN solicitacao_id VARCHAR(36) NULL")

        if inspector.has_table("item_fornecedor"):
            cols_if2 = [c["name"] for c in inspector.get_columns("item_fornecedor")]
            if "item_pedido_id" not in cols_if2:
                alter.append("ALTER TABLE item_fornecedor ADD COLUMN item_pedido_id VARCHAR(36) NULL")
                alter.append(
                    "ALTER TABLE item_fornecedor ADD CONSTRAINT fk_item_fornecedor_pedido "
                    "FOREIGN KEY (item_pedido_id) REFERENCES item_pedido(id) ON DELETE CASCADE"
                )
            col_is = next((c for c in inspector.get_columns("item_fornecedor") if c["name"] == "item_solicitacao_id"), None)
            if col_is and not col_is.get("nullable", True):
                alter.append("ALTER TABLE item_fornecedor MODIFY COLUMN item_solicitacao_id VARCHAR(36) NULL")

        if inspector.has_table("sugestao_produto"):
            alter.append("DROP TABLE sugestao_produto")

        if inspector.has_table("produto"):
            cols_prod = [c["name"] for c in inspector.get_columns("produto")]
            if "apresentacao_id" not in cols_prod:
                alter.append("ALTER TABLE produto ADD COLUMN apresentacao_id VARCHAR(36) NULL")
            if "unidade_medida_id" not in cols_prod:
                alter.append("ALTER TABLE produto ADD COLUMN unidade_medida_id VARCHAR(36) NULL")

        for stmt in alter:
            conn.execute(text(stmt))
        if alter:
            conn.commit()

        inspector = inspect(engine)
        _vincular_produtos_opcoes(engine)

        inspector = inspect(engine)
        drop_legacy: list[str] = []
        if inspector.has_table("produto"):
            cols_prod = [c["name"] for c in inspector.get_columns("produto")]
            if "apresentacao_id" in cols_prod and "apresentacao" in cols_prod:
                drop_legacy.append("ALTER TABLE produto DROP COLUMN apresentacao")
            if "unidade_medida_id" in cols_prod and "unidade_medida" in cols_prod:
                drop_legacy.append("ALTER TABLE produto DROP COLUMN unidade_medida")
            if "unidade_medida_id" in cols_prod:
                drop_legacy.append(
                    "ALTER TABLE produto ADD CONSTRAINT fk_produto_unidade_medida "
                    "FOREIGN KEY (unidade_medida_id) REFERENCES unidade_medida(id)"
                )
            if "apresentacao_id" in cols_prod:
                drop_legacy.append(
                    "ALTER TABLE produto ADD CONSTRAINT fk_produto_apresentacao "
                    "FOREIGN KEY (apresentacao_id) REFERENCES apresentacao(id) ON DELETE SET NULL"
                )
        for stmt in drop_legacy:
            try:
                conn.execute(text(stmt))
            except Exception:
                pass  # coluna ou FK já aplicada
        if drop_legacy:
            conn.commit()

        inspector = inspect(engine)
        if inspector.has_table("produto"):
            idx_names = {idx["name"] for idx in inspector.get_indexes("produto")}
            if "uq_produto_nome_apres_unid" not in idx_names:
                try:
                    conn.execute(text(
                        "ALTER TABLE produto ADD CONSTRAINT uq_produto_nome_apres_unid "
                        "UNIQUE (nome, apresentacao_id, unidade_medida_id)"
                    ))
                    conn.commit()
                except Exception:
                    pass

        inspector = inspect(engine)
        if inspector.has_table("estoque"):
            cols_est = [c["name"] for c in inspector.get_columns("estoque")]
            if "origem_entrada" in cols_est:
                conn.execute(text(
                    "UPDATE estoque SET origem_entrada = 'fornecedor' "
                    "WHERE item_fornecedor_id IS NOT NULL OR fornecedor_id IS NOT NULL"
                ))
                conn.commit()

        # Seed inicial das opções de produto: valores padrão + valores já
        # usados no catálogo (dedup case-insensitive). Roda só com tabela vazia.
        seeds = [
            ("apresentacao", "apresentacao",
             ["Inteiro", "Fatiado", "Ralado", "Moído", "Filé", "Em cubos", "Peça", "Em pó", "Líquido"]),
            ("unidade_medida", "unidade_medida",
             ["kg", "g", "L", "mL", "un", "cx", "pct", "dz"]),
        ]
        for tabela, coluna_produto, padroes in seeds:
            if not inspector.has_table(tabela):
                continue
            if conn.execute(text(f"SELECT COUNT(*) FROM {tabela}")).scalar():
                continue
            existentes = []
            if inspector.has_table("produto"):
                cols_prod = [c["name"] for c in inspector.get_columns("produto")]
                if coluna_produto in cols_prod:
                    rows = conn.execute(text(
                        f"SELECT DISTINCT {coluna_produto} FROM produto "
                        f"WHERE {coluna_produto} IS NOT NULL AND TRIM({coluna_produto}) <> ''"
                    ))
                    existentes = [r[0].strip() for r in rows]
            unicos: dict[str, str] = {}
            for nome in padroes + existentes:
                unicos.setdefault(nome.lower(), nome)
            for nome in sorted(unicos.values(), key=str.lower):
                conn.execute(
                    text(f"INSERT INTO {tabela} (id, nome) VALUES (:id, :nome)"),
                    {"id": str(uuid.uuid4()), "nome": nome},
                )
            conn.commit()

        return len(alter) + len(drop_legacy)
