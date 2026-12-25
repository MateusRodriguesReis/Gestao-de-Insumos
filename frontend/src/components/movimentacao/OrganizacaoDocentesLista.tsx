/**
 * Componente: OrganizacaoDocentesLista.
 */
import { ChevronRight, User } from 'lucide-react'
import type { OrganizacaoDocente } from '../../types'
import { Badge } from '../ui'

function saldoSeparar(doc: OrganizacaoDocente): number {
  return doc.itens.filter(it => it.quantidade_recebida - it.quantidade_separada > 0.001).length
}

function saldoBaixa(doc: OrganizacaoDocente): number {
  return doc.itens.filter(it => it.quantidade_separada - it.quantidade_baixada > 0.001).length
}

interface Props {
  docentes: OrganizacaoDocente[]
  busca: string
  selecionadaId: string | null
  onSelecionar: (solicitacaoId: string) => void
  destaque?: 'separar' | 'baixa'
}

export default function OrganizacaoDocentesLista({
  docentes,
  busca,
  selecionadaId,
  onSelecionar,
  destaque = 'separar',
}: Props) {
  const termo = busca.trim().toLowerCase()
  const filtrados = termo
    ? docentes.filter(d => d.docente_nome.toLowerCase().includes(termo))
    : docentes

  if (filtrados.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-sm text-stone-500">
        Nenhum professor encontrado.
      </div>
    )
  }

  return (
    <div className="divide-y divide-stone-100 overflow-y-auto max-h-[min(70vh,42rem)]">
      {filtrados.map(doc => {
        const ativo = selecionadaId === doc.solicitacao_id
        const nSep = saldoSeparar(doc)
        const nBaixa = saldoBaixa(doc)
        const badge = destaque === 'baixa' ? nBaixa : nSep

        return (
          <button
            key={doc.solicitacao_id}
            type="button"
            onClick={() => onSelecionar(doc.solicitacao_id)}
            className={`w-full px-4 py-3 flex items-center gap-3 text-left border-b border-stone-50 transition-colors ${
              ativo ? 'bg-brand-50/80 border-l-2 border-l-brand-600' : 'hover:bg-stone-50 border-l-2 border-l-transparent'
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white border border-stone-200 text-stone-500">
              <User size={16}/>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-stone-900 truncate">{doc.docente_nome}</p>
              <p className="text-xs text-stone-500 truncate mt-0.5">
                {doc.itens.length} {doc.itens.length === 1 ? 'item' : 'itens'} · {String(doc.mes).padStart(2, '0')}/{doc.ano}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {badge > 0 && (
                <Badge variant={destaque === 'baixa' ? 'info' : 'warning'}>
                  {badge}
                </Badge>
              )}
              <ChevronRight size={16} className={`text-stone-300 ${ativo ? 'text-brand-500' : ''}`}/>
            </div>
          </button>
        )
      })}
    </div>
  )
}
