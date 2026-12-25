/**
 * Página: Entradas.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, PackageCheck, Truck, Printer } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import api, { getErrorMessage } from '../services/api'
import type { SolicitacaoFornecedor } from '../types'
import { Card, CardHeader, EmptyState, LoadingSpinner, Alert, StatusEnvioBadge, Tabs, Button } from '../components/ui'
import { totalPrecoEnvio, formatDataPrevistaEntrega } from '../utils/envioFlow'
import { formatMoedaDisplay } from '../utils/masks'
import { exportarListaInsumosRecebimento, geradorFromUsuario } from '../utils/listaInsumosPdf'

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

type FaseRecebimento = 'pendentes' | 'historico'

function labelPeriodo(env: SolicitacaoFornecedor) {
  if (env.tipo_envio === 'consolidado') return env.periodo_nome ?? 'Pedido consolidado'
  if (env.mes && env.ano) return `${MESES[env.mes - 1]}/${env.ano}`
  return 'Pedido'
}

function totalItensEntregaveis(env: SolicitacaoFornecedor) {
  return env.itens.filter(it => it.pode_entregar).length
}

export default function Entradas() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { usuario } = useAuth()
  const podeReceber = usuario?.perfil === 'cozinha' || usuario?.perfil === 'admin'
  const geradorPdf = geradorFromUsuario(usuario)

  const faseInicial: FaseRecebimento = searchParams.get('fase') === 'historico' ? 'historico' : 'pendentes'
  const [fase, setFase] = useState<FaseRecebimento>(faseInicial)
  const [envios, setEnvios] = useState<SolicitacaoFornecedor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const carregar = useCallback(async (f: FaseRecebimento) => {
    setLoading(true)
    setError('')
    try {
      const r = await api.get('/estoque/recebimentos', { params: { fase: f } })
      setEnvios(r.data)
    } catch (e) {
      setEnvios([])
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar(fase)
  }, [fase, carregar])

  function mudarFase(nova: string) {
    const f = nova as FaseRecebimento
    setFase(f)
    if (f === 'historico') setSearchParams({ fase: 'historico' }, { replace: true })
    else setSearchParams({}, { replace: true })
  }

  const tabs = [
    { key: 'pendentes', label: 'Aguardando recebimento' },
    { key: 'historico', label: 'Recebidos' },
  ]

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold text-stone-900">Entradas (Recebimentos)</h1>
        <p className="text-sm text-stone-500 mt-0.5">
          {podeReceber
            ? 'Conferência de produtos enviados pelos fornecedores e registro no estoque da cozinha'
            : 'Acompanhamento dos pedidos enviados pelos fornecedores — a conferência é feita pela cozinha'}
        </p>
      </div>

      {!podeReceber && (
        <Alert
          type="warning"
          message="Você pode acompanhar o status dos recebimentos. Apenas a cozinha confere os itens e registra no estoque."
        />
      )}

      {error && <Alert type="error" message={error}/>}

      <Tabs tabs={tabs} active={fase} onChange={mudarFase}/>

      <Card>
        <CardHeader
          title={
            fase === 'pendentes'
              ? `Aguardando recebimento (${envios.length})`
              : `Recebidos (${envios.length})`
          }
          actions={<Truck size={18} className="text-stone-400"/>}
        />
        {loading ? <LoadingSpinner/> : envios.length === 0 ? (
          <EmptyState
            message={
              fase === 'pendentes'
                ? 'Nenhum pedido aguardando conferência no momento.'
                : 'Nenhum recebimento registrado ainda.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left bg-stone-50">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Fornecedor</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Período / referência</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-center">Itens</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right whitespace-nowrap">Valor total</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Situação</th>
                  {fase === 'pendentes' && (
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide whitespace-nowrap">Entrega prevista</th>
                  )}
                  {fase === 'historico' && (
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Recebido em</th>
                  )}
                  <th className="px-4 py-1.5 w-28"/>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {envios.map((env, idx) => {
                  const dataRef = fase === 'historico' && env.entregue_em
                    ? new Date(env.entregue_em).toLocaleString('pt-BR', {
                        day: '2-digit', month: '2-digit', year: 'numeric',
                        hour: '2-digit', minute: '2-digit',
                      })
                    : new Date(env.criado_em).toLocaleDateString('pt-BR')
                  const total = totalPrecoEnvio(env)
                  return (
                    <tr
                      key={env.id}
                      className={`${idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'} hover:bg-stone-50 cursor-pointer`}
                      onClick={() => navigate(`/entradas/receber/${env.id}`)}
                    >
                      <td className="px-4 py-2 font-medium text-stone-900">{env.fornecedor_nome ?? '—'}</td>
                      <td className="px-4 py-2 text-stone-600">
                        {labelPeriodo(env)}
                        {env.docente_nome && (
                          <span className="block text-xs text-stone-400">{env.docente_nome}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-center tabular-nums text-stone-600">
                        {totalItensEntregaveis(env)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums font-semibold text-brand-700">
                        {total != null ? formatMoedaDisplay(total) : <span className="text-stone-300 font-normal">—</span>}
                      </td>
                      <td className="px-4 py-2">
                        <StatusEnvioBadge status={env.status}/>
                      </td>
                      {fase === 'pendentes' && (
                        <td className="px-4 py-2 text-stone-600 text-xs whitespace-nowrap">
                          {env.data_prevista_entrega
                            ? formatDataPrevistaEntrega(env.data_prevista_entrega)
                            : <span className="text-stone-300">—</span>}
                        </td>
                      )}
                      {fase === 'historico' && (
                        <td className="px-4 py-2 text-stone-500 text-xs whitespace-nowrap">{dataRef}</td>
                      )}
                      <td className="px-4 py-2 text-right">
                        {totalItensEntregaveis(env) > 0 && (
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); exportarListaInsumosRecebimento(env, geradorPdf) }}
                            className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700"
                            title="Imprimir lista"
                          >
                            <Printer size={15}/>
                          </button>
                        )}
                        {fase === 'pendentes' && podeReceber ? (
                          <Button
                            className="text-xs py-1 px-2"
                            icon={<PackageCheck size={14}/>}
                            onClick={e => { e.stopPropagation(); navigate(`/entradas/receber/${env.id}`) }}
                          >
                            Conferir
                          </Button>
                        ) : (
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); navigate(`/entradas/receber/${env.id}`) }}
                            className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-brand-600"
                            title="Ver detalhes"
                          >
                            <Eye size={15}/>
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
