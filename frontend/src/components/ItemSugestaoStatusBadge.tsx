/**
 * Badge de status para itens sugeridos (pendente/aprovada/rejeitada).
 */
import type { SugestaoStatus } from '../types'
import { labelSugestaoStatus, classeSugestaoStatus } from '../utils/itemForaCatalogo'

interface Props {
  status?: SugestaoStatus | null
  className?: string
}

export function ItemSugestaoStatusBadge({ status, className = '' }: Props) {
  const st = status ?? 'pendente'
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap text-xs font-medium px-2 py-0.5 rounded-full ${classeSugestaoStatus(st)} ${className}`}
    >
      {labelSugestaoStatus(st)}
    </span>
  )
}
