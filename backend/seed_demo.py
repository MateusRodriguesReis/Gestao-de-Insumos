"""Dados fictícios para demonstração do sistema (idempotente).

Executa: python seed_demo.py  (ou SEED_DEMO=1 no docker compose)
Todos os registros são fictícios, identificados por ".demo" ou "Demo".
"""
import os
import sys
import uuid
from datetime import date, timedelta
from decimal import Decimal

sys.path.insert(0, os.path.dirname(__file__))

from app.db.session import SessionLocal, Base, engine  # noqa: E402
from app.models import (  # noqa: E402
    Usuario, Categoria, Produto, UnidadeMedida, Apresentacao,
    Fornecedor, PeriodoSolicitacao, PeriodoCategoria,
    Solicitacao, ItemSolicitacao, Estoque, PedidoCompra, ItemPedido,
    SolicitacaoFornecedor, ItemFornecedor,
)
from app.core.security import get_password_hash  # noqa: E402

Base.metadata.create_all(bind=engine)
db = SessionLocal()

SENHA = os.environ.get("SEED_DEMO_PASSWORD", "demo123")
ADMIN_SENHA = os.environ.get("SEED_ADMIN_PASSWORD", "admin123")
ADMIN_EMAIL = os.environ.get("SEED_ADMIN_EMAIL", "admin@admin.com")


def uid() -> str:
    return str(uuid.uuid4())


def get_or_create_nome(model, nome: str, **defaults):
    """Busca por nome (coluna única) e cria com defaults se não existir."""
    obj = db.query(model).filter(model.nome == nome).first()
    if obj:
        return obj, False
    obj = model(id=uid(), nome=nome, **defaults)
    db.add(obj)
    db.flush()
    return obj, True


def user(email: str, nome: str, perfil: str, senha: str = SENHA):
    u = db.query(Usuario).filter(Usuario.email == email).first()
    if u:
        return u
    u = Usuario(id=uid(), nome=nome, email=email, senha_hash=get_password_hash(senha), perfil=perfil, ativo=True)
    db.add(u)
    db.flush()
    return u


# ── Usuários demo ─────────────────────────────────────────────────────────────
admin = user(ADMIN_EMAIL, "Administrador Demo", "admin", ADMIN_SENHA)
direcao = user("direcao@escola.demo", "Direção Demo", "direcao")
coordenacao = user("coordenacao@escola.demo", "Coordenação Demo", "coordenacao")
docente1 = user("ana@escola.demo", "Ana Souza (Docente Demo)", "docente")
docente2 = user("bruno@escola.demo", "Bruno Lima (Docente Demo)", "docente")
cozinha = user("cozinha@escola.demo", "Cozinha Demo", "cozinha")

forn_user1 = user("cota1@fornecedor.demo", "Distribuidora Demo Ltda", "fornecedor")
forn_user2 = user("cota2@fornecedor.demo", "Mercado Escolar Demo", "fornecedor")

forn1 = db.query(Fornecedor).filter(Fornecedor.usuario_id == forn_user1.id).first()
if not forn1:
    forn1 = Fornecedor(id=uid(), usuario_id=forn_user1.id, razao_social="Distribuidora Demo Ltda",
                       cnpj="11.111.111/0001-11", contato="(11) 90000-0001")
    db.add(forn1)

forn2 = db.query(Fornecedor).filter(Fornecedor.usuario_id == forn_user2.id).first()
if not forn2:
    forn2 = Fornecedor(id=uid(), usuario_id=forn_user2.id, razao_social="Mercado Escolar Demo",
                       cnpj="22.222.222/0001-22", contato="(11) 90000-0002")
    db.add(forn2)
db.flush()

# ── Catálogo demo ─────────────────────────────────────────────────────────────
cat_merc, _ = get_or_create_nome(Categoria, "Mercearia e Secos")
cat_latic, _ = get_or_create_nome(Categoria, "Laticínios e Ovos")
cat_carnes, _ = get_or_create_nome(Categoria, "Carnes e Frios")

un_kg, _ = get_or_create_nome(UnidadeMedida, "kg")
un_l, _ = get_or_create_nome(UnidadeMedida, "L")
un_un, _ = get_or_create_nome(UnidadeMedida, "un")
ap_pct, _ = get_or_create_nome(Apresentacao, "Pacote")
ap_cx, _ = get_or_create_nome(Apresentacao, "Caixa")

produtos_spec = [
    ("Arroz Branco Tipo 1 (Demo)", cat_merc.id, un_kg.id, ap_pct.id),
    ("Feijão Carioca (Demo)", cat_merc.id, un_kg.id, ap_pct.id),
    ("Óleo de Soja (Demo)", cat_merc.id, un_l.id, ap_cx.id),
    ("Leite Integral UHT (Demo)", cat_latic.id, un_l.id, ap_cx.id),
    ("Ovos Branchos (Demo)", cat_latic.id, un_un.id, ap_cx.id),
    ("Frango Congelado (Demo)", cat_carnes.id, un_kg.id, ap_pct.id),
]
produtos = {}
for nome, cat_id, un_id, ap_id in produtos_spec:
    p = db.query(Produto).filter(Produto.nome == nome).first()
    if not p:
        p = Produto(id=uid(), nome=nome, categoria_id=cat_id, unidade_medida_id=un_id,
                    apresentacao_id=ap_id, ativo=True)
        db.add(p)
        db.flush()
    produtos[nome] = p

# ── Período aberto demo ───────────────────────────────────────────────────────
hoje = date.today()
periodo = db.query(PeriodoSolicitacao).filter(PeriodoSolicitacao.nome == "Período Mensal Demo").first()
if not periodo:
    periodo = PeriodoSolicitacao(
        id=uid(), nome="Período Mensal Demo",
        descricao="Janela demonstrativa de solicitações da cozinha escolar",
        tipo="avulso", ativo=True,
        data_inicio=hoje - timedelta(days=5), data_fim=hoje + timedelta(days=20),
        criado_por=admin.id,
    )
    db.add(periodo)
    db.flush()
    for cat in (cat_merc, cat_latic, cat_carnes):
        db.add(PeriodoCategoria(periodo_id=periodo.id, categoria_id=cat.id))
db.flush()

# ── Estoque demo ──────────────────────────────────────────────────────────────
if db.query(Estoque).count() == 0:
    lotes = [
        ("Arroz Branco Tipo 1 (Demo)", Decimal("20.000"), hoje + timedelta(days=180), "LOTE-DEMO-001", "normal"),
        ("Feijão Carioca (Demo)", Decimal("8.000"), hoje + timedelta(days=5), "LOTE-DEMO-002", "proximo_vencimento"),
        ("Leite Integral UHT (Demo)", Decimal("12.000"), hoje + timedelta(days=45), "LOTE-DEMO-003", "normal"),
    ]
    for nome, qtd, validade, lote, status in lotes:
        db.add(Estoque(
            id=uid(), produto_id=produtos[nome].id, recebido_por=cozinha.id,
            quantidade_recebida=qtd, quantidade_atual=qtd,
            data_entrada=hoje - timedelta(days=10), data_validade=validade,
            lote=lote, status=status, origem_entrada="aquisicao_direta",
            observacao="Dado fictício de demonstração",
        ))
    db.flush()

# ── Solicitações demo ─────────────────────────────────────────────────────────
def criar_sol(docente, status, itens_spec):
    sol = Solicitacao(
        id=uid(), docente_id=docente.id, periodo_id=periodo.id,
        mes=hoje.month, ano=hoje.year, status=status,
    )
    db.add(sol)
    db.flush()
    for nome, qtd, obs in itens_spec:
        p = produtos[nome]
        db.add(ItemSolicitacao(
            id=uid(), solicitacao_id=sol.id, produto_id=p.id,
            quantidade_solicitada=Decimal(str(qtd)),
            quantidade_estoque=Decimal("0"), quantidade_comprar=Decimal(str(qtd)),
            observacao=obs,
        ))
    db.flush()
    return sol


if db.query(Solicitacao).count() == 0:
    criar_sol(docente1, "aprovada", [
        ("Arroz Branco Tipo 1 (Demo)", 10, "Turma A"),
        ("Leite Integral UHT (Demo)", 24, "Lanche da manhã"),
    ])
    criar_sol(docente2, "aprovada", [
        ("Arroz Branco Tipo 1 (Demo)", 15, "Turma B"),
        ("Feijão Carioca (Demo)", 12, "Almoço"),
    ])
    criar_sol(docente1, "enviada", [
        ("Ovos Branchos (Demo)", 30, "Merenda"),
    ])
    criar_sol(docente2, "rascunho", [
        ("Óleo de Soja (Demo)", 8, "Aguardando revisão"),
    ])

# ── Pedido consolidado + envios demo ──────────────────────────────────────────
pedido = db.query(PedidoCompra).filter(PedidoCompra.periodo_id == periodo.id).first()
if not pedido:
    pedido = PedidoCompra(
        id=uid(), criado_por=direcao.id, periodo_id=periodo.id,
        mes=hoje.month, ano=hoje.year, status="em_cotacao",
    )
    db.add(pedido)
    db.flush()
    # itens com necessidade de compra (considerando estoque demo)
    necessidades = [
        ("Arroz Branco Tipo 1 (Demo)", Decimal("5.000")),   # 25 solicitado - 20 estoque
        ("Feijão Carioca (Demo)", Decimal("4.000")),       # 12 solicitado - 8 estoque
        ("Leite Integral UHT (Demo)", Decimal("24.000")),  # 24 solicitado - 0 (lote vence em 45d mas sem estoque? ajuste abaixo)
    ]
    # Leite tem 12L em estoque -> necessidade 12L
    necessidades[2] = ("Leite Integral UHT (Demo)", Decimal("12.000"))
    itens_pedido = []
    for nome, qtd in necessidades:
        ip = ItemPedido(
            id=uid(), pedido_id=pedido.id, produto_id=produtos[nome].id,
            quantidade_necessaria=qtd, quantidade_estoque=Decimal("0"), quantidade_total=qtd,
        )
        db.add(ip)
        db.flush()
        itens_pedido.append(ip)

    for forn in (forn1, forn2):
        envio = SolicitacaoFornecedor(
            id=uid(), pedido_compra_id=pedido.id, fornecedor_id=forn.id, status="enviada",
        )
        db.add(envio)
        db.flush()
        for ip in itens_pedido:
            db.add(ItemFornecedor(id=uid(), solicitacao_fornecedor_id=envio.id, item_pedido_id=ip.id))
    db.flush()

db.commit()
db.close()
print("✓ Dados fictícios de demonstração prontos.")
print("  Login: admin@admin.com / " + ADMIN_SENHA)
print("  Demais perfis: direcao@escola.demo, ana@escola.demo, cozinha@escola.demo, cota1@fornecedor.demo / " + SENHA)
