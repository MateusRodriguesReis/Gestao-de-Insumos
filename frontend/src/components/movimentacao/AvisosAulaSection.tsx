/**
 * Componente: AvisosAulaSection.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calendar, Trash2 } from 'lucide-react'
import api, { getErrorMessage } from '../../services/api'
import type { AvisoAula, ItemSolicitacao, Solicitacao } from '../../types'
import { Alert, Button, Card, EmptyState, FormActionsBar, LoadingSpinner } from '../ui'

const STATUS_AVISO = ['enviada', 'em_analise', 'aprovada']

function itensElegiveisAviso(sol: Solicitacao): ItemSolicitacao[] {
  return sol.itens.filter(it => {
    if (it.produto_id) return true
    return it.sugerido && it.sugestao_status === 'aprovada'
  })
}

interface Props {
  solicitacao: Solicitacao | null
}

export default function AvisosAulaSection({ solicitacao }: Props) {
  const [avisos, setAvisos] = useState<AvisoAula[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dataAula, setDataAula] = useState('')
  const [providencias, setProvidencias] = useState('')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())

  const elegiveis = useMemo(
    () => (solicitacao ? itensElegiveisAviso(solicitacao) : []),
    [solicitacao],
  )

  const podeAvisar = solicitacao && STATUS_AVISO.includes(solicitacao.status)

  const carregar = useCallback(async () => {
    if (!solicitacao) {
      setAvisos([])
      return
    }
    setLoading(true)
    setError('')
    try {
      const r = await api.get<AvisoAula[]>('/avisos-aula', { params: { solicitacao_id: solicitacao.id } })
      setAvisos(r.data)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [solicitacao?.id])

  useEffect(() => {
    carregar()
    setSelecionados(new Set())
    setDataAula('')
    setProvidencias('')
  }, [carregar])

  function toggleItem(id: string) {
    setSelecionados(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function enviarAviso() {
    if (!solicitacao) return
    if (!dataAula) {
      setError('Informe a data da aula')
      return
    }
    if (selecionados.size === 0) {
      setError('Selecione ao menos um item')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.post('/avisos-aula', {
        solicitacao_id: solicitacao.id,
        data_aula: dataAula,
        providencias: providencias.trim() || null,
        item_ids: [...selecionados],
      })
      await carregar()
      setSelecionados(new Set())
      setProvidencias('')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function excluir(id: string) {
    setSaving(true)
    setError('')
    try {
      await api.delete(`/avisos-aula/${id}`)
      await carregar()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  if (!solicitacao) return null

  return (
    <Card>
      <div className="px-4 sm:px-6 py-3 border-b border-stone-100">
        <h3 className="text-sm font-semibold text-stone-800">Avisos para a cozinha</h3>
        <p className="text-xs text-stone-500 mt-0.5">
          Informe itens que usará em uma data e providências (ex.: descongelar na noite anterior).
        </p>
      </div>

      {error && <div className="px-4 pt-3"><Alert type="error" message={error}/></div>}

      {podeAvisar && (
        <div className="px-4 sm:px-6 py-4 border-b border-stone-100 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-stone-600 font-medium">Data da aula</span>
              <input
                type="date"
                value={dataAula}
                onChange={e => setDataAula(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-stone-600 font-medium">Providências (para toda a aula)</span>
              <textarea
                value={providencias}
                onChange={e => setProvidencias(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Ex.: separar para descongelar na noite anterior"
                className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg text-sm resize-y"
              />
            </label>
          </div>

          <div className="max-h-48 overflow-y-auto border border-stone-200 rounded-lg divide-y divide-stone-100">
            {elegiveis.length === 0 ? (
              <p className="px-3 py-4 text-sm text-stone-500">Nenhum item de catálogo na solicitação.</p>
            ) : (
              elegiveis.map(it => (
                <label key={it.id} className="flex items-center gap-3 px-3 py-2 hover:bg-stone-50 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={selecionados.has(it.id)}
                    onChange={() => toggleItem(it.id)}
                    className="rounded border-stone-300"
                  />
                  <span className="flex-1 text-stone-800">
                    {it.produto?.nome ?? it.produto_nome ?? '—'}
                    <span className="text-stone-400 ml-1">
                      ({Number(it.quantidade_solicitada)} {it.produto?.unidade_medida ?? it.unidade_medida ?? ''})
                    </span>
                  </span>
                </label>
              ))
            )}
          </div>

          <FormActionsBar hint="O aviso não substitui a separação pela cozinha; é apenas planejamento.">
            <Button icon={<Calendar size={15}/>} onClick={enviarAviso} loading={saving}>
              Registrar aviso
            </Button>
          </FormActionsBar>
        </div>
      )}

      <div className="px-4 sm:px-6 py-4">
        {loading ? (
          <LoadingSpinner/>
        ) : avisos.length === 0 ? (
          <EmptyState message="Nenhum aviso registrado para esta solicitação."/>
        ) : (
          <ul className="space-y-3">
            {avisos.map(av => (
              <li key={av.id} className="border border-stone-200 rounded-lg p-3 bg-stone-50/50">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">
                      Aula em {new Date(av.data_aula + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </p>
                    {av.providencias && (
                      <p className="text-xs text-stone-600 mt-1">{av.providencias}</p>
                    )}
                  </div>
                  {podeAvisar && (
                    <button
                      type="button"
                      onClick={() => excluir(av.id)}
                      className="p-1.5 text-stone-400 hover:text-red-600 rounded"
                      title="Excluir aviso"
                    >
                      <Trash2 size={16}/>
                    </button>
                  )}
                </div>
                <ul className="mt-2 text-xs text-stone-600 list-disc pl-4 space-y-0.5">
                  {av.itens.map(it => (
                    <li key={it.item_solicitacao_id}>
                      {it.produto_nome ?? 'Item'}
                      {it.quantidade_solicitada != null && (
                        <> — {it.quantidade_solicitada} {it.unidade_medida ?? ''}</>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}
