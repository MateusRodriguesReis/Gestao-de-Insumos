/**
 * Cálculo de totais agregados por unidade de medida.
 */
import type { ItemConsolidado, ItemSolicitacao } from '../types'
import { formatDecimalQuantity } from './masks'

export type CampoQuantidade = 'quantidade_solicitada' | 'quantidade_estoque' | 'quantidade_comprar'

export type CampoQuantidadeConsolidado = 'quantidade_total' | 'quantidade_estoque' | 'quantidade_comprar'

function unidadeItem(item: ItemSolicitacao): string {
  return item.produto?.unidade_medida?.trim()
    || item.unidade_medida?.trim()
    || '—'
}

/** Agrupa quantidades por unidade de medida — evita somar mL com Litro, Kg, etc. */
export function totaisPorUnidade(
  itens: readonly ItemSolicitacao[],
  campo: CampoQuantidade,
): string {
  const map = new Map<string, number>()
  for (const item of itens) {
    const qtd = Number(item[campo]) || 0
    if (qtd <= 0) continue
    const un = unidadeItem(item)
    map.set(un, (map.get(un) ?? 0) + qtd)
  }
  if (map.size === 0) return '—'
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([un, qtd]) => `${formatDecimalQuantity(qtd)} ${un}`)
    .join(' · ')
}

function unidadeConsolidado(item: ItemConsolidado): string {
  return item.unidade_medida?.trim() || '—'
}

/** Totais do pedido consolidado agrupados por unidade de medida. */
export function totaisConsolidadoPorUnidade(
  itens: readonly ItemConsolidado[],
  campo: CampoQuantidadeConsolidado,
): string {
  const map = new Map<string, number>()
  for (const item of itens) {
    const qtd = Number(item[campo] ?? 0)
    if (qtd <= 0) continue
    const un = unidadeConsolidado(item)
    map.set(un, (map.get(un) ?? 0) + qtd)
  }
  if (map.size === 0) return '—'
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([un, qtd]) => `${formatDecimalQuantity(qtd)} ${un}`)
    .join(' · ')
}
