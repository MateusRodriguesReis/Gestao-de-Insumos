/**
 * Utilitário: envioFlow.
 */
import type { ItemFornecedor, SolicitacaoFornecedor, StatusEnvio } from '../types'

export function itemPrecoTotal(it: ItemFornecedor): number | null {
  if (it.preco_total != null && !Number.isNaN(Number(it.preco_total))) {
    return Number(it.preco_total)
  }
  if (it.preco_unitario != null) {
    const qtd = Number(it.quantidade_entregavel ?? it.quantidade_solicitada ?? 0)
    if (qtd > 0) return Number(it.preco_unitario) * qtd
  }
  return null
}

export function totalPrecoEnvio(env: SolicitacaoFornecedor): number | null {
  if (!env.itens?.length) return null
  let total = 0
  let temValor = false
  for (const it of env.itens) {
    const linha = itemPrecoTotal(it)
    if (linha != null) {
      total += linha
      temValor = true
    }
  }
  return temValor ? total : null
}

export type AbaFornecedor = 'pendentes' | 'andamento' | 'concluidos'
export type AbaCotacao = 'pendentes' | 'andamento' | 'historico'

const ABA_FORNECEDOR: Record<AbaFornecedor, StatusEnvio[]> = {
  pendentes: ['enviada', 'respondida', 'rejeitada'],
  andamento: ['aguardando_direcao', 'aprovada', 'em_entrega'],
  concluidos: ['entregue'],
}

const ABA_COTACAO: Record<AbaCotacao, StatusEnvio[]> = {
  pendentes: ['aguardando_direcao'],
  andamento: ['aprovada', 'em_entrega'],
  historico: ['entregue', 'rejeitada'],
}

export function filtrarEnviosFornecedor(envios: SolicitacaoFornecedor[], aba: AbaFornecedor) {
  const statuses = ABA_FORNECEDOR[aba]
  return envios.filter(e => statuses.includes(e.status))
}

export function statusInCotacao(aba: AbaCotacao): string {
  return ABA_COTACAO[aba].join(',')
}

export interface TimelineStep {
  key: string
  label: string
  done: boolean
  active: boolean
  date?: string | null
  detail?: string | null
}

function fmtDate(iso?: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export function formatDataPrevistaEntrega(iso?: string | null) {
  if (!iso) return null
  const parte = iso.includes('T') ? iso.slice(0, 10) : iso
  const [y, m, d] = parte.split('-')
  if (!y || !m || !d) return null
  return `${d}/${m}/${y}`
}

const ORDER: StatusEnvio[] = [
  'enviada', 'respondida', 'aguardando_direcao', 'aprovada', 'rejeitada', 'em_entrega', 'entregue',
]

function rank(s: StatusEnvio) {
  const i = ORDER.indexOf(s)
  return i < 0 ? 0 : i
}

export function buildEnvioTimeline(envio: SolicitacaoFornecedor): TimelineStep[] {
  const st = envio.status
  const r = rank(st)
  const rejeitada = st === 'rejeitada'

  const steps: TimelineStep[] = [
    {
      key: 'pedido',
      label: 'Pedido recebido',
      done: r >= rank('enviada'),
      active: st === 'enviada',
      date: fmtDate(envio.criado_em),
    },
    {
      key: 'cotacao',
      label: 'Cotação enviada',
      done: r >= rank('aguardando_direcao') || rejeitada,
      active: st === 'respondida',
      date: fmtDate(envio.respondido_em),
    },
    {
      key: 'analise',
      label: 'Análise da direção',
      done: r >= rank('aprovada') || rejeitada || st === 'em_entrega' || st === 'entregue',
      active: st === 'aguardando_direcao',
      date: st === 'aguardando_direcao' ? fmtDate(envio.respondido_em) : fmtDate(envio.aprovado_em),
    },
  ]

  if (rejeitada) {
    steps.push({
      key: 'rejeitada',
      label: 'Cotação rejeitada',
      done: true,
      active: true,
      date: fmtDate(envio.aprovado_em),
      detail: envio.observacao_rejeicao,
    })
    if (envio.reenviado_em) {
      steps.push({
        key: 'reenviado',
        label: 'Reenviado ao fornecedor',
        done: true,
        active: false,
        date: fmtDate(envio.reenviado_em),
      })
    }
    return steps
  }

  steps.push({
    key: 'aprovada',
    label: 'Cotação aprovada',
    done: r >= rank('aprovada') && st !== 'aguardando_direcao',
    active: false,
    date: fmtDate(envio.aprovado_em),
  })
  steps.push({
    key: 'preparacao',
    label: 'Preparação',
    done: r >= rank('em_entrega'),
    active: st === 'aprovada',
    date: st === 'aprovada' ? fmtDate(envio.aprovado_em) : fmtDate(envio.preparacao_encerrada_em),
  })
  steps.push({
    key: 'em_entrega',
    label: 'Em entrega',
    done: st === 'entregue',
    active: st === 'em_entrega',
    date: fmtDate(envio.preparacao_encerrada_em),
    detail: envio.data_prevista_entrega
      ? `Entrega prevista: ${formatDataPrevistaEntrega(envio.data_prevista_entrega)}`
      : null,
  })
  steps.push({
    key: 'entregue',
    label: 'Recebido na Unidade',
    done: st === 'entregue',
    active: st === 'entregue',
    date: fmtDate(envio.entregue_em),
  })

  return steps
}

export function podeEditarCotacaoFornecedor(status: StatusEnvio) {
  // Edição liberada até o fornecedor enviar a cotação (início da análise da direção).
  return status === 'enviada' || status === 'respondida' || status === 'rejeitada'
}
