/**
 * Helpers de layout/agrupamento para movimentação de estoque.
 */
import type { Movimentacao } from '../types'

export interface GrupoHistoricoMov {
  chave: string
  titulo: string
  itens: Movimentacao[]
}

export function agruparHistoricoMovimentacoes(movimentacoes: Movimentacao[]): GrupoHistoricoMov[] {
  const mapa = new Map<string, Movimentacao[]>()
  for (const m of movimentacoes) {
    const d = new Date(m.criado_em)
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (!mapa.has(chave)) mapa.set(chave, [])
    mapa.get(chave)!.push(m)
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([chave, itens]) => ({
      chave,
      titulo: new Date(itens[0].criado_em).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
      itens: [...itens].sort(
        (a, b) => new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime(),
      ),
    }))
}
