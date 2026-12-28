/**
 * Formatação de rótulos de períodos de solicitação.
 */
import type { Periodo, Solicitacao, TipoPeriodo } from '../types'

const MESES_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

const TIPO_PERIODO_LABEL: Record<TipoPeriodo, string> = {
  diaria: 'Diária',
  semanal: 'Semanal',
  mensal: 'Mensal',
  avulso: 'Avulso',
}

export function formatarDataIso(valor?: string | null): string {
  if (!valor) return '—'
  const data = parseDataLocal(valor)
  if (Number.isNaN(data.getTime())) return valor
  return data.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function labelTipoPeriodo(tipo: TipoPeriodo | string): string {
  return TIPO_PERIODO_LABEL[tipo as TipoPeriodo] ?? tipo
}

export function descricaoPeriodo(p: Periodo): string {
  const horario = p.hora_inicio && p.hora_fim ? ` · ${p.hora_inicio}–${p.hora_fim}` : ''
  if (p.tipo === 'diaria') return `Todo dia${horario || ' (dia todo)'}`
  if (p.tipo === 'semanal') {
    return `${DIAS_SEMANA[p.dia_semana_inicio ?? 0]} a ${DIAS_SEMANA[p.dia_semana_fim ?? 0]}${horario}`
  }
  if (p.tipo === 'mensal') return `Dia ${p.dia_inicio} ao ${p.dia_fim} de cada mês${horario}`
  if (p.tipo === 'avulso') {
    return `De ${formatarDataIso(p.data_inicio)} até ${formatarDataIso(p.data_fim)}`
  }
  return ''
}

function nomeJaIndicaTipo(nome: string, tipo: TipoPeriodo | string): boolean {
  const n = nome.toLowerCase()
  if (tipo === 'semanal' && n.includes('seman')) return true
  if (tipo === 'mensal' && n.includes('mens')) return true
  if (tipo === 'diaria' && (n.includes('diár') || n.includes('diar'))) return true
  if (tipo === 'avulso' && n.includes('avuls')) return true
  return false
}

const MESES_ABBR_UPPER = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const MESES_ABBR_LOWER = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function parseDataLocal(valor: string): Date {
  const [ano, mes, dia] = valor.slice(0, 10).split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

function formatMensalRef(mes: number, ano: number): string {
  return `${MESES_ABBR_UPPER[mes - 1]}${String(ano).slice(-2)}`
}

function formatDataCompacta(data: Date): string {
  return `${data.getDate()}/${MESES_ABBR_LOWER[data.getMonth()]}/${String(data.getFullYear()).slice(-2)}`
}

function diaSemanaBackend(data: Date): number {
  return (data.getDay() + 6) % 7
}

function janelaSemanalSolicitacao(
  sol: Pick<Solicitacao, 'periodo' | 'criado_em'>,
): { inicio: Date; fim: Date } | null {
  const p = sol.periodo
  if (!p || p.tipo !== 'semanal') return null

  const ini = p.dia_semana_inicio ?? 0
  const fim = p.dia_semana_fim ?? 4
  const ref = new Date(sol.criado_em)
  const wd = diaSemanaBackend(ref)

  const inicio = new Date(ref)
  inicio.setHours(0, 0, 0, 0)
  inicio.setDate(inicio.getDate() - wd + ini)

  const fimData = new Date(ref)
  fimData.setHours(0, 0, 0, 0)
  fimData.setDate(fimData.getDate() - wd + fim)
  if (ini > fim && fimData < inicio) {
    fimData.setDate(fimData.getDate() + 7)
  }

  return { inicio, fim: fimData }
}

/** Referência temporal compacta para cards (ex.: JUL26 ou 27/jul/26 - 31/jul/26). */
export function referenciaDataSolicitacao(
  sol: Pick<Solicitacao, 'periodo' | 'mes' | 'ano' | 'criado_em'>,
): string | null {
  if (sol.periodo?.tipo === 'mensal') {
    return formatMensalRef(sol.mes, sol.ano)
  }

  if (sol.periodo?.tipo === 'semanal') {
    const janela = janelaSemanalSolicitacao(sol)
    if (janela) {
      return `${formatDataCompacta(janela.inicio)} - ${formatDataCompacta(janela.fim)}`
    }
  }

  if (sol.periodo?.tipo === 'avulso' && sol.periodo.data_inicio && sol.periodo.data_fim) {
    return `${formatDataCompacta(parseDataLocal(sol.periodo.data_inicio))} - ${formatDataCompacta(parseDataLocal(sol.periodo.data_fim))}`
  }

  if (!sol.periodo) {
    return formatMensalRef(sol.mes, sol.ano)
  }

  return null
}

/** Nome principal — prioriza o período cadastrado, não mês/ano legado da solicitação. */
export function tituloSolicitacao(sol: Pick<Solicitacao, 'periodo' | 'mes' | 'ano'>): string {
  if (sol.periodo?.nome) return sol.periodo.nome
  return `${MESES_FULL[sol.mes - 1]} ${sol.ano}`
}

/** Periodicidade e janela de preenchimento (ex.: "Semanal · Segunda a Sexta"). */
export function contextoPeriodo(p: Periodo): string {
  const desc = descricaoPeriodo(p)
  const tipo = labelTipoPeriodo(p.tipo)
  if (nomeJaIndicaTipo(p.nome, p.tipo)) return desc || tipo
  return desc ? `${tipo} · ${desc}` : tipo
}

export function contextoSolicitacao(sol: Pick<Solicitacao, 'periodo' | 'mes' | 'ano'>): string | null {
  if (sol.periodo) return contextoPeriodo(sol.periodo)
  return `Referência: ${MESES_FULL[sol.mes - 1]} ${sol.ano}`
}

/** Rótulo compacto para listas e confirmações. */
export function labelPeriodoSolicitacao(sol: Pick<Solicitacao, 'periodo' | 'mes' | 'ano'>): string {
  return tituloSolicitacao(sol)
}
