/**
 * Utilitário: itemForaCatalogo.
 */
import type { ItemSolicitacao, SugestaoStatus } from '../types'

export function itemForaCatalogoApresentacao(item: ItemSolicitacao): string {
  return item.apresentacao?.trim() || '—'
}

export function itemForaCatalogoUnidade(item: ItemSolicitacao): string {
  return item.unidade_medida?.trim() || '—'
}

export function labelSugestaoStatus(st?: SugestaoStatus | null): string {
  if (st === 'rejeitada') return 'Rejeitado'
  if (st === 'aprovada') return 'Aprovado'
  return 'Aguard. aprov.'
}

export function classeSugestaoStatus(st?: SugestaoStatus | null): string {
  if (st === 'rejeitada') return 'bg-red-100 text-red-700'
  if (st === 'aprovada') return 'bg-emerald-100 text-emerald-700'
  return 'bg-amber-100 text-amber-700'
}
