/**
 * Componente: OrganizacaoItensPainel.
 */
import { useEffect, useMemo, useState } from 'react'
import type { OrganizacaoItem } from '../../types'

export type ModoOrganizacaoPainel = 'visualizar' | 'separar' | 'baixa'

interface Props {
  itens: OrganizacaoItem[]
  modo: ModoOrganizacaoPainel
  quantidades?: Record<string, string>
  onQuantidadeChange?: (itemId: string, valor: string) => void
}

function saldoSeparar(it: OrganizacaoItem): number {
  return Math.max(0, it.quantidade_recebida - it.quantidade_separada)
}

function saldoBaixa(it: OrganizacaoItem): number {
  return Math.max(0, it.quantidade_separada - it.quantidade_baixada)
}

function groupByCategoria(itens: OrganizacaoItem[]) {
  const map = new Map<string, OrganizacaoItem[]>()
  for (const it of itens) {
    const cat = it.categoria_nome ?? 'Sem categoria'
    if (!map.has(cat)) map.set(cat, [])
    map.get(cat)!.push(it)
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
}

export default function OrganizacaoItensPainel({
  itens,
  modo,
  quantidades = {},
  onQuantidadeChange,
}: Props) {
  const grupos = useMemo(() => groupByCategoria(itens), [itens])
  const [aba, setAba] = useState(grupos[0]?.[0] ?? '')

  useEffect(() => {
    if (grupos.length > 0 && !grupos.some(([nome]) => nome === aba)) {
      setAba(grupos[0][0])
    }
  }, [grupos, aba])

  if (itens.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-sm text-stone-500">
        Nenhum item nesta lista.
      </div>
    )
  }

  const itensAba = grupos.find(([nome]) => nome === aba)?.[1] ?? itens

  return (
    <div className="flex flex-col min-h-0">
      {grupos.length > 1 && (
        <div className="flex overflow-x-auto border-b border-stone-100 px-2 shrink-0">
          {grupos.map(([nome, lista]) => (
            <button
              key={nome}
              type="button"
              onClick={() => setAba(nome)}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                aba === nome
                  ? 'text-brand-600 border-brand-600'
                  : 'text-stone-500 border-transparent hover:text-stone-700'
              }`}
            >
              {nome}
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                aba === nome ? 'bg-brand-100 text-brand-700' : 'bg-stone-100 text-stone-500'
              }`}>
                {lista.length}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto flex-1">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-stone-50 border-b border-stone-200 text-left">
              <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase">Produto</th>
              <th className="px-2 py-2 text-xs font-semibold text-stone-500 uppercase text-right w-16">Rec.</th>
              <th className="px-2 py-2 text-xs font-semibold text-stone-500 uppercase text-right w-16">Falta</th>
              <th className="px-2 py-2 text-xs font-semibold text-stone-500 uppercase text-right w-16">Sep.</th>
              <th className="px-2 py-2 text-xs font-semibold text-stone-500 uppercase text-right w-16">Baixa</th>
              {(modo === 'separar' || modo === 'baixa') && (
                <th className="px-3 py-2 text-xs font-semibold text-stone-500 uppercase w-28 whitespace-nowrap">
                  {modo === 'separar' ? 'Separar agora' : 'Baixar agora'}
                </th>
              )}
              <th className="px-2 py-2 text-xs font-semibold text-stone-500 uppercase w-12">Un.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {itensAba.map(it => {
              const max = modo === 'separar' ? saldoSeparar(it) : modo === 'baixa' ? saldoBaixa(it) : 0
              const podeEditar = (modo === 'separar' || modo === 'baixa') && max > 0

              return (
                <tr key={it.item_id} className="hover:bg-stone-50/60">
                  <td className="px-4 py-2">
                    <p className="font-medium text-stone-800 leading-snug">{it.produto_nome}</p>
                    {it.apresentacao && (
                      <p className="text-xs text-stone-400 mt-0.5">{it.apresentacao}</p>
                    )}
                    {it.observacao && (
                      <p className="text-xs text-stone-500 mt-0.5 italic">{it.observacao}</p>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums text-stone-600">{it.quantidade_recebida}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-amber-700">
                    {it.quantidade_falta > 0 ? it.quantidade_falta : <span className="text-stone-300">—</span>}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums text-emerald-700">{it.quantidade_separada}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-brand-700">{it.quantidade_baixada}</td>
                  {(modo === 'separar' || modo === 'baixa') && (
                    <td className="px-3 py-2">
                      {podeEditar ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={quantidades[it.item_id] ?? ''}
                          onChange={e => onQuantidadeChange?.(it.item_id, e.target.value)}
                          placeholder="0"
                          className="w-full max-w-[5.5rem] ml-auto block px-2 py-1 text-sm text-right border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500"
                        />
                      ) : (
                        <span className="text-xs text-stone-400 block text-right">—</span>
                      )}
                    </td>
                  )}
                  <td className="px-2 py-2 text-stone-500 text-xs">{it.unidade_medida ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
