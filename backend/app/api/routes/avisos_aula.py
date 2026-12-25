"""Avisos opcionais do docente/coordenação para a cozinha (por data de aula)."""
from datetime import date
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_perfil
from app.db.session import get_db
from app.models import AvisoAula, AvisoAulaItem, Solicitacao, ItemSolicitacao
from app.schemas import AvisoAulaCreate, AvisoAulaOut, AvisoAulaItemOut
from app.services.notificacoes import notificar_perfis

router = APIRouter()

_STATUS_AVISO = ("enviada", "em_analise", "aprovada")


def _aviso_to_out(aviso: AvisoAula) -> AvisoAulaOut:
    itens_out = []
    for linha in aviso.itens:
        it = linha.item_solicitacao
        nome = None
        un = None
        qtd = None
        if it:
            qtd = float(it.quantidade_solicitada)
            if it.produto:
                nome = it.produto.nome
                un = it.produto.unidade_medida
            else:
                nome = it.produto_nome
        itens_out.append(AvisoAulaItemOut(
            item_solicitacao_id=linha.item_solicitacao_id,
            produto_nome=nome,
            quantidade_solicitada=qtd,
            unidade_medida=un,
        ))
    return AvisoAulaOut(
        id=aviso.id,
        solicitacao_id=aviso.solicitacao_id,
        data_aula=aviso.data_aula,
        providencias=aviso.providencias,
        criado_em=aviso.criado_em,
        itens=itens_out,
    )


@router.get("", response_model=List[AvisoAulaOut])
def listar_avisos(
    solicitacao_id: str | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = db.query(AvisoAula).options(
        joinedload(AvisoAula.itens).joinedload(AvisoAulaItem.item_solicitacao).joinedload(ItemSolicitacao.produto),
    )
    if current_user.perfil in ("docente", "coordenacao"):
        q = q.filter(AvisoAula.docente_id == current_user.id)
    elif current_user.perfil not in ("cozinha", "admin", "direcao"):
        raise HTTPException(status_code=403, detail="Sem permissão")
    if solicitacao_id:
        q = q.filter(AvisoAula.solicitacao_id == solicitacao_id)
    avisos = q.order_by(AvisoAula.data_aula.desc(), AvisoAula.criado_em.desc()).all()
    return [_aviso_to_out(a) for a in avisos]


@router.post("", response_model=AvisoAulaOut, status_code=201)
def criar_aviso(
    payload: AvisoAulaCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("docente", "coordenacao")),
):
    sol = db.query(Solicitacao).options(joinedload(Solicitacao.itens)).filter(
        Solicitacao.id == payload.solicitacao_id
    ).first()
    if not sol:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if sol.docente_id != current_user.id:
        raise HTTPException(status_code=403, detail="Sem permissão")
    if sol.status not in _STATUS_AVISO:
        raise HTTPException(status_code=400, detail="Solicitação não está ativa para avisos")

    itens_map = {it.id: it for it in sol.itens}
    for item_id in payload.item_ids:
        it = itens_map.get(item_id)
        if not it:
            raise HTTPException(status_code=400, detail=f"Item {item_id} inválido")
        if not it.produto_id or (it.sugerido and it.sugestao_status == "pendente"):
            raise HTTPException(status_code=400, detail="Item provisório não pode entrar no aviso")

    aviso = AvisoAula(
        solicitacao_id=sol.id,
        docente_id=current_user.id,
        data_aula=payload.data_aula,
        providencias=(payload.providencias or "").strip() or None,
    )
    db.add(aviso)
    db.flush()
    for item_id in payload.item_ids:
        db.add(AvisoAulaItem(aviso_id=aviso.id, item_solicitacao_id=item_id))
    notificar_perfis(
        db,
        ["cozinha", "admin"],
        tipo="aviso_aula",
        titulo="Aviso de aula",
        mensagem=f"{current_user.nome} informou uso de itens em {payload.data_aula.strftime('%d/%m/%Y')}.",
        referencia_tipo="solicitacao",
        referencia_id=sol.id,
    )
    db.commit()
    aviso = db.query(AvisoAula).options(
        joinedload(AvisoAula.itens).joinedload(AvisoAulaItem.item_solicitacao).joinedload(ItemSolicitacao.produto),
    ).filter(AvisoAula.id == aviso.id).first()
    return _aviso_to_out(aviso)


@router.delete("/{aviso_id}", status_code=204)
def excluir_aviso(
    aviso_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(require_perfil("docente", "coordenacao")),
):
    aviso = db.query(AvisoAula).filter(AvisoAula.id == aviso_id).first()
    if not aviso:
        raise HTTPException(status_code=404, detail="Aviso não encontrado")
    if aviso.docente_id != current_user.id:
        raise HTTPException(status_code=403, detail="Sem permissão")
    db.delete(aviso)
    db.commit()
