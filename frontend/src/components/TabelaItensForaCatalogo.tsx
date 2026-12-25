/**
 * Componente: TabelaItensForaCatalogo.
 */
import { Pencil, Trash2, Check, X } from 'lucide-react'
import type { ItemSolicitacao } from '../types'
import { ObservacaoBotao } from './ItemObservacaoModal'
import { ItemSugestaoStatusBadge } from './ItemSugestaoStatusBadge'
import { itemForaCatalogoApresentacao, itemForaCatalogoUnidade } from '../utils/itemForaCatalogo'

export interface TabelaItensForaCatalogoProps {
  itens: ItemSolicitacao[]
  showStatus?: boolean
  showDocenteActions?: boolean
  showDirecaoActions?: boolean
  onEdit?: (item: ItemSolicitacao) => void
  onDelete?: (item: ItemSolicitacao) => void
  onApprove?: (item: ItemSolicitacao) => void
  onReject?: (item: ItemSolicitacao) => void
  onObsClick?: (item: ItemSolicitacao) => void
}

function nomeItem(item: ItemSolicitacao) {
  return item.produto_nome || item.produto?.nome || '—'
}

function isItemPendente(item: ItemSolicitacao) {
  const st = item.sugestao_status
  return st == null || st === 'pendente'
}

interface AcoesProps {
  item: ItemSolicitacao
  pendente: boolean
  showDocenteActions: boolean
  showDirecaoActions: boolean
  size?: 'sm' | 'md'
  layout?: 'icons' | 'labeled'
  onEdit?: (item: ItemSolicitacao) => void
  onDelete?: (item: ItemSolicitacao) => void
  onApprove?: (item: ItemSolicitacao) => void
  onReject?: (item: ItemSolicitacao) => void
}

function AcoesItem({
  item, pendente, showDocenteActions, showDirecaoActions, size = 'sm', layout = 'icons',
  onEdit, onDelete, onApprove, onReject,
}: AcoesProps) {
  if (!pendente) return null
  const iconSize = size === 'md' ? 17 : 15
  const btnClass = size === 'md'
    ? 'p-2.5 rounded-lg'
    : 'p-1.5 rounded-lg'

  if (layout === 'labeled') {
    return (
      <div className="flex flex-wrap gap-2 w-full">
        {(showDocenteActions || showDirecaoActions) && onEdit && (
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="flex-1 min-w-[7rem] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            <Pencil size={15}/>
            Editar
          </button>
        )}
        {showDocenteActions && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(item)}
            className="flex-1 min-w-[7rem] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700 hover:bg-red-100"
          >
            <Trash2 size={15}/>
            Excluir
          </button>
        )}
        {showDirecaoActions && onApprove && (
          <button
            type="button"
            onClick={() => onApprove(item)}
            className="flex-1 min-w-[7rem] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
          >
            <Check size={15}/>
            Aprovar
          </button>
        )}
        {showDirecaoActions && onReject && (
          <button
            type="button"
            onClick={() => onReject(item)}
            className="flex-1 min-w-[7rem] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700 hover:bg-red-100"
          >
            <X size={15}/>
            Rejeitar
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex items-center justify-end gap-0.5 sm:gap-1">
      {(showDocenteActions || showDirecaoActions) && onEdit && (
        <button
          type="button"
          onClick={() => onEdit(item)}
          className={`${btnClass} hover:bg-stone-100 text-stone-400 hover:text-brand-600`}
          title="Editar"
        >
          <Pencil size={iconSize}/>
        </button>
      )}
      {showDocenteActions && onDelete && (
        <button
          type="button"
          onClick={() => onDelete(item)}
          className={`${btnClass} hover:bg-red-50 text-stone-400 hover:text-red-600`}
          title="Excluir"
        >
          <Trash2 size={iconSize}/>
        </button>
      )}
      {showDirecaoActions && onApprove && (
        <button
          type="button"
          onClick={() => onApprove(item)}
          className={`${btnClass} hover:bg-emerald-50 text-stone-400 hover:text-emerald-600`}
          title="Aprovar"
        >
          <Check size={iconSize}/>
        </button>
      )}
      {showDirecaoActions && onReject && (
        <button
          type="button"
          onClick={() => onReject(item)}
          className={`${btnClass} hover:bg-red-50 text-stone-400 hover:text-red-600`}
          title="Rejeitar"
        >
          <X size={iconSize}/>
        </button>
      )}
    </div>
  )
}

export function TabelaItensForaCatalogo({
  itens,
  showStatus = true,
  showDocenteActions = false,
  showDirecaoActions = false,
  onEdit,
  onDelete,
  onApprove,
  onReject,
  onObsClick,
}: TabelaItensForaCatalogoProps) {
  const showActions = showDocenteActions || showDirecaoActions
  const acoesLargas = showDirecaoActions

  return (
    <>
      {/* Mobile: cards empilhados */}
      <div className="md:hidden flex flex-col divide-y divide-stone-100">
        {itens.map((item, idx) => {
          const pendente = isItemPendente(item)
          const temObs = Boolean(item.observacao?.trim())
          const nome = nomeItem(item)
          const apres = itemForaCatalogoApresentacao(item)
          const un = itemForaCatalogoUnidade(item)
          const mostrarAcoes = showActions && pendente
          return (
            <div
              key={item.id}
              className={`px-4 py-3.5 flex flex-col gap-3 ${idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-stone-800 text-sm leading-snug break-words min-w-0 flex-1">
                  {nome}
                </p>
                {showStatus && (
                  <ItemSugestaoStatusBadge status={item.sugestao_status} className="shrink-0"/>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 block mb-0.5">Apresentação</span>
                  <span className="text-stone-600">{apres}</span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 block mb-0.5">Qtd.</span>
                  <span className="font-semibold text-stone-700 tabular-nums">{Number(item.quantidade_solicitada)}</span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 block mb-0.5">Un.</span>
                  <span className="text-stone-600">{un}</span>
                </div>
              </div>
              {(temObs || mostrarAcoes) && (
                <div className="flex items-center justify-between gap-3 pt-0.5 border-t border-stone-100/80">
                  <div className="shrink-0">
                    {temObs && (
                      <ObservacaoBotao
                        temObs
                        onClick={() => { if (onObsClick) onObsClick(item) }}
                      />
                    )}
                  </div>
                  {mostrarAcoes && (
                    <AcoesItem
                      item={item}
                      pendente={pendente}
                      showDocenteActions={showDocenteActions}
                      showDirecaoActions={showDirecaoActions}
                      size="md"
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onApprove={onApprove}
                      onReject={onReject}
                    />
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Desktop: tabela com colunas proporcionais */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm min-w-[44rem]">
          <colgroup>
            <col />
            <col className="w-32" />
            <col className="w-20" />
            <col className="w-16" />
            <col className="w-12" />
            {showStatus && <col className="w-32" />}
            {showActions && <col className={acoesLargas ? 'w-32' : 'w-24'} />}
          </colgroup>
          <thead>
            <tr className="bg-stone-50 border-b border-stone-200 text-left">
              <th className="px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Apresentação</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Qtd.</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Un.</th>
              <th className="px-2 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-center">Obs</th>
              {showStatus && (
                <th className="px-3 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
              )}
              {showActions && <th className="px-3 py-2.5"/>}
            </tr>
          </thead>
          <tbody>
            {itens.map((item, idx) => {
              const pendente = isItemPendente(item)
              const temObs = Boolean(item.observacao?.trim())
              const nome = nomeItem(item)
              return (
                <tr
                  key={item.id}
                  className={`border-b border-stone-100 last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'}`}
                >
                  <td className="px-4 py-2.5 font-medium text-stone-800 break-words align-middle">
                    {nome}
                  </td>
                  <td className="px-3 py-2.5 text-stone-500 align-middle">
                    {itemForaCatalogoApresentacao(item)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-stone-700 tabular-nums align-middle whitespace-nowrap">
                    {Number(item.quantidade_solicitada)}
                  </td>
                  <td className="px-3 py-2.5 text-stone-500 align-middle whitespace-nowrap">
                    {itemForaCatalogoUnidade(item)}
                  </td>
                  <td className="px-2 py-2.5 text-center align-middle">
                    {temObs && (
                      <ObservacaoBotao
                        temObs
                        onClick={() => { if (onObsClick) onObsClick(item) }}
                      />
                    )}
                  </td>
                  {showStatus && (
                    <td className="px-3 py-2.5 align-middle">
                      <ItemSugestaoStatusBadge status={item.sugestao_status}/>
                    </td>
                  )}
                  {showActions && (
                    <td className="px-3 py-2.5 align-middle">
                      <AcoesItem
                        item={item}
                        pendente={pendente}
                        showDocenteActions={showDocenteActions}
                        showDirecaoActions={showDirecaoActions}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onApprove={onApprove}
                        onReject={onReject}
                      />
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
