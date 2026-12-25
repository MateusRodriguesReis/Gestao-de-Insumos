/**
 * Tipos TypeScript compartilhados (modelos de domínio e respostas da API).
 */
export type Perfil = 'admin' | 'docente' | 'direcao' | 'coordenacao' | 'cozinha' | 'fornecedor'

export type StatusSolicitacao = 'rascunho' | 'enviada' | 'em_analise' | 'aprovada' | 'rejeitada'
export type StatusEstoque = 'normal' | 'proximo_vencimento' | 'vencido' | 'baixado' | 'perdido' | 'chegada' | 'checado'
export type OrigemEntrada = 'fornecedor' | 'aquisicao_direta'
export type StatusPedido = 'aberto' | 'em_cotacao' | 'aprovado' | 'parcialmente_atendido' | 'encerrado'
export type StatusEnvio = 'enviada' | 'respondida' | 'aguardando_direcao' | 'aprovada' | 'rejeitada' | 'em_entrega' | 'entregue'
export type TipoMovimentacao = 'entrada' | 'saida' | 'perda' | 'ajuste'

export interface Usuario {
  id: string
  nome: string
  email: string
  perfil: Perfil
  ativo: boolean
  criado_em: string
}

export interface Categoria {
  id: string
  nome: string
  descricao?: string
}

export interface OpcaoProduto {
  id: string
  nome: string
}

export interface Produto {
  id: string
  nome: string
  apresentacao_id?: string | null
  unidade_medida_id: string
  apresentacao?: string
  unidade_medida: string
  categoria_id: string
  categoria?: Categoria
  ativo: boolean
}

export interface Fornecedor {
  id: string
  usuario_id: string
  razao_social: string
  cnpj?: string
  contato?: string
  usuario?: Usuario
}

export type SugestaoStatus = 'pendente' | 'aprovada' | 'rejeitada'

export type StatusMovimentacaoItem = 'pendente' | 'separado'

export interface ItemSolicitacao {
  id: string
  produto_id?: string
  produto?: Produto
  variacao?: string
  produto_nome?: string
  sugerido: boolean
  sugestao_status?: SugestaoStatus
  quantidade_solicitada: number
  quantidade_estoque: number
  quantidade_comprar: number
  quantidade_movimentacao?: number
  quantidade_separada?: number
  quantidade_baixada?: number
  movimentacao_status?: StatusMovimentacaoItem | null
  movimentacao_solicitada_em?: string | null
  movimentacao_separada_em?: string | null
  observacao?: string
  unidade_medida_id?: string | null
  apresentacao_id?: string | null
  categoria_id?: string | null
  apresentacao?: string | null
  unidade_medida?: string | null
  categoria_nome?: string | null
}

export interface Solicitacao {
  id: string
  docente_id: string
  docente?: Usuario
  periodo_id?: string
  periodo?: Periodo
  mes: number
  ano: number
  status: StatusSolicitacao
  criado_em: string
  itens: ItemSolicitacao[]
}

export type TipoPeriodo = 'diaria' | 'semanal' | 'mensal' | 'avulso'

export interface Periodo {
  id: string
  nome: string
  descricao?: string | null
  tipo: TipoPeriodo
  ativo: boolean
  hora_inicio?: string | null
  hora_fim?: string | null
  dia_semana_inicio?: number | null
  dia_semana_fim?: number | null
  dia_inicio?: number | null
  dia_fim?: number | null
  data_inicio?: string | null
  data_fim?: string | null
  criado_em: string
  aberto: boolean
  categorias?: Categoria[]
}

export interface ItemFornecedor {
  id: string
  item_solicitacao_id?: string | null
  item_pedido_id?: string | null
  pode_entregar?: boolean | null
  quantidade_entregavel?: number | null
  preco_unitario?: number | null
  preco_total?: number | null
  observacao?: string | null
  produto_nome?: string | null
  apresentacao?: string | null
  unidade_medida?: string | null
  quantidade_solicitada?: number | null
  quantidade_recebida?: number | null
}

export interface SolicitacaoFornecedor {
  id: string
  solicitacao_id?: string | null
  pedido_compra_id?: string | null
  fornecedor_id: string
  status: StatusEnvio
  criado_em: string
  respondido_em?: string | null
  observacao_rejeicao?: string | null
  aprovado_em?: string | null
  reenviado_em?: string | null
  preparacao_encerrada_em?: string | null
  data_prevista_entrega?: string | null
  entregue_em?: string | null
  fornecedor_nome?: string | null
  docente_nome?: string | null
  periodo_nome?: string | null
  tipo_envio?: 'docente' | 'consolidado' | null
  mes?: number | null
  ano?: number | null
  total_itens?: number | null
  itens: ItemFornecedor[]
}

export interface DocenteResumo {
  solicitacao_id: string
  docente_id: string
  docente_nome: string
  status: StatusSolicitacao
  qtd_itens: number
}

export interface ItemConsolidadoDetalhe {
  docente_nome: string
  quantidade: number
  observacao?: string | null
}

export interface ItemConsolidado {
  produto_id: string
  produto_nome: string
  apresentacao?: string | null
  unidade_medida?: string | null
  categoria_nome?: string | null
  quantidade_total: number
  quantidade_estoque?: number
  quantidade_comprar?: number
  detalhe_docentes: ItemConsolidadoDetalhe[]
}

export interface Consolidado {
  periodo: Periodo
  docentes: DocenteResumo[]
  itens: ItemConsolidado[]
  pedido_compra?: { id: string; status: string } | null
  envios_fornecedor: SolicitacaoFornecedor[]
  tem_provisorios_pendentes: boolean
  pode_enviar: boolean
  docentes_enviados: number
  docentes_total: number
}

export interface Estoque {
  id: string
  produto_id: string
  produto?: Produto
  fornecedor_id?: string
  fornecedor?: Fornecedor
  aquisicao_direta_id?: string
  origem_entrada: OrigemEntrada
  origem_label?: string
  recebido_por: string
  quantidade_recebida: number
  quantidade_atual: number
  data_entrada: string
  data_validade: string
  lote?: string
  status: StatusEstoque
  observacao?: string
}

export interface Movimentacao {
  id: string
  estoque_id: string
  usuario_id: string
  docente_id?: string
  tipo: TipoMovimentacao
  quantidade: number
  motivo?: string
  criado_em: string
  produto_nome?: string
  unidade_medida?: string
}

export interface AquisicaoDireta {
  id: string
  responsavel_id: string
  produto_id: string
  produto?: Produto
  quantidade: number
  valor_total: number
  estabelecimento?: string
  comprovante_url?: string
  data_aquisicao: string
  data_validade?: string
  observacao?: string
}

export interface DashboardStats {
  total_solicitacoes_mes: number
  solicitacoes_pendentes: number
  itens_proximos_vencimento: number
  itens_vencidos: number
  pedidos_abertos: number
  total_produtos_ativos: number
  cotacoes_pendentes?: number
  recebimentos_pendentes?: number
}

export interface OrganizacaoItem {
  item_id: string
  produto_id?: string | null
  produto_nome: string
  apresentacao?: string | null
  unidade_medida?: string | null
  categoria_nome?: string | null
  quantidade_solicitada: number
  quantidade_comprar: number
  quantidade_recebida: number
  quantidade_falta: number
  quantidade_separada: number
  quantidade_baixada: number
  observacao?: string | null
}

export interface OrganizacaoDocente {
  docente_id: string
  docente_nome: string
  solicitacao_id: string
  mes: number
  ano: number
  itens: OrganizacaoItem[]
}

export interface OrganizacaoPeriodo {
  periodo_id: string
  periodo_nome: string
  tem_recebimento: boolean
  docentes: OrganizacaoDocente[]
}

export interface AvisoAulaItem {
  item_solicitacao_id: string
  produto_nome?: string | null
  quantidade_solicitada?: number | null
  unidade_medida?: string | null
}

export interface AvisoAula {
  id: string
  solicitacao_id: string
  data_aula: string
  providencias?: string | null
  criado_em: string
  itens: AvisoAulaItem[]
}

export interface Notificacao {
  id: string
  tipo: string
  titulo: string
  mensagem?: string
  lido: boolean
  referencia_tipo?: string
  referencia_id?: string
  criado_em: string
}

export interface AuthState {
  token: string | null
  usuario: Usuario | null
}
