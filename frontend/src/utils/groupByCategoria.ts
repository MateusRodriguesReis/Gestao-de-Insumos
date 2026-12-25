/**
 * Utilitário: groupByCategoria.
 */
import type { ItemConsolidado, ItemSolicitacao, Estoque } from '../types'

export interface GrupoCategoria<T> {
  id: string
  nome: string
  itens: T[]
}

function nomeProdutoItem(item: ItemSolicitacao): string {
  return item.produto?.nome ?? item.produto_nome ?? '—'
}

export function groupItensSolicitacaoPorCategoria(itens: ItemSolicitacao[]): GrupoCategoria<ItemSolicitacao>[] {
  const mapa: Record<string, GrupoCategoria<ItemSolicitacao>> = {}

  for (const item of itens) {
    if (item.sugerido) continue
    const catId = item.produto?.categoria?.id ?? 'sem-categoria'
    const catNome = item.produto?.categoria?.nome ?? 'Sem categoria'
    if (!mapa[catId]) mapa[catId] = { id: catId, nome: catNome, itens: [] }
    mapa[catId].itens.push(item)
  }

  return Object.values(mapa)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(grupo => ({
      ...grupo,
      itens: [...grupo.itens].sort((a, b) =>
        nomeProdutoItem(a).localeCompare(nomeProdutoItem(b), 'pt-BR'),
      ),
    }))
}

export function groupConsolidadoPorCategoria(itens: ItemConsolidado[]): GrupoCategoria<ItemConsolidado>[] {
  const mapa: Record<string, GrupoCategoria<ItemConsolidado>> = {}

  for (const item of itens) {
    const catNome = item.categoria_nome ?? 'Sem categoria'
    if (!mapa[catNome]) mapa[catNome] = { id: catNome, nome: catNome, itens: [] }
    mapa[catNome].itens.push(item)
  }

  return Object.values(mapa)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(grupo => ({
      ...grupo,
      itens: [...grupo.itens].sort((a, b) =>
        a.produto_nome.localeCompare(b.produto_nome, 'pt-BR'),
      ),
    }))
}

export function groupEstoquePorCategoria(itens: Estoque[]): GrupoCategoria<Estoque>[] {
  const mapa: Record<string, GrupoCategoria<Estoque>> = {}

  for (const item of itens) {
    const catId = item.produto?.categoria?.id ?? 'sem-categoria'
    const catNome = item.produto?.categoria?.nome ?? 'Sem categoria'
    if (!mapa[catId]) mapa[catId] = { id: catId, nome: catNome, itens: [] }
    mapa[catId].itens.push(item)
  }

  return Object.values(mapa)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(grupo => ({
      ...grupo,
      itens: [...grupo.itens].sort((a, b) =>
        (a.produto?.nome ?? '').localeCompare(b.produto?.nome ?? '', 'pt-BR'),
      ),
    }))
}
