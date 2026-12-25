/**
 * Página: FornecedorSolicitacaoDetalhe.
 */
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Save, Send, Truck, Printer } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { SolicitacaoFornecedor } from '../types'
import { Card, LoadingSpinner, Alert, Button, StatusEnvioBadge, FormActionsBar, Modal } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { exportarListaInsumosFornecedor, geradorFromUsuario } from '../utils/listaInsumosPdf'
import EnvioTimeline from '../components/EnvioTimeline'
import { podeEditarCotacaoFornecedor, totalPrecoEnvio } from '../utils/envioFlow'
import {
  formatMoedaDisplay,
  formatMoedaFromNumber,
  formatMoedaInput,
  parseMoedaInput,
} from '../utils/masks'

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

interface LinhaEstado {
  pode_entregar: boolean | null
  quantidade_entregavel: string
  preco_unitario: string
  observacao: string
}

function calcPrecoTotal(l: LinhaEstado): number | null {
  if (!l.preco_unitario) return null
  const qtd = parseFloat(l.quantidade_entregavel.replace(',', '.'))
  const preco = parseMoedaInput(l.preco_unitario)
  if (isNaN(qtd) || preco == null) return null
  return qtd * preco
}

function linhaFromItem(it: SolicitacaoFornecedor['itens'][number]): LinhaEstado {
  return {
    pode_entregar: it.pode_entregar ?? null,
    quantidade_entregavel: it.quantidade_entregavel != null
      ? String(Number(it.quantidade_entregavel))
      : String(Number(it.quantidade_solicitada ?? 0)),
    preco_unitario: it.preco_unitario != null ? formatMoedaFromNumber(Number(it.preco_unitario)) : '',
    observacao: it.observacao ?? '',
  }
}

function linhasIguais(a: LinhaEstado, b: LinhaEstado): boolean {
  return a.quantidade_entregavel === b.quantidade_entregavel
    && a.preco_unitario === b.preco_unitario
    && (a.observacao || '') === (b.observacao || '')
}

function estadoAlterado(env: SolicitacaoFornecedor, estado: Record<string, LinhaEstado>): boolean {
  return env.itens.some(it => {
    const atual = estado[it.id]
    if (!atual) return true
    return !linhasIguais(linhaFromItem(it), atual)
  })
}

function handleArrowNavPreco(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  const allInputs = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[data-preco-fornecedor]:not(:disabled)'),
  )
  const i = allInputs.indexOf(e.currentTarget)
  const next = allInputs[e.key === 'ArrowDown' ? i + 1 : i - 1]
  if (next) {
    next.focus()
    next.select()
  }
}

export default function FornecedorSolicitacaoDetalhe() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { usuario } = useAuth()
  const geradorPdf = geradorFromUsuario(usuario)
  const [envio, setEnvio] = useState<SolicitacaoFornecedor | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [estado, setEstado] = useState<Record<string, LinhaEstado>>({})
  const [enviandoCotacao, setEnviandoCotacao] = useState(false)
  const [confirmandoEntrega, setConfirmandoEntrega] = useState(false)
  const [modalPreparacao, setModalPreparacao] = useState(false)
  const [dataPrevista, setDataPrevista] = useState(() => new Date().toISOString().slice(0, 10))
  const [salvando, setSalvando] = useState(false)

  function hidratar(env: SolicitacaoFornecedor) {
    const e: Record<string, LinhaEstado> = {}
    for (const it of env.itens) {
      e[it.id] = linhaFromItem(it)
    }
    setEstado(e)
  }

  useEffect(() => {
    if (!id) return
    api.get(`/fornecedor/solicitacoes/${id}`)
      .then(r => { setEnvio(r.data); hidratar(r.data) })
      .catch(e => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [id])

  function set(itemId: string, patch: Partial<LinhaEstado>) {
    setEstado(prev => ({ ...prev, [itemId]: { ...prev[itemId], ...patch } }))
  }

  async function salvarTodos() {
    if (!envio) return
    setSalvando(true)
    setError('')
    try {
      let ultimo: SolicitacaoFornecedor | null = null
      for (const it of envio.itens) {
        const l = estado[it.id]
        const temPreco = l.preco_unitario && parseMoedaInput(l.preco_unitario) != null
        const r = await api.put(`/fornecedor/itens/${it.id}`, {
          pode_entregar: temPreco,
          quantidade_entregavel: temPreco ? Number(l.quantidade_entregavel) : 0,
          preco_unitario: temPreco ? parseMoedaInput(l.preco_unitario) : null,
          observacao: l.observacao || null,
        })
        ultimo = r.data
      }
      if (ultimo) {
        setEnvio(ultimo)
        hidratar(ultimo)
      }
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSalvando(false)
    }
  }

  async function enviarCotacao() {
    if (!id) return
    setEnviandoCotacao(true); setError('')
    try {
      const r = await api.post(`/fornecedor/solicitacoes/${id}/enviar-cotacao`)
      setEnvio(r.data)
      hidratar(r.data)
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setEnviandoCotacao(false) }
  }

  async function encerrarPreparacao() {
    if (!id || !dataPrevista) return
    setConfirmandoEntrega(true); setError('')
    try {
      const r = await api.post(`/fornecedor/solicitacoes/${id}/confirmar-entrega`, {
        data_prevista_entrega: dataPrevista,
      })
      setEnvio(r.data)
      hidratar(r.data)
      setModalPreparacao(false)
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setConfirmandoEntrega(false) }
  }

  const alteracoesPendentes = useMemo(
    () => (envio ? estadoAlterado(envio, estado) : false),
    [envio, estado],
  )

  if (loading) return <div className="flex flex-col gap-4"><Card><LoadingSpinner/></Card></div>
  if (error && !envio) return <Alert type="error" message={error}/>
  if (!envio) return <Alert type="error" message="Pedido não encontrado"/>

  const podeEditar = podeEditarCotacaoFornecedor(envio.status)
  const todosRespondidos = envio.itens.every(it => {
    const l = estado[it.id]
    return l?.preco_unitario && parseMoedaInput(l.preco_unitario) != null
  })
  const podeEnviarCotacao = podeEditar && todosRespondidos && !alteracoesPendentes
  const podeEncerrarPreparacao = envio.status === 'aprovada'
  const hojeIso = new Date().toISOString().slice(0, 10)
  const totalPedido = totalPrecoEnvio(envio)

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <div className="px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/fornecedor/solicitacoes')} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600">
              <ArrowLeft size={18}/>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-stone-900">
                {envio.tipo_envio === 'consolidado'
                  ? `Pedido — ${envio.periodo_nome ?? 'Período'}`
                  : `Pedido — ${envio.mes ? `${MESES[envio.mes - 1]} ${envio.ano}` : ''}`}
              </h1>
              <p className="text-sm text-stone-500 mt-0.5">
                {envio.tipo_envio === 'consolidado'
                  ? 'Pedido consolidado de todos os docentes'
                  : envio.docente_nome ? `Docente: ${envio.docente_nome}` : ''}
                {' · '}{envio.total_itens} itens
                {totalPedido != null && (
                  <>
                    {' · '}
                    <span className="font-semibold text-brand-700 tabular-nums">
                      Total: {formatMoedaDisplay(totalPedido)}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusEnvioBadge status={envio.status}/>
            {envio.itens.length > 0 && (
              <Button
                variant="secondary"
                icon={<Printer size={15}/>}
                onClick={() => exportarListaInsumosFornecedor(envio, geradorPdf)}
              >
                Imprimir
              </Button>
            )}
            {podeEditar && (
              <Button
                icon={<Send size={15}/>}
                onClick={enviarCotacao}
                loading={enviandoCotacao}
                disabled={!podeEnviarCotacao}
              >
                Enviar cotação
              </Button>
            )}
            {podeEncerrarPreparacao && (
              <Button icon={<Truck size={15}/>} onClick={() => setModalPreparacao(true)}>
                Encerrar preparação
              </Button>
            )}
          </div>
        </div>
      </Card>

      {error && <Alert type="error" message={error}/>}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)] gap-5">
        <Card className="min-w-0">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-stone-700">Andamento</h2>
          </div>
          <div className="p-4">
            <EnvioTimeline envio={envio}/>
          </div>
        </Card>

        <Card className="min-w-0">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-stone-700">
              {podeEditar ? 'Itens do pedido — informe preços' : 'Itens do pedido'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-left">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-24 text-right">Qtd. solicitada</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-28 text-center">Entrega</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-28">Qtd. entregável</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-32">Preço unit.</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-40 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {envio.itens.map(it => {
                  const l = estado[it.id]
                  if (!l) return null
                  const precoTotal = calcPrecoTotal(l)
                  const entrega = l.preco_unitario
                    ? <span className="text-xs font-medium text-emerald-600">Sim</span>
                    : it.pode_entregar === false
                      ? <span className="text-xs font-medium text-red-600">Não</span>
                      : <span className="text-xs text-stone-400">—</span>
                  return (
                    <tr key={it.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-1">
                        <p className="font-medium text-stone-800">{it.produto_nome}</p>
                        {it.apresentacao && <p className="text-xs text-stone-400">{it.apresentacao}</p>}
                        {!podeEditar && it.quantidade_recebida != null && (
                          <p className="text-xs text-emerald-600 mt-0.5">
                            Recebido: {Number(it.quantidade_recebida)} {it.unidade_medida}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-1 text-right tabular-nums text-stone-600">
                        {Number(it.quantidade_solicitada ?? 0)} {it.unidade_medida}
                      </td>
                      <td className="px-4 py-1 text-center">{entrega}</td>
                      <td className="px-4 py-1">
                        {podeEditar ? (
                          <input type="text" inputMode="decimal"
                            value={l.quantidade_entregavel}
                            onChange={e => set(it.id, { quantidade_entregavel: e.target.value })}
                            className="w-full px-2 py-1 text-sm text-right border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500"/>
                        ) : (
                          <span className="tabular-nums text-stone-600">{l.quantidade_entregavel} {it.unidade_medida}</span>
                        )}
                      </td>
                      <td className="px-4 py-1">
                        {podeEditar ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            data-preco-fornecedor
                            value={l.preco_unitario}
                            onChange={e => set(it.id, { preco_unitario: formatMoedaInput(e.target.value) })}
                            onKeyDown={handleArrowNavPreco}
                            placeholder="0,00"
                            className="w-full px-2 py-1 text-sm text-right border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500"
                          />
                        ) : (
                          <span className="tabular-nums text-stone-700">
                            {l.preco_unitario || '—'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-1 text-right tabular-nums font-semibold text-emerald-700">
                        {precoTotal != null ? formatMoedaDisplay(precoTotal) : (it.preco_total != null ? formatMoedaDisplay(Number(it.preco_total)) : '—')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              {envio.itens.length > 0 && (
                <tfoot>
                  <tr className="bg-stone-50 border-t border-stone-200">
                    <td colSpan={5} className="px-4 py-2 text-right text-xs font-semibold text-stone-500 uppercase tracking-normal">
                      Total do pedido
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-brand-700 tabular-nums">
                      {(() => {
                        if (podeEditar) {
                          const live = envio.itens.reduce((acc, it) => {
                            const t = calcPrecoTotal(estado[it.id])
                            return t != null ? acc + t : acc
                          }, 0)
                          return live > 0 ? formatMoedaDisplay(live) : '—'
                        }
                        return totalPedido != null ? formatMoedaDisplay(totalPedido) : '—'
                      })()}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      </div>

      {(podeEditar || podeEncerrarPreparacao) && (
        <FormActionsBar
          hint={podeEditar
            ? alteracoesPendentes
              ? 'Salve as alterações antes de enviar a cotação para a direção.'
              : !todosRespondidos
                ? 'Preencha o preço de todos os itens e salve antes de enviar a cotação.'
                : 'Revise os valores e envie a cotação para análise da direção.'
            : 'Informe a data prevista de entrega ao encerrar a preparação.'}
        >
          {podeEditar && (
            <Button className="w-full justify-center sm:w-auto" icon={<Save size={15}/>} onClick={salvarTodos} loading={salvando}>
              Salvar
            </Button>
          )}
          {podeEditar && (
            <Button
              className="w-full justify-center sm:w-auto"
              icon={<Send size={15}/>}
              onClick={enviarCotacao}
              loading={enviandoCotacao}
              disabled={!podeEnviarCotacao}
            >
              Enviar cotação
            </Button>
          )}
          {podeEncerrarPreparacao && (
            <Button className="w-full justify-center sm:w-auto" icon={<Truck size={15}/>} onClick={() => setModalPreparacao(true)}>
              Encerrar preparação
            </Button>
          )}
        </FormActionsBar>
      )}

      <Modal
        open={modalPreparacao}
        onClose={() => !confirmandoEntrega && setModalPreparacao(false)}
        title="Encerrar preparação"
        size="sm"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setModalPreparacao(false)} disabled={confirmandoEntrega}>
              Cancelar
            </Button>
            <Button
              icon={<Truck size={15}/>}
              onClick={encerrarPreparacao}
              loading={confirmandoEntrega}
              disabled={!dataPrevista || dataPrevista < hojeIso}
            >
              Confirmar e ir para entrega
            </Button>
          </>
        )}
      >
        <p className="text-sm text-stone-600 mb-4">
          Ao encerrar a preparação, informe a data prevista para entrega dos produtos na unidade.
        </p>
        <label className="block text-sm font-medium text-stone-700 mb-1.5">
          Data prevista de entrega
        </label>
        <input
          type="date"
          min={hojeIso}
          value={dataPrevista}
          onChange={e => setDataPrevista(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500"
        />
      </Modal>
    </div>
  )
}
