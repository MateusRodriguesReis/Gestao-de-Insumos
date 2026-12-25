/**
 * Página: FornecedorSolicitacoes.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, Truck, Printer } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { SolicitacaoFornecedor } from '../types'
import { Card, CardHeader, EmptyState, LoadingSpinner, Alert, StatusEnvioBadge, Tabs } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { exportarListaInsumosFornecedor, geradorFromUsuario } from '../utils/listaInsumosPdf'
import { filtrarEnviosFornecedor, totalPrecoEnvio, type AbaFornecedor } from '../utils/envioFlow'
import { formatMoedaDisplay } from '../utils/masks'

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

const ABAS: { key: AbaFornecedor; label: string }[] = [
  { key: 'pendentes', label: 'Pendentes' },
  { key: 'andamento', label: 'Em andamento' },
  { key: 'concluidos', label: 'Concluídos' },
]

function labelPeriodo(e: SolicitacaoFornecedor) {
  if (e.tipo_envio === 'consolidado') return e.periodo_nome ?? 'Pedido consolidado'
  return e.mes ? `${MESES[e.mes - 1]} ${e.ano}` : '—'
}

export default function FornecedorSolicitacoes() {
  const navigate = useNavigate()
  const { usuario } = useAuth()
  const geradorPdf = geradorFromUsuario(usuario)
  const [envios, setEnvios] = useState<SolicitacaoFornecedor[]>([])
  const [aba, setAba] = useState<AbaFornecedor>('pendentes')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/fornecedor/solicitacoes')
      .then(r => setEnvios(r.data))
      .catch(e => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [])

  const filtrados = useMemo(() => filtrarEnviosFornecedor(envios, aba), [envios, aba])

  const contagens = useMemo(() => ({
    pendentes: filtrarEnviosFornecedor(envios, 'pendentes').length,
    andamento: filtrarEnviosFornecedor(envios, 'andamento').length,
    concluidos: filtrarEnviosFornecedor(envios, 'concluidos').length,
  }), [envios])

  const tabs = ABAS.map(a => ({
    ...a,
    label: `${a.label} (${contagens[a.key]})`,
  }))

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold text-stone-900">Pedidos recebidos</h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Acompanhe cada etapa — da cotação até a entrega na cozinha
        </p>
      </div>

      <Tabs tabs={tabs} active={aba} onChange={k => setAba(k as AbaFornecedor)}/>

      <Card>
        <CardHeader title={`${tabs.find(t => t.key === aba)?.label ?? 'Pedidos'}`}/>
        {error && <div className="px-6 pt-4"><Alert type="error" message={error}/></div>}
        {loading ? <LoadingSpinner/> : filtrados.length === 0 ? (
          <EmptyState message={
            aba === 'pendentes'
              ? 'Nenhum pedido aguardando sua resposta.'
              : aba === 'andamento'
                ? 'Nenhum pedido em andamento no momento.'
                : 'Nenhum pedido concluído ainda.'
          }/>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left bg-stone-50">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Período</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Recebido em</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-center">Itens</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right whitespace-nowrap">Valor total</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Situação</th>
                  <th className="px-4 py-1"/>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {filtrados.map((e, idx) => {
                  const data = new Date(e.criado_em).toLocaleDateString('pt-BR')
                  const total = totalPrecoEnvio(e)
                  return (
                    <tr key={e.id} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'} hover:bg-stone-50 cursor-pointer`}
                      onClick={() => navigate(`/fornecedor/solicitacoes/${e.id}`)}>
                      <td className="px-4 py-1 font-medium text-stone-900">
                        <span className="flex items-center gap-2">
                          <Truck size={15} className="text-brand-500"/>
                          {labelPeriodo(e)}
                        </span>
                        {e.tipo_envio !== 'consolidado' && e.docente_nome && (
                          <span className="block text-xs text-stone-400 font-normal mt-0.5">{e.docente_nome}</span>
                        )}
                      </td>
                      <td className="px-4 py-1 text-stone-500">{data}</td>
                      <td className="px-4 py-1 text-center text-stone-600 tabular-nums">{e.total_itens}</td>
                      <td className="px-4 py-1 text-right tabular-nums font-semibold text-brand-700">
                        {total != null ? formatMoedaDisplay(total) : <span className="text-stone-300 font-normal">—</span>}
                      </td>
                      <td className="px-4 py-1">
                        <StatusEnvioBadge status={e.status}/>
                      </td>
                      <td className="px-4 py-1 text-right">
                        {e.itens.length > 0 && (
                          <button
                            onClick={ev => { ev.stopPropagation(); exportarListaInsumosFornecedor(e, geradorPdf) }}
                            className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700"
                            title="Imprimir lista"
                          >
                            <Printer size={15}/>
                          </button>
                        )}
                        <button onClick={ev => { ev.stopPropagation(); navigate(`/fornecedor/solicitacoes/${e.id}`) }}
                          className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-blue-600" title="Ver detalhes">
                          <Eye size={15}/>
                        </button>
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
