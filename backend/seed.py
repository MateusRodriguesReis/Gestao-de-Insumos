"""
Executa: python seed.py
Cria o usuário admin inicial e categorias padrão.
"""
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(__file__))

from app.db.session import SessionLocal, Base, engine
from app.models import Usuario, Categoria
from app.core.security import get_password_hash

Base.metadata.create_all(bind=engine)

db = SessionLocal()

admin_email = os.environ.get("SEED_ADMIN_EMAIL", "admin@admin.com")
admin_password = os.environ.get("SEED_ADMIN_PASSWORD", "admin123")

# Admin
if not db.query(Usuario).filter(Usuario.email == admin_email).first():
    admin = Usuario(
        id=str(uuid.uuid4()),
        nome="Administrador",
        email=admin_email,
        senha_hash=get_password_hash(admin_password),
        perfil="admin",
    )
    db.add(admin)
    print(f"✓ Admin criado — {admin_email}")
else:
    print("→ Admin já existe")

# Categorias (alinhadas com a planilha PEDIDOS_COZINHA)
categorias = [
    ("Pescados e Frutos do Mar",   "Pescados, frutos do mar e derivados"),
    ("Carnes e Frios",             "Carnes bovinas, suínas, aves e embutidos"),
    ("Laticínios e Ovos",          "Queijos, laticínios, ovos e derivados"),
    ("Mercearia e Secos",          "Grãos, farinhas, óleos, condimentos e conservas"),
    ("Confeitaria e Panificação",  "Açúcares, chocolates, farinhas e insumos de confeitaria"),
    ("Temperos e Especiarias",     "Ervas, especiarias, sementes e oleaginosas"),
    ("Bebidas",                    "Bebidas alcoólicas, não alcoólicas e infusões"),
]

for nome, descricao in categorias:
    if not db.query(Categoria).filter(Categoria.nome == nome).first():
        db.add(Categoria(id=str(uuid.uuid4()), nome=nome, descricao=descricao))
        print(f"✓ Categoria: {nome}")

db.commit()
db.close()
print("\nSeed concluído.")
