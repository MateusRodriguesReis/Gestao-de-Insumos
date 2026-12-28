"""Modelos ORM (SQLAlchemy) do domínio.

Define tabelas, enums de domínio, relacionamentos e constraints.
Os modelos são a base do schema do banco e usados pelas rotas/serviços.
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Column, String, Boolean, Enum, DateTime, Date,
    Numeric, JSON, SmallInteger, ForeignKey, Index, UniqueConstraint,
)
from sqlalchemy.orm import relationship, declared_attr
from app.db.session import Base


def new_uuid() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    """UTC sem timezone (compatível com DATETIME do MySQL/PostgreSQL).

    Substitui `datetime.utcnow`, removido/depreciado a partir do Python 3.12.
    """
    return datetime.now(timezone.utc).replace(tzinfo=None)


def enum_type(*values: str, name: str):
    """Enum portável (VARCHAR + CHECK), compatível com MySQL e PostgreSQL.

    PostgreSQL exige nome para tipos ENUM nativos; usar VARCHAR + CHECK evita
    acoplamento a DDL de enum e facilita evolução do schema.
    """
    return Enum(*values, name=name, native_enum=False, length=40)


# ── Valores de Enum reutilizáveis ───────────────────────────────────────────────
# Centralizados para evitar repetição e divergência entre tabelas/rotas.

PERFIS = ("admin", "docente", "direcao", "coordenacao", "cozinha", "fornecedor")
STATUS_SOLICITACAO = ("rascunho", "enviada", "em_analise", "aprovada", "rejeitada")
STATUS_PEDIDO = ("aberto", "em_cotacao", "aprovado", "parcialmente_atendido", "encerrado")
STATUS_ESTOQUE = ("normal", "proximo_vencimento", "vencido", "baixado", "perdido", "chegada", "checado")
STATUS_ENVIO = ("enviada", "respondida", "aguardando_direcao", "aprovada", "rejeitada", "em_entrega", "entregue")
STATUS_SUGESTAO = ("pendente", "aprovada", "rejeitada")
STATUS_MOVIMENTACAO_ITEM = ("pendente", "separado")
TIPOS_PERIODO = ("diaria", "semanal", "mensal", "avulso")
TIPOS_MOVIMENTACAO = ("entrada", "saida", "perda", "ajuste")
ORIGENS_ENTRADA = ("fornecedor", "aquisicao_direta")
OPERACOES_AUDITORIA = ("insert", "update", "delete")


# ── Mixins ───────────────────────────────────────────────────────────────────
# Eliminam a repetição de PK UUID e timestamp em todas as tabelas.

class UUIDMixin:
    id = Column(String(36), primary_key=True, default=new_uuid)


class TimestampMixin:
    @declared_attr
    def criado_em(cls):
        return Column(DateTime, nullable=False, default=utcnow)


class PeriodoSolicitacao(UUIDMixin, TimestampMixin, Base):
    """Janela em que docentes podem preencher solicitações.

    Criada por admin/direção. A recorrência define quando a janela está aberta:
      - diaria  : todo dia, entre hora_inicio e hora_fim
      - semanal : toda semana, de dia_semana_inicio a dia_semana_fim (0=seg..6=dom)
      - mensal  : todo mês, do dia_inicio ao dia_fim (1..31)
      - avulso  : uma única vez, de data_inicio a data_fim
    """
    __tablename__ = "periodo_solicitacao"

    nome = Column(String(120), nullable=False)
    descricao = Column(String(500), nullable=True)
    tipo = Column(enum_type(*TIPOS_PERIODO, name="tipo_periodo"), nullable=False)
    ativo = Column(Boolean, nullable=False, default=True)

    # Janela de horário (opcional; usada em diária/semanal/mensal)
    hora_inicio = Column(String(5), nullable=True)   # "HH:MM"
    hora_fim = Column(String(5), nullable=True)      # "HH:MM"

    # Semanal (0=segunda .. 6=domingo)
    dia_semana_inicio = Column(SmallInteger, nullable=True)
    dia_semana_fim = Column(SmallInteger, nullable=True)

    # Mensal (1..31)
    dia_inicio = Column(SmallInteger, nullable=True)
    dia_fim = Column(SmallInteger, nullable=True)

    # Avulso
    data_inicio = Column(Date, nullable=True)
    data_fim = Column(Date, nullable=True)

    criado_por = Column(String(36), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True)

    categorias = relationship("PeriodoCategoria", back_populates="periodo", cascade="all, delete-orphan")
    pedidos = relationship("PedidoCompra", back_populates="periodo")

    __table_args__ = (
        Index("ix_periodo_solicitacao_ativo", "ativo"),
    )


class PeriodoCategoria(Base):
    """Categorias permitidas em um período. Vazio = todas."""
    __tablename__ = "periodo_categoria"

    periodo_id = Column(String(36), ForeignKey("periodo_solicitacao.id", ondelete="CASCADE"), primary_key=True)
    categoria_id = Column(String(36), ForeignKey("categoria.id", ondelete="CASCADE"), primary_key=True)

    periodo = relationship("PeriodoSolicitacao", back_populates="categorias")
    categoria = relationship("Categoria")


class Usuario(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "usuario"

    nome = Column(String(120), nullable=False)
    email = Column(String(120), nullable=False, unique=True)
    senha_hash = Column(String(255), nullable=False)
    perfil = Column(enum_type(*PERFIS, name="perfil"), nullable=False)
    ativo = Column(Boolean, nullable=False, default=True)

    solicitacoes = relationship("Solicitacao", back_populates="docente", foreign_keys="Solicitacao.docente_id")
    fornecedor = relationship("Fornecedor", back_populates="usuario", uselist=False)
    pedidos = relationship("PedidoCompra", back_populates="criado_por_usuario")
    estoques_recebidos = relationship("Estoque", back_populates="recebido_por_usuario")
    movimentacoes = relationship("MovimentacaoEstoque", back_populates="usuario", foreign_keys="MovimentacaoEstoque.usuario_id")
    auditorias = relationship("Auditoria", back_populates="usuario")

    __table_args__ = (
        Index("ix_usuario_perfil", "perfil"),
    )


class Categoria(UUIDMixin, Base):
    __tablename__ = "categoria"

    nome = Column(String(80), nullable=False, unique=True)
    descricao = Column(String(255))

    produtos = relationship("Produto", back_populates="categoria")


class Apresentacao(UUIDMixin, Base):
    """Opções de apresentação do produto (ex.: Fatiado, Moído), gerenciadas pelo admin."""
    __tablename__ = "apresentacao"

    nome = Column(String(60), nullable=False, unique=True)

    produtos = relationship("Produto", back_populates="apresentacao_opcao")


class UnidadeMedida(UUIDMixin, Base):
    """Opções de unidade de medida (ex.: kg, L), gerenciadas pelo admin."""
    __tablename__ = "unidade_medida"

    nome = Column(String(20), nullable=False, unique=True)

    produtos = relationship("Produto", back_populates="unidade_opcao")


class Produto(UUIDMixin, Base):
    __tablename__ = "produto"

    categoria_id = Column(String(36), ForeignKey("categoria.id"), nullable=False)
    nome = Column(String(120), nullable=False)
    apresentacao_id = Column(String(36), ForeignKey("apresentacao.id", ondelete="SET NULL"), nullable=True)
    unidade_medida_id = Column(String(36), ForeignKey("unidade_medida.id"), nullable=False)
    ativo = Column(Boolean, nullable=False, default=True)

    categoria = relationship("Categoria", back_populates="produtos")
    apresentacao_opcao = relationship("Apresentacao", back_populates="produtos")
    unidade_opcao = relationship("UnidadeMedida", back_populates="produtos")
    itens_solicitacao = relationship("ItemSolicitacao", back_populates="produto")
    itens_pedido = relationship("ItemPedido", back_populates="produto")
    estoques = relationship("Estoque", back_populates="produto")
    aquisicoes = relationship("AquisicaoDireta", back_populates="produto")

    __table_args__ = (
        Index("ix_produto_nome", "nome"),
        Index("ix_produto_ativo", "ativo"),
        UniqueConstraint(
            "nome", "apresentacao_id", "unidade_medida_id",
            name="uq_produto_nome_apres_unid",
        ),
    )

    @property
    def apresentacao(self) -> Optional[str]:
        return self.apresentacao_opcao.nome if self.apresentacao_opcao else None

    @property
    def unidade_medida(self) -> Optional[str]:
        return self.unidade_opcao.nome if self.unidade_opcao else None


class Fornecedor(UUIDMixin, Base):
    __tablename__ = "fornecedor"

    usuario_id = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    razao_social = Column(String(150), nullable=False)
    cnpj = Column(String(18), unique=True)
    contato = Column(String(120))

    usuario = relationship("Usuario", back_populates="fornecedor")
    envios = relationship("SolicitacaoFornecedor", back_populates="fornecedor")
    estoques = relationship("Estoque", back_populates="fornecedor")


class Solicitacao(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "solicitacao"

    docente_id = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    periodo_id = Column(String(36), ForeignKey("periodo_solicitacao.id", ondelete="SET NULL"), nullable=True)
    mes = Column(SmallInteger, nullable=False)
    ano = Column(SmallInteger, nullable=False)
    status = Column(enum_type(*STATUS_SOLICITACAO, name="status_solicitacao"), nullable=False, default="rascunho")

    docente = relationship("Usuario", back_populates="solicitacoes", foreign_keys=[docente_id])
    periodo = relationship("PeriodoSolicitacao")
    itens = relationship("ItemSolicitacao", back_populates="solicitacao", cascade="all, delete-orphan")
    envios_fornecedor = relationship(
        "SolicitacaoFornecedor", back_populates="solicitacao", cascade="all, delete-orphan"
    )
    avisos_aula = relationship("AvisoAula", back_populates="solicitacao", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_solicitacao_ano_mes", "ano", "mes"),
        Index("ix_solicitacao_status", "status"),
    )


class ItemSolicitacao(UUIDMixin, Base):
    __tablename__ = "item_solicitacao"

    solicitacao_id = Column(
        String(36), ForeignKey("solicitacao.id", ondelete="CASCADE"), nullable=False
    )
    produto_id = Column(String(36), ForeignKey("produto.id", ondelete="SET NULL"), nullable=True)
    variacao = Column(String(100), nullable=True)
    produto_nome = Column(String(120), nullable=True)
    sugerido = Column(Boolean, nullable=False, default=False)
    sugestao_status = Column(enum_type(*STATUS_SUGESTAO, name="status_sugestao"), nullable=True)
    quantidade_solicitada = Column(Numeric(10, 3), nullable=False)
    quantidade_estoque = Column(Numeric(10, 3), nullable=False, default=0)
    quantidade_comprar = Column(Numeric(10, 3), nullable=False, default=0)
    quantidade_movimentacao = Column(Numeric(10, 3), nullable=False, default=0)
    quantidade_separada = Column(Numeric(10, 3), nullable=False, default=0)
    quantidade_baixada = Column(Numeric(10, 3), nullable=False, default=0)
    movimentacao_status = Column(enum_type(*STATUS_MOVIMENTACAO_ITEM, name="status_movimentacao_item"), nullable=True)
    movimentacao_solicitada_em = Column(DateTime, nullable=True)
    movimentacao_separada_em = Column(DateTime, nullable=True)
    observacao = Column(String(255))
    unidade_medida_id = Column(
        String(36), ForeignKey("unidade_medida.id", ondelete="SET NULL"), nullable=True
    )
    apresentacao_id = Column(
        String(36), ForeignKey("apresentacao.id", ondelete="SET NULL"), nullable=True
    )
    categoria_id = Column(
        String(36), ForeignKey("categoria.id", ondelete="SET NULL"), nullable=True
    )

    solicitacao = relationship("Solicitacao", back_populates="itens")
    produto = relationship("Produto", back_populates="itens_solicitacao")
    unidade_opcao = relationship("UnidadeMedida")
    apresentacao_opcao = relationship("Apresentacao")
    categoria_sugerida = relationship("Categoria")
    respostas_fornecedor = relationship(
        "ItemFornecedor", back_populates="item_solicitacao", cascade="all, delete-orphan"
    )
    avisos_aula = relationship(
        "AvisoAulaItem", back_populates="item_solicitacao", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_item_solicitacao_solicitacao_id", "solicitacao_id"),
    )


class AvisoAula(UUIDMixin, TimestampMixin, Base):
    """Aviso opcional do docente sobre uso de itens em uma aula (providências para a cozinha)."""
    __tablename__ = "aviso_aula"

    solicitacao_id = Column(
        String(36), ForeignKey("solicitacao.id", ondelete="CASCADE"), nullable=False
    )
    docente_id = Column(String(36), ForeignKey("usuario.id", ondelete="CASCADE"), nullable=False)
    data_aula = Column(Date, nullable=False)
    providencias = Column(String(500), nullable=True)

    solicitacao = relationship("Solicitacao", back_populates="avisos_aula")
    docente = relationship("Usuario", foreign_keys=[docente_id])
    itens = relationship("AvisoAulaItem", back_populates="aviso", cascade="all, delete-orphan")

    __table_args__ = (Index("ix_aviso_aula_solicitacao", "solicitacao_id"),)


class AvisoAulaItem(UUIDMixin, Base):
    __tablename__ = "aviso_aula_item"

    aviso_id = Column(String(36), ForeignKey("aviso_aula.id", ondelete="CASCADE"), nullable=False)
    item_solicitacao_id = Column(
        String(36), ForeignKey("item_solicitacao.id", ondelete="CASCADE"), nullable=False
    )

    aviso = relationship("AvisoAula", back_populates="itens")
    item_solicitacao = relationship("ItemSolicitacao", back_populates="avisos_aula")

    __table_args__ = (
        UniqueConstraint("aviso_id", "item_solicitacao_id", name="uq_aviso_aula_item"),
    )


class PedidoCompra(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "pedido_compra"

    criado_por = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    periodo_id = Column(String(36), ForeignKey("periodo_solicitacao.id", ondelete="SET NULL"), nullable=True)
    mes = Column(SmallInteger, nullable=False)
    ano = Column(SmallInteger, nullable=False)
    status = Column(enum_type(*STATUS_PEDIDO, name="status_pedido"), nullable=False, default="aberto")

    criado_por_usuario = relationship("Usuario", back_populates="pedidos")
    periodo = relationship("PeriodoSolicitacao", back_populates="pedidos")
    itens = relationship("ItemPedido", back_populates="pedido", cascade="all, delete-orphan")
    envios_fornecedor = relationship(
        "SolicitacaoFornecedor", back_populates="pedido_compra", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_pedido_compra_status", "status"),
        UniqueConstraint("periodo_id", name="uq_pedido_compra_periodo"),
    )


class ItemPedido(UUIDMixin, Base):
    __tablename__ = "item_pedido"

    pedido_id = Column(String(36), ForeignKey("pedido_compra.id", ondelete="CASCADE"), nullable=False)
    produto_id = Column(String(36), ForeignKey("produto.id"), nullable=False)
    quantidade_necessaria = Column(Numeric(10, 3), nullable=False)
    quantidade_estoque = Column(Numeric(10, 3), nullable=False, default=0)
    quantidade_total = Column(Numeric(10, 3), nullable=False)

    pedido = relationship("PedidoCompra", back_populates="itens")
    produto = relationship("Produto", back_populates="itens_pedido")
    respostas_fornecedor = relationship(
        "ItemFornecedor", back_populates="item_pedido", cascade="all, delete-orphan"
    )


class SolicitacaoFornecedor(UUIDMixin, TimestampMixin, Base):
    """Envio para um fornecedor responder — por docente (legado) ou por pedido consolidado."""
    __tablename__ = "solicitacao_fornecedor"

    solicitacao_id = Column(
        String(36), ForeignKey("solicitacao.id", ondelete="CASCADE"), nullable=True
    )
    pedido_compra_id = Column(
        String(36), ForeignKey("pedido_compra.id", ondelete="CASCADE"), nullable=True
    )
    fornecedor_id = Column(String(36), ForeignKey("fornecedor.id"), nullable=False)
    status = Column(enum_type(*STATUS_ENVIO, name="status_envio"), nullable=False, default="enviada")
    respondido_em = Column(DateTime, nullable=True)
    observacao_rejeicao = Column(String(500), nullable=True)
    aprovado_por = Column(String(36), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True)
    aprovado_em = Column(DateTime, nullable=True)
    reenviado_em = Column(DateTime, nullable=True)
    preparacao_encerrada_em = Column(DateTime, nullable=True)
    data_prevista_entrega = Column(Date, nullable=True)
    entregue_em = Column(DateTime, nullable=True)

    solicitacao = relationship("Solicitacao", back_populates="envios_fornecedor")
    pedido_compra = relationship("PedidoCompra", back_populates="envios_fornecedor")
    fornecedor = relationship("Fornecedor", back_populates="envios")
    itens = relationship(
        "ItemFornecedor", back_populates="envio", cascade="all, delete-orphan"
    )

    __table_args__ = (
        UniqueConstraint("solicitacao_id", "fornecedor_id", name="uq_envio_solicitacao_fornecedor"),
        UniqueConstraint("pedido_compra_id", "fornecedor_id", name="uq_envio_pedido_fornecedor"),
        Index("ix_solicitacao_fornecedor_fornecedor_id", "fornecedor_id"),
    )


class ItemFornecedor(UUIDMixin, Base):
    """Resposta do fornecedor para um item — da solicitação docente ou do pedido consolidado."""
    __tablename__ = "item_fornecedor"

    solicitacao_fornecedor_id = Column(
        String(36), ForeignKey("solicitacao_fornecedor.id", ondelete="CASCADE"), nullable=False
    )
    item_solicitacao_id = Column(
        String(36), ForeignKey("item_solicitacao.id", ondelete="CASCADE"), nullable=True
    )
    item_pedido_id = Column(
        String(36), ForeignKey("item_pedido.id", ondelete="CASCADE"), nullable=True
    )
    pode_entregar = Column(Boolean, nullable=True)   # None = ainda não respondido
    quantidade_entregavel = Column(Numeric(10, 3), nullable=True)
    preco_unitario = Column(Numeric(12, 4), nullable=True)
    preco_total = Column(Numeric(14, 2), nullable=True)
    observacao = Column(String(255), nullable=True)

    envio = relationship("SolicitacaoFornecedor", back_populates="itens")
    item_solicitacao = relationship("ItemSolicitacao", back_populates="respostas_fornecedor")
    item_pedido = relationship("ItemPedido", back_populates="respostas_fornecedor")

    __table_args__ = (
        UniqueConstraint(
            "solicitacao_fornecedor_id", "item_solicitacao_id",
            name="uq_item_fornecedor_envio_item",
        ),
        UniqueConstraint(
            "solicitacao_fornecedor_id", "item_pedido_id",
            name="uq_item_fornecedor_envio_pedido",
        ),
    )


class AquisicaoDireta(UUIDMixin, Base):
    __tablename__ = "aquisicao_direta"

    responsavel_id = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    produto_id = Column(String(36), ForeignKey("produto.id"), nullable=False)
    quantidade = Column(Numeric(10, 3), nullable=False)
    valor_total = Column(Numeric(14, 2), nullable=False)
    estabelecimento = Column(String(150))
    comprovante_url = Column(String(500))
    data_aquisicao = Column(Date, nullable=False)
    data_validade = Column(Date, nullable=True)
    observacao = Column(String(255))

    responsavel = relationship("Usuario")
    produto = relationship("Produto", back_populates="aquisicoes")
    estoque_lote = relationship("Estoque", back_populates="aquisicao", uselist=False)

    __table_args__ = (
        Index("ix_aquisicao_direta_data_aquisicao", "data_aquisicao"),
    )


class Estoque(UUIDMixin, Base):
    __tablename__ = "estoque"

    produto_id = Column(String(36), ForeignKey("produto.id"), nullable=False)
    fornecedor_id = Column(String(36), ForeignKey("fornecedor.id", ondelete="SET NULL"))
    item_fornecedor_id = Column(String(36), ForeignKey("item_fornecedor.id", ondelete="SET NULL"), nullable=True)
    aquisicao_direta_id = Column(String(36), ForeignKey("aquisicao_direta.id", ondelete="SET NULL"), nullable=True)
    origem_entrada = Column(enum_type(*ORIGENS_ENTRADA, name="origem_entrada"), nullable=False, default="aquisicao_direta")
    recebido_por = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    quantidade_recebida = Column(Numeric(10, 3), nullable=False)
    quantidade_atual = Column(Numeric(10, 3), nullable=False)
    data_entrada = Column(Date, nullable=False)
    data_validade = Column(Date, nullable=False)
    lote = Column(String(60))
    status = Column(enum_type(*STATUS_ESTOQUE, name="status_estoque"), nullable=False, default="normal")
    observacao = Column(String(255))

    produto = relationship("Produto", back_populates="estoques")
    fornecedor = relationship("Fornecedor", back_populates="estoques")
    aquisicao = relationship("AquisicaoDireta", back_populates="estoque_lote")
    recebido_por_usuario = relationship("Usuario", back_populates="estoques_recebidos")
    movimentacoes = relationship("MovimentacaoEstoque", back_populates="estoque", cascade="all, delete-orphan")

    __table_args__ = (
        # Consultas de vencimento/disponibilidade filtram por status + validade.
        Index("ix_estoque_status_validade", "status", "data_validade"),
    )


class MovimentacaoEstoque(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "movimentacao_estoque"

    estoque_id = Column(String(36), ForeignKey("estoque.id", ondelete="CASCADE"), nullable=False)
    usuario_id = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    docente_id = Column(String(36), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True)
    item_solicitacao_id = Column(String(36), ForeignKey("item_solicitacao.id", ondelete="SET NULL"), nullable=True)
    tipo = Column(enum_type(*TIPOS_MOVIMENTACAO, name="tipo_movimentacao"), nullable=False)
    quantidade = Column(Numeric(10, 3), nullable=False)
    motivo = Column(String(255))

    estoque = relationship("Estoque", back_populates="movimentacoes")
    usuario = relationship("Usuario", back_populates="movimentacoes", foreign_keys=[usuario_id])
    docente = relationship("Usuario", foreign_keys=[docente_id])

    __table_args__ = (
        Index("ix_movimentacao_estoque_estoque_id", "estoque_id"),
    )


class Notificacao(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "notificacao"

    usuario_id = Column(String(36), ForeignKey("usuario.id", ondelete="CASCADE"), nullable=False)
    tipo = Column(String(60), nullable=False)
    titulo = Column(String(200), nullable=False)
    mensagem = Column(String(500), nullable=True)
    lido = Column(Boolean, nullable=False, default=False)
    referencia_tipo = Column(String(60), nullable=True)
    referencia_id = Column(String(36), nullable=True)

    usuario = relationship("Usuario")

    __table_args__ = (
        Index("ix_notificacao_usuario_lido", "usuario_id", "lido"),
    )


class Auditoria(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "auditoria"

    usuario_id = Column(String(36), ForeignKey("usuario.id"), nullable=False)
    tabela = Column(String(60), nullable=False)
    registro_id = Column(String(36), nullable=False)
    operacao = Column(enum_type(*OPERACOES_AUDITORIA, name="operacao_auditoria"), nullable=False)
    dados_anteriores = Column(JSON)
    dados_novos = Column(JSON)

    usuario = relationship("Usuario", back_populates="auditorias")

    __table_args__ = (
        Index("ix_auditoria_tabela_registro", "tabela", "registro_id"),
    )
