"""Rotas de catálogo: categorias e produtos.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional
from app.db.session import get_db
from app.api.deps import get_current_user, require_perfil
from app.models import Categoria, Produto
from app.schemas import (
    CategoriaCreate, CategoriaUpdate, CategoriaOut,
    ProdutoCreate, ProdutoUpdate, ProdutoOut,
)
from app.services.produto_opcoes import validar_apresentacao_id, validar_unidade_id, garantir_produto_unico
import uuid

router_cat = APIRouter()
router_prod = APIRouter()

_PRODUTO_LOAD_OPTS = (
    joinedload(Produto.categoria),
    joinedload(Produto.apresentacao_opcao),
    joinedload(Produto.unidade_opcao),
)


def _produto_to_out(prod: Produto) -> ProdutoOut:
    return ProdutoOut(
        id=prod.id,
        nome=prod.nome,
        categoria_id=prod.categoria_id,
        apresentacao_id=prod.apresentacao_id,
        unidade_medida_id=prod.unidade_medida_id,
        apresentacao=prod.apresentacao,
        unidade_medida=prod.unidade_medida or "",
        ativo=prod.ativo,
        categoria=prod.categoria,
    )


def _carregar_produto(db: Session, prod_id: str) -> Optional[Produto]:
    return db.query(Produto).options(*_PRODUTO_LOAD_OPTS).filter(Produto.id == prod_id).first()


# ── Categorias ────────────────────────────────────────────────────────────────

@router_cat.get("", response_model=List[CategoriaOut])
def listar_categorias(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.query(Categoria).order_by(Categoria.nome).all()


@router_cat.post("", response_model=CategoriaOut, status_code=201)
def criar_categoria(payload: CategoriaCreate, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
    if db.query(Categoria).filter(Categoria.nome == payload.nome).first():
        raise HTTPException(status_code=400, detail="Categoria já existe")
    cat = Categoria(id=str(uuid.uuid4()), **payload.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router_cat.put("/{cat_id}", response_model=CategoriaOut)
def atualizar_categoria(cat_id: str, payload: CategoriaUpdate, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
    cat = db.query(Categoria).filter(Categoria.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Categoria não encontrada")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(cat, field, value)
    db.commit()
    db.refresh(cat)
    return cat


@router_cat.delete("/{cat_id}", status_code=204)
def deletar_categoria(cat_id: str, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "coordenacao"))):
    cat = db.query(Categoria).filter(Categoria.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Categoria não encontrada")
    db.delete(cat)
    db.commit()


# ── Produtos ──────────────────────────────────────────────────────────────────

@router_prod.get("", response_model=List[ProdutoOut])
def listar_produtos(
    busca: Optional[str] = Query(None),
    categoria_id: Optional[str] = Query(None),
    apenas_ativos: bool = Query(True),
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    q = db.query(Produto).options(*_PRODUTO_LOAD_OPTS)
    if apenas_ativos:
        q = q.filter(Produto.ativo == True)
    if busca:
        q = q.filter(Produto.nome.ilike(f"%{busca}%"))
    if categoria_id:
        q = q.filter(Produto.categoria_id == categoria_id)
    return [_produto_to_out(p) for p in q.order_by(Produto.nome).all()]


@router_prod.post("", response_model=ProdutoOut, status_code=201)
def criar_produto(payload: ProdutoCreate, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
    try:
        apresentacao_id = validar_apresentacao_id(db, payload.apresentacao_id)
        unidade_medida_id = validar_unidade_id(db, payload.unidade_medida_id)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    try:
        garantir_produto_unico(db, payload.nome, unidade_medida_id, apresentacao_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    prod = Produto(
        id=str(uuid.uuid4()),
        nome=payload.nome,
        categoria_id=payload.categoria_id,
        apresentacao_id=apresentacao_id,
        unidade_medida_id=unidade_medida_id,
        ativo=payload.ativo,
    )
    db.add(prod)
    db.commit()
    row = _carregar_produto(db, prod.id)
    if not row:
        raise HTTPException(status_code=500, detail="Erro ao criar produto")
    return _produto_to_out(row)


@router_prod.put("/{prod_id}", response_model=ProdutoOut)
def atualizar_produto(prod_id: str, payload: ProdutoUpdate, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
    prod = db.query(Produto).filter(Produto.id == prod_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Produto não encontrado")
    # exclude_unset preserva apresentacao_id=null para permitir "Nenhuma"
    dados = payload.model_dump(exclude_unset=True)
    if "apresentacao_id" in dados:
        try:
            dados["apresentacao_id"] = validar_apresentacao_id(db, dados["apresentacao_id"])
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
    if "unidade_medida_id" in dados:
        try:
            dados["unidade_medida_id"] = validar_unidade_id(db, dados["unidade_medida_id"])
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
    nome_final = dados.get("nome", prod.nome)
    unid_final = dados.get("unidade_medida_id", prod.unidade_medida_id)
    apres_final = dados.get("apresentacao_id", prod.apresentacao_id) if "apresentacao_id" in dados else prod.apresentacao_id
    try:
        garantir_produto_unico(db, nome_final, unid_final, apres_final, excluir_id=prod_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    for field, value in dados.items():
        setattr(prod, field, value)
    db.commit()
    row = _carregar_produto(db, prod_id)
    if not row:
        raise HTTPException(status_code=404, detail="Produto não encontrado")
    return _produto_to_out(row)


@router_prod.delete("/{prod_id}", status_code=204)
def deletar_produto(prod_id: str, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "coordenacao"))):
    prod = db.query(Produto).filter(Produto.id == prod_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Produto não encontrado")
    prod.ativo = False
    db.commit()
