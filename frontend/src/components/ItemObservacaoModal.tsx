/**
 * Modal para visualizar/editar observação de item.
 */
import { useEffect, useState } from 'react'
import { Modal, Button, Textarea } from './ui'

export const MAX_OBS_ITEM_SOLICITACAO = 50

export interface ItemObservacaoModalProps {
  open: boolean
  onClose: () => void
  produtoNome: string
  value: string
  readOnly?: boolean
  onFechar?: (value: string) => void
}

export function ItemObservacaoModal({
  open,
  onClose,
  produtoNome,
  value,
  readOnly = false,
  onFechar,
}: ItemObservacaoModalProps) {
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    if (open) setDraft(value)
  }, [open, value])

  function fechar() {
    if (!readOnly) onFechar?.(draft.trim())
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={fechar}
      title={`Observação — ${produtoNome}`}
      size="sm"
      footer={
        <Button variant="secondary" onClick={fechar}>Fechar</Button>
      }
    >
      {readOnly ? (
        <p className="text-sm text-stone-700 whitespace-pre-wrap leading-relaxed">
          {value.trim() ? value : 'Nenhuma observação registrada para este item.'}
        </p>
      ) : (
        <>
          <p className="text-sm text-stone-500 mb-3 leading-relaxed">
            Marca de preferência, embalagem desejada ou outra informação útil para a direção.
            A observação será salva junto com a solicitação.
          </p>
          <Textarea
            value={draft}
            onChange={e => setDraft(e.target.value.slice(0, MAX_OBS_ITEM_SOLICITACAO))}
            placeholder="Ex: Marca Neugebauer, embalagem 1 kg"
            rows={4}
            autoFocus
          />
          <p className="text-xs text-stone-400 mt-1 text-right tabular-nums">{draft.length}/{MAX_OBS_ITEM_SOLICITACAO}</p>
        </>
      )}
    </Modal>
  )
}

export function ObservacaoBotao({
  temObs,
  onClick,
  label,
}: {
  temObs: boolean
  onClick: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? (temObs ? 'Ver observação' : 'Adicionar observação')}
      title={label ?? (temObs ? 'Ver observação' : 'Adicionar observação')}
      className={`inline-flex items-center justify-center rounded-lg transition-colors shrink-0 ${
        label ? 'gap-1 px-2 py-1 text-xs font-medium' : 'p-1.5'
      } ${
        temObs
          ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200'
          : 'text-stone-400 hover:bg-stone-100 hover:text-stone-600'
      }`}
    >
      <span className={temObs ? 'font-bold' : ''}>⋯</span>
      {label && <span>Obs</span>}
    </button>
  )
}
