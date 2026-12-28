/**
 * Página: Movimentacao.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, PackageCheck, Printer, Scale } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Movimentacao, OrganizacaoDocente, OrganizacaoPeriodo, Periodo, Solicitacao } from '../types'
import OrganizacaoDocentesLista from '../components/movimentacao/OrganizacaoDocentesLista'
import OrganizacaoItensPainel from '../components/movimentacao/OrganizacaoItensPainel'
import AvisosAulaSection from '../components/movimentacao/AvisosAulaSection'
import {
  Card, EmptyState, LoadingSpinner, Alert, Tabs, FormActionsBar, Button, Select,
} from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { agruparHistoricoMovimentacoes } from '../utils/movimentacaoLayout'

const STATUS_DOCENTE = ['enviada', 'em_analise', 'aprovada']

const COORD_MOV_TABS = [
  { key: 'operacao', label: 'Operação' },
  { key: 'minhas', label: 'Minhas' },
]

type FaseCozinha = 'separar' | 'baixa'

function linhasOperacao(
  doc: OrganizacaoDocente | null,
  quantidades: Record<string, string>,
) {
  if (!doc) return []
  return doc.itens
    .map(it => ({
      item_id: it.item_id,
      quantidade: Number((quantidades[it.item_id] || '0').replace(',', '.')),
    }))
    .filter(l => !isNaN(l.quantidade) && l.quantidade > 0)
}

function preencherQuantidadesPadrao(
  doc: OrganizacaoDocente | null,
  fase: FaseCozinha,
): Record<string, string> {
  const q: Record<string, string> = {}
  if (!doc) return q
  for (const it of doc.itens) {
    const saldo = fase === 'separar'
      ? Math.max(0, it.quantidade_recebida - it.quantidade_separada)
      : Math.max(0, it.quantidade_separada - it.quantidade_baixada)
    if (saldo > 0) q[it.item_id] = String(saldo)
  }
  return q
}

export default function MovimentacaoPage() {
  const { usuario, hasPermission } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const isCoordenacao = usuario?.perfil === 'coordenacao'
  const visaoCoord = searchParams.get('visao') === 'minhas' ? 'minhas' : 'operacao'
  const isModoDocente = usuario?.perfil === 'docente' || (isCoordenacao && visaoCoord === 'minhas')
  const isOperacaoCozinha = !isModoDocente
  const podeOperar = usuario?.perfil === 'cozinha' || usuario?.perfil === 'admin'
  function mudarVisaoCoord(key: string) {
    const params = new URLSearchParams(searchParams)
    if (key === 'minhas') params.set('visao', 'minhas')
    else params.delete('visao')
    setSearchParams(params, { replace: true })
  }

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const [periodos, setPeriodos] = useState<Periodo[]>([])
  const [periodoId, setPeriodoId] = useState<string | null>(null)
  const [organizacao, setOrganizacao] = useState<OrganizacaoPeriodo | null>(null)
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null)
  const [buscaDocente, setBuscaDocente] = useState('')
  const [faseCozinha, setFaseCozinha] = useState<FaseCozinha>('separar')
  const [quantidades, setQuantidades] = useState<Record<string, string>>({})

  const [solicitacoesDocente, setSolicitacoesDocente] = useState<Solicitacao[]>([])
  const [historicoMov, setHistoricoMov] = useState<Movimentacao[]>([])
  const [historicoAberto, setHistoricoAberto] = useState<string | null>(null)

  const carregarOrganizacao = useCallback(async (pid: string) => {
    const params: Record<string, string> = { periodo_id: pid }
    const r = await api.get<OrganizacaoPeriodo>('/estoque/organizacao', { params })
    setOrganizacao(r.data)
    const paramSol = searchParams.get('solicitacao')
    const docentes = r.data.docentes
    const inicial = paramSol && docentes.some(d => d.solicitacao_id === paramSol)
      ? paramSol
      : docentes[0]?.solicitacao_id ?? null
    setSelecionadaId(inicial)
  }, [searchParams])

  const carregarDocente = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const solParams = isCoordenacao && usuario ? { docente_id: usuario.id } : undefined
      const [rSol, rMov] = await Promise.all([
        api.get<Solicitacao[]>('/solicitacoes', { params: solParams }),
        api.get<Movimentacao[]>('/estoque/movimentacoes'),
      ])
      const elegiveis = rSol.data.filter(s => STATUS_DOCENTE.includes(s.status))
      setSolicitacoesDocente(elegiveis)
      setHistoricoMov(rMov.data)

      const paramId = searchParams.get('solicitacao')
      const aprovada = elegiveis.find(s => s.status === 'aprovada' && s.periodo_id)
      const inicial = paramId && elegiveis.some(s => s.id === paramId)
        ? paramId
        : aprovada?.id ?? elegiveis[0]?.id ?? null
      setSelecionadaId(inicial)

      const sol = elegiveis.find(s => s.id === inicial)
      if (sol?.periodo_id) {
        setPeriodoId(sol.periodo_id)
        await carregarOrganizacao(sol.periodo_id)
      } else {
        setOrganizacao(null)
      }
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [searchParams, isCoordenacao, usuario?.id, carregarOrganizacao])

  const carregarOperacao = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const r = await api.get<Periodo[]>('/estoque/organizacao/periodos')
      setPeriodos(r.data)
      const param = searchParams.get('periodo')
      let pid: string | null = periodoId
      if (r.data.length > 0) {
        pid = param && r.data.some(p => p.id === param)
          ? param
          : (periodoId && r.data.some(p => p.id === periodoId) ? periodoId : r.data[0].id)
        setPeriodoId(pid)
        if (param !== pid) {
          const params = new URLSearchParams(searchParams)
          if (pid) params.set('periodo', pid)
          else params.delete('periodo')
          setSearchParams(params, { replace: true })
        }
      }
      if (pid) await carregarOrganizacao(pid)
      else setOrganizacao(null)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [carregarOrganizacao, periodoId, searchParams])

  useEffect(() => {
    if (isModoDocente) carregarDocente()
    else carregarOperacao()
  }, [isModoDocente, carregarDocente, carregarOperacao])

  useEffect(() => {
    if (!isModoDocente && periodoId) {
      carregarOrganizacao(periodoId).catch(e => setError(getErrorMessage(e)))
    }
  }, [periodoId, isModoDocente, carregarOrganizacao])

  const docAtual = useMemo(() => {
    if (!organizacao) return null
    return organizacao.docentes.find(d => d.solicitacao_id === selecionadaId) ?? null
  }, [organizacao, selecionadaId])

  const solDocenteAtual = useMemo(
    () => solicitacoesDocente.find(s => s.id === selecionadaId) ?? null,
    [solicitacoesDocente, selecionadaId],
  )

  useEffect(() => {
    if (!docAtual || !podeOperar || isModoDocente) {
      if (!isOperacaoCozinha) return
      setQuantidades({})
      return
    }
    setQuantidades(preencherQuantidadesPadrao(docAtual, faseCozinha))
  }, [docAtual, faseCozinha, podeOperar, isModoDocente, isOperacaoCozinha])

  async function confirmarSeparacao() {
    if (!docAtual) return
    const itens = linhasOperacao(docAtual, quantidades)
    if (itens.length === 0) {
      setError('Informe quantidades para separação')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.post(`/estoque/separacoes/${docAtual.solicitacao_id}/confirmar`, { itens })
      if (periodoId) await carregarOrganizacao(periodoId)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function registrarBaixa() {
    if (!docAtual) return
    const itens = linhasOperacao(docAtual, quantidades)
    if (itens.length === 0) {
      setError('Informe quantidades para baixa no estoque')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.post(`/estoque/separacoes/${docAtual.solicitacao_id}/registrar-baixa`, { itens })
      if (periodoId) await carregarOrganizacao(periodoId)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const tabsCozinha = [
    { key: 'separar', label: 'Separar (avisar professor)' },
    { key: 'baixa', label: 'Registrar baixa no estoque' },
  ]

  const tituloPagina = isModoDocente
    ? 'Movimentação — lista e avisos'
    : 'Organização da cozinha'

  const subtituloPagina = isModoDocente
    ? 'Veja o que foi recebido para sua lista, registre avisos de aula e acompanhe separações e baixas.'
    : hasPermission(['direcao', 'coordenacao'])
      ? 'Listas por professor após recebimento (total ou parcial). Separação avisa o docente; baixa debita o estoque.'
      : 'Separe itens por professor após o recebimento e registre a baixa quando os produtos saírem do estoque.'

  const gruposHistorico = useMemo(() => agruparHistoricoMovimentacoes(historicoMov), [historicoMov])

  const modoPainel = isModoDocente
    ? 'visualizar' as const
    : faseCozinha === 'separar'
      ? 'separar' as const
      : 'baixa' as const

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">{tituloPagina}</h2>
        <p className="text-sm text-stone-500 mt-0.5">{subtituloPagina}</p>
      </div>

      {isCoordenacao && (
        <Tabs tabs={COORD_MOV_TABS} active={visaoCoord} onChange={mudarVisaoCoord}/>
      )}

      {error && <Alert type="error" message={error}/>}

      {isOperacaoCozinha && podeOperar && (
        <Tabs tabs={tabsCozinha} active={faseCozinha} onChange={k => setFaseCozinha(k as FaseCozinha)}/>
      )}

      <Card className="overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-stone-100 bg-white flex flex-wrap gap-3 items-end">
          {isOperacaoCozinha && (
            <div className="min-w-[12rem] flex-1">
              <label className="text-xs font-semibold text-stone-500 uppercase block mb-1">Período</label>
              <Select
                value={periodoId ?? ''}
                onChange={e => setPeriodoId(e.target.value || null)}
              >
                <option value="">Selecione…</option>
                {periodos.map(p => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </Select>
            </div>
          )}
          {isOperacaoCozinha && (
            <div className="flex-1 min-w-[10rem]">
              <label className="text-xs font-semibold text-stone-500 uppercase block mb-1">Buscar professor</label>
              <input
                type="search"
                value={buscaDocente}
                onChange={e => setBuscaDocente(e.target.value)}
                placeholder="Nome do docente…"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
              />
            </div>
          )}
        </div>

        {loading ? (
          <LoadingSpinner/>
        ) : !organizacao || organizacao.docentes.length === 0 ? (
          <EmptyState message={
            isModoDocente
              ? 'Nenhuma lista com recebimento para exibir. Aguarde o recebimento na cozinha após aprovação da solicitação.'
              : 'Nenhum professor com lista após recebimento neste período.'
          }/>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] min-h-[28rem]">
            <div className="border-b lg:border-b-0 lg:border-r border-stone-100 bg-stone-50/40">
              <div className="px-4 py-2 border-b border-stone-100">
                <p className="text-xs font-semibold text-stone-500 uppercase tracking-wide">
                  {isModoDocente ? 'Minha lista' : 'Professores'}
                </p>
              </div>
              {isModoDocente ? (
                <div className="px-4 py-3 text-sm text-stone-600">
                  {organizacao.periodo_nome}
                  {docAtual && (
                    <p className="text-xs text-stone-400 mt-1">
                      {docAtual.itens.length} itens · recebimento registrado
                    </p>
                  )}
                </div>
              ) : (
                <OrganizacaoDocentesLista
                  docentes={organizacao.docentes}
                  busca={buscaDocente}
                  selecionadaId={selecionadaId}
                  onSelecionar={setSelecionadaId}
                  destaque={faseCozinha}
                />
              )}
            </div>

            <div className="flex flex-col min-h-[24rem]">
              {!docAtual ? (
                <div className="flex-1 flex items-center justify-center p-8 text-sm text-stone-400">
                  Selecione um professor na lista.
                </div>
              ) : (
                <>
                  <div className="px-4 sm:px-6 py-3 border-b border-stone-100 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-stone-900">
                        {isModoDocente ? 'Itens recebidos' : docAtual.docente_nome}
                      </h3>
                      <p className="text-sm text-stone-500 mt-0.5">
                        {organizacao.periodo_nome} · {String(docAtual.mes).padStart(2, '0')}/{docAtual.ano}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      className="text-xs"
                      icon={<Printer size={14}/>}
                      onClick={() => window.print()}
                    >
                      Imprimir tela
                    </Button>
                  </div>

                  <OrganizacaoItensPainel
                    itens={docAtual.itens}
                    modo={modoPainel}
                    quantidades={quantidades}
                    onQuantidadeChange={(id, val) => setQuantidades(prev => ({ ...prev, [id]: val }))}
                  />

                  {podeOperar && faseCozinha === 'separar' && (
                    <FormActionsBar hint="Separação não debita estoque; o professor recebe aviso no sistema.">
                      <Button icon={<PackageCheck size={15}/>} onClick={confirmarSeparacao} loading={saving}>
                        Confirmar separação
                      </Button>
                    </FormActionsBar>
                  )}

                  {podeOperar && faseCozinha === 'baixa' && (
                    <FormActionsBar hint="Informe o que efetivamente saiu do estoque físico (débito FIFO).">
                      <Button icon={<Scale size={15}/>} onClick={registrarBaixa} loading={saving}>
                        Registrar baixa
                      </Button>
                    </FormActionsBar>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Card>

      {isModoDocente && (
        <>
          {solicitacoesDocente.length > 1 && (
            <Card className="px-4 py-3">
              <label className="text-sm font-medium text-stone-700">Solicitação para avisos</label>
              <Select
                className="mt-1"
                value={selecionadaId ?? ''}
                onChange={async e => {
                  const id = e.target.value
                  setSelecionadaId(id)
                  const sol = solicitacoesDocente.find(s => s.id === id)
                  if (sol?.periodo_id) {
                    setPeriodoId(sol.periodo_id)
                    await carregarOrganizacao(sol.periodo_id)
                  }
                }}
              >
                {solicitacoesDocente.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.periodo?.nome ?? `${s.mes}/${s.ano}`} ({s.status})
                  </option>
                ))}
              </Select>
            </Card>
          )}

          <AvisosAulaSection solicitacao={solDocenteAtual}/>

          <Card>
            <div className="px-4 sm:px-6 py-3 border-b border-stone-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-800">Baixas no estoque (transferências)</h3>
              <ArrowLeftRight size={16} className="text-stone-400"/>
            </div>
            {historicoMov.length === 0 ? (
              <EmptyState message="Nenhuma baixa registrada ainda para você."/>
            ) : (
              <div className="divide-y divide-stone-100">
                {gruposHistorico.map(grupo => {
                  const aberto = historicoAberto === grupo.chave
                  return (
                    <div key={grupo.chave}>
                      <button
                        type="button"
                        onClick={() => setHistoricoAberto(aberto ? null : grupo.chave)}
                        className="w-full px-4 sm:px-6 py-3 flex items-center justify-between hover:bg-stone-50 text-left"
                      >
                        <span className="text-sm font-medium text-stone-800 capitalize">{grupo.titulo}</span>
                        <span className="text-xs text-stone-500">{grupo.itens.length} baixas</span>
                      </button>
                      {aberto && (
                        <div className="px-4 sm:px-6 pb-3">
                          <table className="w-full text-sm">
                            <tbody className="divide-y divide-stone-50">
                              {grupo.itens.map(m => (
                                <tr key={m.id}>
                                  <td className="py-2 text-stone-500 whitespace-nowrap w-24">
                                    {new Date(m.criado_em).toLocaleDateString('pt-BR')}
                                  </td>
                                  <td className="py-2 font-medium text-stone-800">{m.produto_nome ?? '—'}</td>
                                  <td className="py-2 text-right tabular-nums text-brand-700 w-28">
                                    {m.quantidade} {m.unidade_medida ?? ''}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
