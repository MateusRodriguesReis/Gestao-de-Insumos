"""CRUD das opções de produto (apresentação e unidade de medida).

Leitura: qualquer usuário autenticado (usada nos selects de produto).
Escrita: admin, direção e coordenação.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.db.session import get_db
from app.api.deps import get_current_user, require_perfil
from app.models import Apresentacao, UnidadeMedida, Produto
from app.schemas import OpcaoProdutoCreate, OpcaoProdutoUpdate, OpcaoProdutoOut
import uuid

router_apres = APIRouter()
router_unid = APIRouter()


def _crud(router: APIRouter, model, rotulo: str, fk_field: str):
    @router.get("", response_model=List[OpcaoProdutoOut])
    def listar(db: Session = Depends(get_db), _=Depends(get_current_user)):
        return db.query(model).order_by(model.nome).all()

    @router.post("", response_model=OpcaoProdutoOut, status_code=201)
    def criar(payload: OpcaoProdutoCreate, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
        nome = payload.nome.strip()
        if not nome:
            raise HTTPException(status_code=400, detail="Informe um nome")
        if db.query(model).filter(model.nome == nome).first():
            raise HTTPException(status_code=400, detail=f"{rotulo} já existe")
        obj = model(id=str(uuid.uuid4()), nome=nome)
        db.add(obj)
        db.commit()
        db.refresh(obj)
        return obj

    @router.put("/{obj_id}", response_model=OpcaoProdutoOut)
    def atualizar(obj_id: str, payload: OpcaoProdutoUpdate, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
        obj = db.query(model).filter(model.id == obj_id).first()
        if not obj:
            raise HTTPException(status_code=404, detail=f"{rotulo} não encontrada")
        if payload.nome is not None:
            nome = payload.nome.strip()
            if not nome:
                raise HTTPException(status_code=400, detail="Informe um nome")
            duplicado = db.query(model).filter(model.nome == nome, model.id != obj_id).first()
            if duplicado:
                raise HTTPException(status_code=400, detail=f"{rotulo} já existe")
            obj.nome = nome
        db.commit()
        db.refresh(obj)
        return obj

    @router.delete("/{obj_id}", status_code=204)
    def deletar(obj_id: str, db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
        obj = db.query(model).filter(model.id == obj_id).first()
        if not obj:
            raise HTTPException(status_code=404, detail=f"{rotulo} não encontrada")
        em_uso = db.query(Produto).filter(getattr(Produto, fk_field) == obj_id).first()
        if em_uso:
            raise HTTPException(status_code=400, detail=f"{rotulo} em uso por produtos do catálogo")
        db.delete(obj)
        db.commit()


_crud(router_apres, Apresentacao, "Apresentação", "apresentacao_id")
_crud(router_unid, UnidadeMedida, "Unidade", "unidade_medida_id")
