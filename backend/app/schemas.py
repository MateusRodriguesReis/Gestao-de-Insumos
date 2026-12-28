"""Schemas Pydantic (contratos de entrada/saída da API).

Organizados por domínio (usuário, produto, solicitação, estoque, etc.).
Usados para validação de payloads e serialização de respostas.
"""
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime, date
from decimal import Decimal

from app.core.decimal_input import parse_decimal_input


# ── Auth ──────────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    email: str
    senha: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: "UsuarioOut"


class MinhaContaUpdate(BaseModel):
    email: Optional[str] = None
    senha_atual: str
    senha_nova: Optional[str] = None


# ── Usuario ───────────────────────────────────────────────────────────────────

class UsuarioBase(BaseModel):
    nome: str
    email: str
    perfil: str


class UsuarioCreate(UsuarioBase):
    senha: str


class UsuarioUpdate(BaseModel):
    nome: Optional[str] = None
    email: Optional[str] = None
    perfil: Optional[str] = None
    ativo: Optional[bool] = None
    senha: Optional[str] = None


class UsuarioOut(UsuarioBase):
    id: str
    ativo: bool
    criado_em: datetime

    class Config:
        from_attributes = True


class UsuarioResetSenhaOut(BaseModel):
    usuario: UsuarioOut
    senha_temporaria: str


# ── Categoria ─────────────────────────────────────────────────────────────────

class CategoriaBase(BaseModel):
    nome: str
    descricao: Optional[str] = None


class CategoriaCreate(CategoriaBase):
    pass


class CategoriaUpdate(CategoriaBase):
    nome: Optional[str] = None


class CategoriaOut(CategoriaBase):
    id: str

    class Config:
        from_attributes = True


# ── Opções de produto (apresentação / unidade de medida) ─────────────────────

class OpcaoProdutoBase(BaseModel):
    nome: str


class OpcaoProdutoCreate(OpcaoProdutoBase):
    pass


class OpcaoProdutoUpdate(BaseModel):
    nome: Optional[str] = None


class OpcaoProdutoOut(OpcaoProdutoBase):
    id: str

    class Config:
        from_attributes = True


# ── Produto ───────────────────────────────────────────────────────────────────

class ProdutoBase(BaseModel):
    nome: str
    categoria_id: str
    apresentacao_id: Optional[str] = None
    unidade_medida_id: str
    ativo: bool = True


class ProdutoCreate(ProdutoBase):
    pass


class ProdutoUpdate(BaseModel):
    nome: Optional[str] = None
    apresentacao_id: Optional[str] = None
    unidade_medida_id: Optional[str] = None
    categoria_id: Optional[str] = None
    ativo: Optional[bool] = None


class ProdutoOut(BaseModel):
    id: str
    nome: str
    categoria_id: str
    apresentacao_id: Optional[str] = None
    unidade_medida_id: str
    apresentacao: Optional[str] = None
    unidade_medida: str
    ativo: bool = True
    categoria: Optional[CategoriaOut] = None

    class Config:
        from_attributes = True


# ── Fornecedor ────────────────────────────────────────────────────────────────

class FornecedorBase(BaseModel):
    razao_social: str
    cnpj: Optional[str] = None
    contato: Optional[str] = None


class FornecedorCreate(FornecedorBase):
    email: str
    senha: str


class FornecedorUpdate(BaseModel):
    razao_social: Optional[str] = None
    cnpj: Optional[str] = None
    contato: Optional[str] = None
    email: Optional[str] = None
    senha: Optional[str] = None


class FornecedorOut(FornecedorBase):
    id: str
    usuario_id: str
    usuario: Optional[UsuarioOut] = None

    class Config:
        from_attributes = True


# ── Solicitacao ───────────────────────────────────────────────────────────────

class ItemSolicitacaoCreate(BaseModel):
    produto_id: Optional[str] = None
    produto_nome: Optional[str] = None
    variacao: Optional[str] = None
    quantidade_solicitada: Decimal
    observacao: Optional[str] = Field(None, max_length=50)
    unidade_medida_id: Optional[str] = None
    unidade_medida: Optional[str] = None
    apresentacao_id: Optional[str] = None
    apresentacao: Optional[str] = None
    categoria_id: Optional[str] = None

    @field_validator("quantidade_solicitada", mode="before")
    @classmethod
    def _parse_quantidade(cls, v):
        return parse_decimal_input(v)


class ItemSolicitacaoOut(BaseModel):
    id: str
    produto_id: Optional[str] = None
    produto: Optional[ProdutoOut] = None
    variacao: Optional[str] = None
    produto_nome: Optional[str] = None
    sugerido: bool = False
    sugestao_status: Optional[str] = None
    quantidade_solicitada: Decimal
    quantidade_estoque: Decimal
    quantidade_comprar: Decimal
    quantidade_movimentacao: Decimal = Decimal("0")
    quantidade_separada: Decimal = Decimal("0")
    quantidade_baixada: Decimal = Decimal("0")
    movimentacao_status: Optional[str] = None
    movimentacao_solicitada_em: Optional[datetime] = None
    movimentacao_separada_em: Optional[datetime] = None
    observacao: Optional[str] = None
    unidade_medida_id: Optional[str] = None
    apresentacao_id: Optional[str] = None
    categoria_id: Optional[str] = None
    apresentacao: Optional[str] = None
    unidade_medida: Optional[str] = None
    categoria_nome: Optional[str] = None

    class Config:
        from_attributes = True


class SolicitacaoCreate(BaseModel):
    mes: int
    ano: int
    periodo_id: Optional[str] = None


class ItemSolicitacaoUpdate(BaseModel):
    quantidade_solicitada: Optional[Decimal] = None
    produto_nome: Optional[str] = None
    variacao: Optional[str] = None
    observacao: Optional[str] = Field(None, max_length=50)
    unidade_medida_id: Optional[str] = None
    unidade_medida: Optional[str] = None
    apresentacao_id: Optional[str] = None
    apresentacao: Optional[str] = None
    categoria_id: Optional[str] = None

    @field_validator("quantidade_solicitada", mode="before")
    @classmethod
    def _parse_quantidade(cls, v):
        if v is None:
            return v
        return parse_decimal_input(v)


class ItemSolicitacaoLote(BaseModel):
    produto_id: str
    quantidade_solicitada: Decimal
    observacao: Optional[str] = Field(None, max_length=50)

    @field_validator("quantidade_solicitada", mode="before")
    @classmethod
    def _parse_quantidade(cls, v):
        return parse_decimal_input(v)


class SolicitacaoItensLote(BaseModel):
    itens: List[ItemSolicitacaoLote]


class SolicitacaoUpdate(BaseModel):
    status: Optional[str] = None


class SolicitacaoOut(BaseModel):
    id: str
    docente_id: str
    docente: Optional[UsuarioOut] = None
    periodo_id: Optional[str] = None
    periodo: Optional["PeriodoOut"] = None
    mes: int
    ano: int
    status: str
    criado_em: datetime
    itens: List[ItemSolicitacaoOut] = []

    class Config:
        from_attributes = True


# ── Pedido de Compra ──────────────────────────────────────────────────────────

class ItemPedidoOut(BaseModel):
    id: str
    produto_id: str
    produto: Optional[ProdutoOut] = None
    quantidade_total: Decimal
    quantidade_estoque: Decimal
    quantidade_necessaria: Decimal

    class Config:
        from_attributes = True


class PedidoCompraOut(BaseModel):
    id: str
    criado_por: str
    periodo_id: Optional[str] = None
    mes: int
    ano: int
    status: str
    criado_em: datetime
    itens: List[ItemPedidoOut] = []

    class Config:
        from_attributes = True


class DocenteResumoOut(BaseModel):
    solicitacao_id: str
    docente_id: str
    docente_nome: str
    status: str
    qtd_itens: int


class ItemConsolidadoDetalheOut(BaseModel):
    docente_nome: str
    quantidade: Decimal
    observacao: Optional[str] = None


class ItemConsolidadoOut(BaseModel):
    produto_id: str
    produto_nome: str
    apresentacao: Optional[str] = None
    unidade_medida: Optional[str] = None
    categoria_nome: Optional[str] = None
    quantidade_total: Decimal
    quantidade_estoque: Decimal = Decimal("0")
    quantidade_comprar: Decimal = Decimal("0")
    detalhe_docentes: List[ItemConsolidadoDetalheOut] = []


class ConsolidadoOut(BaseModel):
    periodo: "PeriodoOut"
    docentes: List[DocenteResumoOut] = []
    itens: List[ItemConsolidadoOut] = []
    pedido_compra: Optional[PedidoCompraOut] = None
    envios_fornecedor: List["SolicitacaoFornecedorOut"] = []
    tem_provisorios_pendentes: bool = False
    pode_enviar: bool = False
    docentes_enviados: int = 0
    docentes_total: int = 0


# ── Estoque ───────────────────────────────────────────────────────────────────

class EstoqueCreate(BaseModel):
    produto_id: str
    fornecedor_id: Optional[str] = None
    origem_entrada: Optional[str] = None
    quantidade_recebida: Decimal
    data_entrada: date
    data_validade: date
    lote: Optional[str] = None
    observacao: Optional[str] = None


class EstoqueUpdate(BaseModel):
    quantidade_atual: Optional[Decimal] = None
    status: Optional[str] = None
    observacao: Optional[str] = None


class EstoqueOut(BaseModel):
    id: str
    produto_id: str
    produto: Optional[ProdutoOut] = None
    fornecedor_id: Optional[str] = None
    fornecedor: Optional[FornecedorOut] = None
    aquisicao_direta_id: Optional[str] = None
    origem_entrada: str
    origem_label: Optional[str] = None
    recebido_por: str
    quantidade_recebida: Decimal
    quantidade_atual: Decimal
    data_entrada: date
    data_validade: date
    lote: Optional[str] = None
    status: str
    observacao: Optional[str] = None

    class Config:
        from_attributes = True


class MovimentacaoCreate(BaseModel):
    estoque_id: str
    tipo: str
    quantidade: Decimal
    motivo: Optional[str] = None
    docente_id: Optional[str] = None


class ItemMovimentacaoLinha(BaseModel):
    item_id: str
    quantidade: Decimal

    @field_validator("quantidade", mode="before")
    @classmethod
    def _parse_quantidade(cls, v):
        return parse_decimal_input(v)


class SolicitarMovimentacaoIn(BaseModel):
    itens: List[ItemMovimentacaoLinha]


class OperacaoItensIn(BaseModel):
    """Quantidades por item (separação ou baixa)."""
    itens: List[ItemMovimentacaoLinha]


class OrganizacaoItemOut(BaseModel):
    item_id: str
    produto_id: Optional[str] = None
    produto_nome: str
    apresentacao: Optional[str] = None
    unidade_medida: Optional[str] = None
    categoria_nome: Optional[str] = None
    quantidade_solicitada: float
    quantidade_comprar: float
    quantidade_recebida: float
    quantidade_falta: float
    quantidade_separada: float
    quantidade_baixada: float
    observacao: Optional[str] = None


class OrganizacaoDocenteOut(BaseModel):
    docente_id: str
    docente_nome: str
    solicitacao_id: str
    mes: int
    ano: int
    itens: List[OrganizacaoItemOut]


class OrganizacaoPeriodoOut(BaseModel):
    periodo_id: str
    periodo_nome: str
    tem_recebimento: bool
    docentes: List[OrganizacaoDocenteOut]


class AvisoAulaCreate(BaseModel):
    solicitacao_id: str
    data_aula: date
    providencias: Optional[str] = Field(None, max_length=500)
    item_ids: List[str] = Field(..., min_length=1)


class AvisoAulaItemOut(BaseModel):
    item_solicitacao_id: str
    produto_nome: Optional[str] = None
    quantidade_solicitada: Optional[float] = None
    unidade_medida: Optional[str] = None


class AvisoAulaOut(BaseModel):
    id: str
    solicitacao_id: str
    data_aula: date
    providencias: Optional[str] = None
    criado_em: datetime
    itens: List[AvisoAulaItemOut] = []

    class Config:
        from_attributes = True


class MovimentacaoOut(BaseModel):
    id: str
    estoque_id: str
    usuario_id: str
    docente_id: Optional[str] = None
    item_solicitacao_id: Optional[str] = None
    tipo: str
    quantidade: Decimal
    motivo: Optional[str] = None
    criado_em: datetime
    produto_nome: Optional[str] = None
    unidade_medida: Optional[str] = None

    class Config:
        from_attributes = True


# ── Aquisição Direta ──────────────────────────────────────────────────────────

class AquisicaoCreate(BaseModel):
    produto_id: str
    quantidade: Decimal
    valor_total: Decimal
    estabelecimento: Optional[str] = None
    comprovante_url: Optional[str] = None
    data_aquisicao: date
    data_validade: Optional[date] = None
    observacao: Optional[str] = None


class AquisicaoOut(BaseModel):
    id: str
    responsavel_id: str
    produto_id: str
    produto: Optional[ProdutoOut] = None
    quantidade: Decimal
    valor_total: Decimal
    estabelecimento: Optional[str] = None
    comprovante_url: Optional[str] = None
    data_aquisicao: date
    data_validade: Optional[date] = None
    observacao: Optional[str] = None

    class Config:
        from_attributes = True


# ── Dashboard ─────────────────────────────────────────────────────────────────

class DashboardStats(BaseModel):
    total_solicitacoes_mes: int
    solicitacoes_pendentes: int
    itens_proximos_vencimento: int
    itens_vencidos: int
    pedidos_abertos: int
    total_produtos_ativos: int
    cotacoes_pendentes: int = 0
    recebimentos_pendentes: int = 0


class EstoqueChecarRequest(BaseModel):
    quantidade_atual: Decimal


# ── Aprovação de item provisório ───────────────────────────────────────────────

class AprovarSugestaoRequest(BaseModel):
    produto_id: Optional[str] = None
    criar_produto: bool = False
    nome: Optional[str] = None
    unidade_medida_id: Optional[str] = None
    unidade_medida: Optional[str] = None  # legado: resolve pelo nome no catálogo
    apresentacao_id: Optional[str] = None
    categoria_id: Optional[str] = None


TokenResponse.model_rebuild()


# ── Períodos de Solicitação ────────────────────────────────────────────────────

class PeriodoBase(BaseModel):
    nome: str
    descricao: Optional[str] = None
    tipo: str  # diaria | semanal | mensal | avulso
    ativo: bool = True
    hora_inicio: Optional[str] = None
    hora_fim: Optional[str] = None
    dia_semana_inicio: Optional[int] = None
    dia_semana_fim: Optional[int] = None
    dia_inicio: Optional[int] = None
    dia_fim: Optional[int] = None
    data_inicio: Optional[date] = None
    data_fim: Optional[date] = None


class PeriodoCreate(PeriodoBase):
    categoria_ids: List[str] = []


class PeriodoUpdate(BaseModel):
    nome: Optional[str] = None
    descricao: Optional[str] = None
    tipo: Optional[str] = None
    ativo: Optional[bool] = None
    hora_inicio: Optional[str] = None
    hora_fim: Optional[str] = None
    dia_semana_inicio: Optional[int] = None
    dia_semana_fim: Optional[int] = None
    dia_inicio: Optional[int] = None
    dia_fim: Optional[int] = None
    data_inicio: Optional[date] = None
    data_fim: Optional[date] = None
    categoria_ids: Optional[List[str]] = None


class PeriodoOut(PeriodoBase):
    id: str
    criado_em: datetime
    aberto: bool = False
    categorias: List[CategoriaOut] = []

    class Config:
        from_attributes = True


# ── Portal do Fornecedor ───────────────────────────────────────────────────────

class EnviarFornecedoresRequest(BaseModel):
    fornecedor_ids: List[str]


class ItemFornecedorResposta(BaseModel):
    pode_entregar: Optional[bool] = None
    quantidade_entregavel: Optional[Decimal] = None
    preco_unitario: Optional[Decimal] = None
    observacao: Optional[str] = None


class ItemFornecedorOut(BaseModel):
    id: str
    item_solicitacao_id: Optional[str] = None
    item_pedido_id: Optional[str] = None
    pode_entregar: Optional[bool] = None
    quantidade_entregavel: Optional[Decimal] = None
    preco_unitario: Optional[Decimal] = None
    preco_total: Optional[Decimal] = None
    observacao: Optional[str] = None
    produto_nome: Optional[str] = None
    apresentacao: Optional[str] = None
    unidade_medida: Optional[str] = None
    quantidade_solicitada: Optional[Decimal] = None
    quantidade_recebida: Optional[Decimal] = None

    class Config:
        from_attributes = True


class SolicitacaoFornecedorOut(BaseModel):
    id: str
    solicitacao_id: Optional[str] = None
    pedido_compra_id: Optional[str] = None
    fornecedor_id: str
    status: str
    criado_em: datetime
    respondido_em: Optional[datetime] = None
    observacao_rejeicao: Optional[str] = None
    aprovado_em: Optional[datetime] = None
    reenviado_em: Optional[datetime] = None
    preparacao_encerrada_em: Optional[datetime] = None
    data_prevista_entrega: Optional[date] = None
    entregue_em: Optional[datetime] = None
    fornecedor_nome: Optional[str] = None
    docente_nome: Optional[str] = None
    periodo_nome: Optional[str] = None
    tipo_envio: Optional[str] = None  # docente | consolidado
    mes: Optional[int] = None
    ano: Optional[int] = None
    total_itens: Optional[int] = None
    itens: List[ItemFornecedorOut] = []

    class Config:
        from_attributes = True


class RejeitarCotacaoRequest(BaseModel):
    observacao: str


class ConfirmarEntregaRequest(BaseModel):
    data_prevista_entrega: date


class ReceberEnvioItemIn(BaseModel):
    item_fornecedor_id: str
    quantidade_recebida: Decimal
    data_validade: Optional[date] = None


class ReceberEnvioIn(BaseModel):
    itens: List[ReceberEnvioItemIn]


class NotificacaoOut(BaseModel):
    id: str
    tipo: str
    titulo: str
    mensagem: Optional[str] = None
    lido: bool
    referencia_tipo: Optional[str] = None
    referencia_id: Optional[str] = None
    criado_em: datetime

    class Config:
        from_attributes = True


# ── Relatórios ────────────────────────────────────────────────────────────────

class CustoDocenteItemOut(BaseModel):
    periodo: str
    produto: str
    quantidade: float
    unidade: Optional[str] = None
    preco_unitario: Optional[float] = None
    custo: float
    fornecedor: Optional[str] = None


class CustoDocenteOut(BaseModel):
    docente: str
    custo: float
    itens: List[CustoDocenteItemOut] = []


SolicitacaoOut.model_rebuild()
ConsolidadoOut.model_rebuild()
