/**
 * Página: ReceberEnvio.
 */
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, PackageCheck, Printer } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { SolicitacaoFornecedor } from '../types'
import { Card, LoadingSpinner, Alert, Button, StatusEnvioBadge, FormActionsBar } from '../components/ui'
import EnvioTimeline from '../components/EnvioTimeline'
import { formatDataPrevistaEntrega } from '../utils/envioFlow'
import { exportarListaInsumosRecebimento, geradorFromUsuario } from '../utils/listaInsumosPdf'
import { useAuth } from '../context/AuthContext'

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

interface LinhaRecebimento {
  quantidade: string
  validade: string
}

export default function ReceberEnvio() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { usuario } = useAuth()
  const podeReceber = usuario?.perfil === 'cozinha' || usuario?.perfil === 'admin'

  const [envio, setEnvio] = useState<SolicitacaoFornecedor | null>(null)
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [error, setError] = useState('')
  const [linhas, setLinhas] = useState<Record<string, LinhaRecebimento>>({})

  function hidratar(env: SolicitacaoFornecedor) {
    const futuro = new Date()
    futuro.setDate(futuro.getDate() + 30)
    const defaultVal = futuro.toISOString().split('T')[0]
    const e: Record<string, LinhaRecebimento> = {}
    for (const it of env.itens) {
      if (!it.pode_entregar) continue
      const max = Number(it.quantidade_entregavel ?? 0)
      const ja = Number(it.quantidade_recebida ?? 0)
      const restante = Math.max(0, max - ja)
      e[it.id] = {
        quantidade: restante > 0 ? String(restante) : '0',
        validade: defaultVal,
      }
    }
    setLinhas(e)
  }

  useEffect(() => {
    if (!id) return
    api.get(`/estoque/envios-para-receber/${id}`)
      .then(r => { setEnvio(r.data); hidratar(r.data) })
      .catch(e => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [id])

  async function confirmarRecebimento() {
    if (!id || !envio) return
    setSalvando(true)
    setError('')
    try {
      const itens = envio.itens
        .filter(it => it.pode_entregar && linhas[it.id])
        .map(it => ({
          item_fornecedor_id: it.id,
          quantidade_recebida: Number(linhas[it.id].quantidade.replace(',', '.')),
          data_validade: linhas[it.id].validade || undefined,
        }))
        .filter(it => !isNaN(it.quantidade_recebida) && it.quantidade_recebida > 0)

      if (itens.length === 0) {
        setError('Informe ao menos um item com quantidade recebida')
        return
      }

      await api.post(`/estoque/receber-envio/${id}`, { itens })
      navigate('/entradas', { replace: true })
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSalvando(false)
    }
  }

  if (loading) return <Card><LoadingSpinner/></Card>
  if (error && !envio) return <Alert type="error" message={error}/>
  if (!envio) return <Alert type="error" message="Envio não encontrado"/>

  const titulo = envio.tipo_envio === 'consolidado'
    ? `Pedido — ${envio.periodo_nome ?? 'Período'}`
    : `Pedido — ${envio.mes ? `${MESES[envio.mes - 1]} ${envio.ano}` : ''}`

  const somenteLeitura = envio.status === 'entregue' || !podeReceber
  const itensImprimiveis = envio.itens.filter(it => it.pode_entregar).length

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <div className="px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/entradas')} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400">
              <ArrowLeft size={18}/>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-stone-900">{titulo}</h1>
              <p className="text-sm text-stone-500">
                {envio.fornecedor_nome}
                {envio.data_prevista_entrega && (
                  <span className="text-brand-700 font-medium">
                    {' · '}Entrega prevista: {formatDataPrevistaEntrega(envio.data_prevista_entrega)}
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {itensImprimiveis > 0 && (
              <Button
                variant="secondary"
                icon={<Printer size={15}/>}
                onClick={() => exportarListaInsumosRecebimento(envio, geradorFromUsuario(usuario))}
              >
                Imprimir
              </Button>
            )}
            <StatusEnvioBadge status={envio.status}/>
          </div>
        </div>
      </Card>

      {error && <Alert type="error" message={error}/>}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)] gap-5">
        <Card className="min-w-0">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-stone-700">Andamento do pedido</h2>
          </div>
          <div className="p-4">
            <EnvioTimeline envio={envio}/>
          </div>
        </Card>

        <Card className="min-w-0">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-stone-700">
              {somenteLeitura ? 'Itens do pedido' : 'Conferir quantidades recebidas'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-left">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase">Produto</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase text-right">Pedido</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase text-right">Já recebido</th>
                  {!somenteLeitura && (
                    <>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase">Receber agora</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase">Validade</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {envio.itens.filter(it => it.pode_entregar).map(it => {
                  const l = linhas[it.id]
                  const max = Number(it.quantidade_entregavel ?? 0)
                  const ja = Number(it.quantidade_recebida ?? 0)
                  return (
                    <tr key={it.id}>
                      <td className="px-4 py-2">
                        <p className="font-medium text-stone-800">{it.produto_nome}</p>
                        {it.apresentacao && <p className="text-xs text-stone-400">{it.apresentacao}</p>}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{max} {it.unidade_medida}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-stone-500">{ja} {it.unidade_medida}</td>
                      {!somenteLeitura && l && (
                        <>
                          <td className="px-4 py-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={l.quantidade}
                              onChange={e => setLinhas(prev => ({
                                ...prev,
                                [it.id]: { ...prev[it.id], quantidade: e.target.value },
                              }))}
                              className="w-24 px-2 py-1 text-sm text-right border border-stone-300 rounded-lg"
                            />
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="date"
                              value={l.validade}
                              onChange={e => setLinhas(prev => ({
                                ...prev,
                                [it.id]: { ...prev[it.id], validade: e.target.value },
                              }))}
                              className="px-2 py-1 text-sm border border-stone-300 rounded-lg"
                            />
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {!somenteLeitura && envio.status === 'em_entrega' && (
        <FormActionsBar hint="Informe a quantidade recebida de cada item (até o limite do pedido).">
          <Button
            className="w-full justify-center sm:w-auto"
            icon={<PackageCheck size={15}/>}
            onClick={confirmarRecebimento}
            loading={salvando}
          >
            Confirmar recebimento
          </Button>
        </FormActionsBar>
      )}
    </div>
  )
}
