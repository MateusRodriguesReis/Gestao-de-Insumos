"""Rotas de períodos de solicitação (janelas e categorias permitidas).
"""
from datetime import datetime, time
from typing import List, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.api.deps import get_current_user, require_perfil
from app.models import PeriodoSolicitacao, PeriodoCategoria, Categoria
from app.schemas import PeriodoCreate, PeriodoUpdate, PeriodoOut, PeriodoBase, CategoriaOut
import uuid

router = APIRouter()
TZ_BRASIL = ZoneInfo("America/Sao_Paulo")


def _parse_hora(valor: Optional[str]) -> Optional[time]:
    if not valor:
        return None
    try:
        h, m = valor.split(":")
        return time(int(h), int(m))
    except (ValueError, AttributeError):
        return None


def _dentro_janela_horaria(p: PeriodoSolicitacao, agora: datetime) -> bool:
    ini = _parse_hora(p.hora_inicio)
    fim = _parse_hora(p.hora_fim)
    if ini is None or fim is None:
        return True
    atual = agora.time()
    if ini <= fim:
        return ini <= atual <= fim
    return atual >= ini or atual <= fim


def esta_aberto(p: PeriodoSolicitacao, agora: Optional[datetime] = None) -> bool:
    if not p.ativo:
        return False
    agora = agora or datetime.now(TZ_BRASIL)

    if p.tipo == "diaria":
        return _dentro_janela_horaria(p, agora)

    if p.tipo == "semanal":
        if p.dia_semana_inicio is None or p.dia_semana_fim is None:
            return False
        wd = agora.weekday()
        ini, fim = p.dia_semana_inicio, p.dia_semana_fim
        if ini <= fim:
            dentro = ini <= wd <= fim
        else:
            dentro = wd >= ini or wd <= fim
        return dentro and _dentro_janela_horaria(p, agora)

    if p.tipo == "mensal":
        if p.dia_inicio is None or p.dia_fim is None:
            return False
        dia = agora.day
        dentro = p.dia_inicio <= dia <= p.dia_fim
        return dentro and _dentro_janela_horaria(p, agora)

    if p.tipo == "avulso":
        if not p.data_inicio or not p.data_fim:
            return False
        hoje = agora.date()
        return p.data_inicio <= hoje <= p.data_fim

    return False


def _to_out(p: PeriodoSolicitacao, agora: Optional[datetime] = None) -> PeriodoOut:
    cats = [CategoriaOut.model_validate(pc.categoria) for pc in p.categorias if pc.categoria]
    base = PeriodoBase.model_validate(p, from_attributes=True)
    return PeriodoOut(
        **base.model_dump(),
        id=p.id,
        criado_em=p.criado_em,
        aberto=esta_aberto(p, agora),
        categorias=cats,
    )


def _sync_categorias(db: Session, periodo: PeriodoSolicitacao, categoria_ids: List[str]) -> None:
    db.query(PeriodoCategoria).filter(PeriodoCategoria.periodo_id == periodo.id).delete()
    for cid in categoria_ids:
        cat = db.query(Categoria).filter(Categoria.id == cid).first()
        if not cat:
            raise HTTPException(status_code=404, detail=f"Categoria {cid} não encontrada")
        db.add(PeriodoCategoria(periodo_id=periodo.id, categoria_id=cid))


def _validar(payload) -> None:
    tipo = payload.tipo
    if tipo not in ("diaria", "semanal", "mensal", "avulso"):
        raise HTTPException(status_code=422, detail="Tipo inválido")
    if tipo == "semanal":
        if payload.dia_semana_inicio is None or payload.dia_semana_fim is None:
            raise HTTPException(status_code=422, detail="Informe os dias da semana (início e fim)")
        for d in (payload.dia_semana_inicio, payload.dia_semana_fim):
            if not (0 <= d <= 6):
                raise HTTPException(status_code=422, detail="Dia da semana deve estar entre 0 (seg) e 6 (dom)")
    if tipo == "mensal":
        if payload.dia_inicio is None or payload.dia_fim is None:
            raise HTTPException(status_code=422, detail="Informe os dias do mês (início e fim)")
        if not (1 <= payload.dia_inicio <= 31) or not (1 <= payload.dia_fim <= 31):
            raise HTTPException(status_code=422, detail="Dias do mês devem estar entre 1 e 31")
        if payload.dia_inicio > payload.dia_fim:
            raise HTTPException(status_code=422, detail="Dia de início não pode ser maior que o de fim")
    if tipo == "avulso":
        if not payload.data_inicio or not payload.data_fim:
            raise HTTPException(status_code=422, detail="Informe a data de início e fim")
        if payload.data_inicio > payload.data_fim:
            raise HTTPException(status_code=422, detail="Data de início não pode ser maior que a de fim")


def get_categorias_permitidas_ids(periodo: PeriodoSolicitacao) -> Optional[List[str]]:
    """None = todas as categorias; lista vazia tratada como todas."""
    ids = [pc.categoria_id for pc in periodo.categorias]
    if not ids:
        return None
    return ids


@router.get("", response_model=List[PeriodoOut])
def listar(db: Session = Depends(get_db), _=Depends(require_perfil("admin", "direcao", "coordenacao"))):
    periodos = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    ).order_by(PeriodoSolicitacao.criado_em.desc()).all()
    return [_to_out(p) for p in periodos]


@router.get("/abertos", response_model=List[PeriodoOut])
def listar_abertos(db: Session = Depends(get_db), _=Depends(get_current_user)):
    periodos = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    ).filter(PeriodoSolicitacao.ativo == True).all()
    return [_to_out(p) for p in periodos if esta_aberto(p)]


@router.get("/{periodo_id}/categorias-permitidas", response_model=List[CategoriaOut])
def categorias_permitidas(periodo_id: str, db: Session = Depends(get_db), _=Depends(get_current_user)):
    p = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    ).filter(PeriodoSolicitacao.id == periodo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Período não encontrado")
    if not p.categorias:
        return db.query(Categoria).order_by(Categoria.nome).all()
    return [pc.categoria for pc in p.categorias if pc.categoria]


@router.post("", response_model=PeriodoOut, status_code=201)
def criar(payload: PeriodoCreate, db: Session = Depends(get_db), current_user=Depends(require_perfil("admin"))):
    _validar(payload)
    data = payload.model_dump(exclude={"categoria_ids"})
    p = PeriodoSolicitacao(id=str(uuid.uuid4()), criado_por=current_user.id, **data)
    db.add(p)
    db.flush()
    if payload.categoria_ids:
        _sync_categorias(db, p, payload.categoria_ids)
    db.commit()
    db.refresh(p)
    p = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    ).filter(PeriodoSolicitacao.id == p.id).first()
    return _to_out(p)


@router.put("/{periodo_id}", response_model=PeriodoOut)
def atualizar(periodo_id: str, payload: PeriodoUpdate, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    p = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias),
    ).filter(PeriodoSolicitacao.id == periodo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Período não encontrado")
    dados = payload.model_dump(exclude_unset=True, exclude={"categoria_ids"})
    for field, value in dados.items():
        setattr(p, field, value)
    _validar(p)
    if payload.categoria_ids is not None:
        _sync_categorias(db, p, payload.categoria_ids)
    db.commit()
    p = db.query(PeriodoSolicitacao).options(
        joinedload(PeriodoSolicitacao.categorias).joinedload(PeriodoCategoria.categoria),
    ).filter(PeriodoSolicitacao.id == periodo_id).first()
    return _to_out(p)


@router.delete("/{periodo_id}", status_code=204)
def deletar(periodo_id: str, db: Session = Depends(get_db), _=Depends(require_perfil("admin"))):
    p = db.query(PeriodoSolicitacao).filter(PeriodoSolicitacao.id == periodo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Período não encontrado")
    db.delete(p)
    db.commit()
