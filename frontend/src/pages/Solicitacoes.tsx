/**
 * Página: Solicitacoes.
 */
import { useEffect, useState, useMemo, Fragment } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle, XCircle, Eye, Trash2, Pencil, Plus, Search, Send, Truck,
  ArrowLeft, DollarSign, Lightbulb, ChevronRight, Printer, Undo2,
} from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Solicitacao, Produto, Fornecedor, SolicitacaoFornecedor, Periodo, Consolidado, ItemSolicitacao, OpcaoProduto } from '../types'
import {
  Button, Card, CardHeader, Select, Modal, EmptyState, LoadingSpinner,
  StatusSolicitacaoBadge, Tabs, Input, Alert, ConfirmDialog, AlertDialog, Pagination, Badge, StatusEnvioBadge, TableScrollHint,
} from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { groupConsolidadoPorCategoria, groupItensSolicitacaoPorCategoria } from '../utils/groupByCategoria'
import { descricaoPeriodo, labelPeriodoSolicitacao, referenciaDataSolicitacao } from '../utils/periodoLabel'
import EnvioTimeline from '../components/EnvioTimeline'
import { statusInCotacao, totalPrecoEnvio, itemPrecoTotal, type AbaCotacao } from '../utils/envioFlow'
import { formatMoedaDisplay } from '../utils/masks'
import { ItemObservacaoModal, ObservacaoBotao } from '../components/ItemObservacaoModal'
import { TabelaItensForaCatalogo } from '../components/TabelaItensForaCatalogo'
import { ProdutoInsumoCelula } from '../components/ProdutoInsumoCelula'
import { parseDecimalInput } from '../utils/masks'
import { totaisPorUnidade } from '../utils/totaisPorUnidade'
import { exportarListaInsumosConsolidado, exportarListaInsumosCotacao, exportarListaInsumosSolicitacao, geradorFromUsuario, podeImprimirListaInsumos } from '../utils/listaInsumosPdf'

const MESES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

const COORD_VISAO_TABS = [
  { key: 'docentes', label: 'Dos docentes' },
  { key: 'minhas', label: 'Minhas' },
]

function itensProvisoriosPendentes(sol: Solicitacao) {
  return sol.itens.filter(i => i.sugerido && i.sugestao_status === 'pendente')
}

function tabFromSearch(search: string): string {
  const t = new URLSearchParams(search).get('tab')
  if (t === 'pedidos' || t === 'totais') return 'totais'
  if (t === 'cotacoes' || t === 'precos') return 'precos'
  return 'solicitacoes'
}

function tabToSearchParam(tab: string): string | null {
  if (tab === 'totais') return 'pedidos'
  if (tab === 'precos') return 'cotacoes'
  return null
}

export default function Solicitacoes() {
  const { usuario, canWrite, canAprovarSolicitacaoDocente, canGerenciarProvisorios, hasPermission } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isDocente = usuario?.perfil === 'docente'
  const isAdmin = usuario?.perfil === 'admin'
  const isCoordenacao = usuario?.perfil === 'coordenacao'
  const visaoCoord: 'minhas' | 'docentes' = searchParams.get('visao') === 'minhas' ? 'minhas' : 'docentes'
  const mostrarVisaoPessoal = isDocente || (isCoordenacao && visaoCoord === 'minhas')
  const mostrarVisaoGerencial = !isDocente && (!isCoordenacao || visaoCoord === 'docentes')
  const canVerCotacoes = hasPermission(['direcao', 'coordenacao', 'admin'])

  function podeAprovarSolicitacao(s: Solicitacao) {
    if (!canAprovarSolicitacaoDocente) return false
    if (canWrite) return true
    return s.docente?.perfil === 'docente'
  }

  const geradorPdf = geradorFromUsuario(usuario)

  function mudarVisaoCoord(key: string) {
    const params = new URLSearchParams(searchParams)
    if (key === 'minhas') {
      params.set('visao', 'minhas')
      params.delete('tab')
    } else {
      params.delete('visao')
    }
    setSearchParams(params, { replace: true })
  }

  // ── estado comum ────────────────────────────────────────────────────────────
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([])
  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState('')

  // ── estado docente ──────────────────────────────────────────────────────────
  const [pagina,     setPagina]     = useState(1)
  const [porPagina,  setPorPagina]  = useState(10)
  const [enviarSol,  setEnviarSol]  = useState<Solicitacao | null>(null)
  const [excluirSol, setExcluirSol] = useState<Solicitacao | null>(null)
  const [confirmarStatus, setConfirmarStatus] = useState<{ sol: Solicitacao; status: 'aprovada' | 'rejeitada' } | null>(null)
  const [desfazerStatus, setDesfazerStatus] = useState<Solicitacao | null>(null)

  // ── estado admin / coord ────────────────────────────────────────────────────
  const [periodos,       setPeriodos]       = useState<Periodo[]>([])
  const [loadingPeriodos,setLoadingPeriodos]= useState(true)
  const [periodoSel,     setPeriodoSel]     = useState<Periodo | null>(null)
  const [statusFiltro,   setStatusFiltro]   = useState('')
  const [tab,            setTab]            = useState(() => tabFromSearch(searchParams.toString()))
  const [categorias,     setCategorias]     = useState<{id:string;nome:string}[]>([])
  const [aprovarItem,    setAprovarItem]    = useState<{solId:string; item: ItemSolicitacao} | null>(null)
  const [editarProv,     setEditarProv]     = useState<{solId:string; item: ItemSolicitacao} | null>(null)
  const [aprovarNome,    setAprovarNome]    = useState('')
  const [aprovarUnidadeId, setAprovarUnidadeId] = useState('')
  const [aprovarApresentacaoId, setAprovarApresentacaoId] = useState('')
  const [editNome,       setEditNome]       = useState('')
  const [editQtd,        setEditQtd]        = useState('')
  const [editUnidadeId,  setEditUnidadeId]  = useState('')
  const [editApresentacaoId, setEditApresentacaoId] = useState('')
  const [editCatId,      setEditCatId]      = useState('')
  const [editObs,        setEditObs]        = useState('')
  const [salvandoProv,   setSalvandoProv]   = useState(false)
  const [opcoesUnid,     setOpcoesUnid]     = useState<OpcaoProduto[]>([])
  const [opcoesApres,    setOpcoesApres]    = useState<OpcaoProduto[]>([])
  const [buscaProduto,   setBuscaProduto]   = useState('')
  const [produtos,       setProdutos]       = useState<Produto[]>([])
  const [criarNovo,      setCriarNovo]      = useState(false)
  const [criarNovoCatId, setCriarNovoCatId] = useState('')
  const [detalheSol,     setDetalheSol]     = useState<Solicitacao | null>(null)

  // ── cotações pendentes ───────────────────────────────────────────────────────
  const [cotacoes,       setCotacoes]       = useState<SolicitacaoFornecedor[]>([])
  const [abaCotacao,     setAbaCotacao]     = useState<AbaCotacao>('pendentes')
  const [loadingCot,     setLoadingCot]     = useState(false)
  const [rejeitarCot,    setRejeitarCot]    = useState<SolicitacaoFornecedor | null>(null)
  const [obsRejeicao,    setObsRejeicao]    = useState('')
  const [acaoCot,        setAcaoCot]        = useState(false)

  // ── envio a fornecedores (consolidado por período) ───────────────────────────
  const [fornModalAberto, setFornModalAberto] = useState(false)
  const [consolidado, setConsolidado]       = useState<Consolidado | null>(null)
  const [loadingConsolidado, setLoadingConsolidado] = useState(false)
  const [expandido, setExpandido]             = useState<string | null>(null)
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [envios,       setEnvios]       = useState<SolicitacaoFornecedor[]>([])
  const [selForn,      setSelForn]      = useState<Set<string>>(new Set())
  const [loadingForn,  setLoadingForn]  = useState(false)
  const [enviandoForn, setEnviandoForn] = useState(false)
  const [fornError,    setFornError]    = useState('')
  const [apiStale,     setApiStale]     = useState(false)
  const [obsModalSol, setObsModalSol] = useState<{ nome: string; texto: string } | null>(null)
  const [alertDlg, setAlertDlg] = useState<{ title: string; description?: string; variant?: 'error' | 'warning' } | null>(null)

  function notify(title: string, description?: string, variant: 'error' | 'warning' = 'error') {
    setAlertDlg({ title, description, variant })
  }

  // ── paginação ───────────────────────────────────────────────────────────────
  const paginados = useMemo(() => {
    const inicio = (pagina - 1) * porPagina
    return solicitacoes.slice(inicio, inicio + porPagina)
  }, [solicitacoes, pagina, porPagina])

  const pendentesFornModal = consolidado?.tem_provisorios_pendentes ?? false

  const consolidadoPorCategoria = useMemo(
    () => groupConsolidadoPorCategoria(consolidado?.itens ?? []),
    [consolidado?.itens],
  )

  const detalhePorCategoria = useMemo(
    () => groupItensSolicitacaoPorCategoria(detalheSol?.itens ?? []),
    [detalheSol?.itens],
  )

  useEffect(() => {
    if (mostrarVisaoPessoal) return
    setTab(tabFromSearch(searchParams.toString()))
    setError('')
  }, [searchParams, mostrarVisaoPessoal])

  function handleTabChange(key: string) {
    setTab(key)
    setError('')
    const param = tabToSearchParam(key)
    if (param) setSearchParams({ tab: param }, { replace: true })
    else setSearchParams({}, { replace: true })
  }

  // ── carregamento minhas solicitações (docente / coord) ─────────────────────
  function loadMinhasSolicitacoes() {
    setLoading(true)
    const params = isCoordenacao && usuario ? { docente_id: usuario.id } : undefined
    api.get('/solicitacoes', { params })
      .then(r => { setSolicitacoes(r.data); setPagina(1) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  function loadSolicitacoesPeriodo(periodoId: string) {
    setLoading(true)
    setError('')
    api.get('/solicitacoes', { params: { periodo_id: periodoId, status: statusFiltro || undefined } })
      .then(r => { setSolicitacoes(r.data); setPagina(1) })
      .catch(e => { setSolicitacoes([]); setError(getErrorMessage(e)) })
      .finally(() => setLoading(false))
  }

  function loadPeriodos() {
    setLoadingPeriodos(true)
    api.get('/periodos')
      .then(r => setPeriodos(r.data))
      .catch(() => {})
      .finally(() => setLoadingPeriodos(false))
  }

  useEffect(() => {
    if (mostrarVisaoPessoal) loadMinhasSolicitacoes()
    else if (mostrarVisaoGerencial) loadPeriodos()
  }, [mostrarVisaoPessoal, mostrarVisaoGerencial, usuario?.id])

  useEffect(() => {
    if (mostrarVisaoPessoal) return
    api.get('/health')
      .then(r => {
        const features: string[] = r.data?.features ?? []
        setApiStale(!features.includes('consolidado'))
      })
      .catch(() => setApiStale(true))
  }, [mostrarVisaoPessoal])

  useEffect(() => {
    if (!mostrarVisaoGerencial || !periodoSel) return
    loadSolicitacoesPeriodo(periodoSel.id)
  }, [periodoSel, statusFiltro, mostrarVisaoGerencial])

  function loadConsolidado(periodoId: string) {
    setLoadingConsolidado(true)
    setError('')
    api.get(`/periodos/${periodoId}/consolidado`)
      .then(r => setConsolidado(r.data))
      .catch(e => { setConsolidado(null); setError(getErrorMessage(e)) })
      .finally(() => setLoadingConsolidado(false))
  }

  useEffect(() => {
    if (tab !== 'totais' || !periodoSel || !mostrarVisaoGerencial) return
    loadConsolidado(periodoSel.id)
  }, [tab, periodoSel, mostrarVisaoGerencial])

  function loadCotacoes(aba: AbaCotacao = abaCotacao) {
    setLoadingCot(true)
    api.get('/cotacoes/envios', { params: { status_in: statusInCotacao(aba) } })
      .then(r => setCotacoes(r.data))
      .catch(() => setCotacoes([]))
      .finally(() => setLoadingCot(false))
  }

  useEffect(() => {
    if (tab !== 'precos' || !canVerCotacoes || !mostrarVisaoGerencial) return
    loadCotacoes(abaCotacao)
  }, [tab, canVerCotacoes, mostrarVisaoGerencial, abaCotacao])

  useEffect(() => {
    if (mostrarVisaoPessoal) return
    Promise.all([
      api.get('/unidades'),
      api.get('/apresentacoes'),
      api.get('/categorias'),
    ]).then(([rUnid, rApres, rCat]) => {
      setOpcoesUnid(rUnid.data)
      setOpcoesApres(rApres.data)
      setCategorias(rCat.data)
    }).catch(() => {})
  }, [mostrarVisaoGerencial])

  useEffect(() => {
    if (!aprovarItem) return
    setBuscaProduto(''); setProdutos([]); setCriarNovo(false)
    const it = aprovarItem.item
    setCriarNovoCatId(it.categoria_id ?? '')
    setAprovarNome(it.produto_nome ?? it.produto?.nome ?? '')
    setAprovarUnidadeId(it.unidade_medida_id ?? opcoesUnid[0]?.id ?? '')
    setAprovarApresentacaoId(it.apresentacao_id ?? '')
  }, [aprovarItem, opcoesUnid])

  useEffect(() => {
    if (!buscaProduto.trim()) { setProdutos([]); return }
    const t = setTimeout(() => {
      api.get('/produtos', { params: { busca: buscaProduto, apenas_ativos: true } })
        .then(r => setProdutos(r.data))
        .catch(() => {})
    }, 300)
    return () => clearTimeout(t)
  }, [buscaProduto])

  // ── ações ───────────────────────────────────────────────────────────────────
  async function confirmarEnvio() {
    if (!enviarSol) return
    setError('')
    try {
      await api.put(`/solicitacoes/${enviarSol.id}/status`, null, { params: { status: 'enviada' } })
      loadMinhasSolicitacoes()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setEnviarSol(null) }
  }

  async function confirmarExclusao() {
    if (!excluirSol) return
    try {
      await api.delete(`/solicitacoes/${excluirSol.id}`)
      if (mostrarVisaoPessoal) loadMinhasSolicitacoes()
      else if (periodoSel) loadSolicitacoesPeriodo(periodoSel.id)
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setExcluirSol(null) }
  }

  async function atualizarStatus(sol: Solicitacao, status: string) {
    try {
      await api.put(`/solicitacoes/${sol.id}/status`, null, { params: { status } })
      if (periodoSel) {
        loadSolicitacoesPeriodo(periodoSel.id)
        if (tab === 'totais') loadConsolidado(periodoSel.id)
      }
    } catch (e) { notify('Erro ao atualizar status', getErrorMessage(e)) }
  }

  async function confirmarDesfazerStatus() {
    if (!desfazerStatus) return
    try {
      await atualizarStatus(desfazerStatus, 'em_analise')
    } finally {
      setDesfazerStatus(null)
    }
  }

  async function aprovarItemSugestao() {
    if (!aprovarItem) return
    try {
      if (criarNovo) {
        if (!criarNovoCatId) return notify('Categoria obrigatória', 'Selecione uma categoria para o novo produto', 'warning')
        if (!aprovarUnidadeId) return notify('Unidade obrigatória', 'Selecione a unidade de medida', 'warning')
        await api.put(`/solicitacoes/${aprovarItem.solId}/itens/${aprovarItem.item.id}/aprovar-sugestao`, {
          criar_produto: true,
          nome: aprovarNome.trim() || aprovarItem.item.produto_nome,
          categoria_id: criarNovoCatId,
          unidade_medida_id: aprovarUnidadeId,
          apresentacao_id: aprovarApresentacaoId || null,
        })
      } else {
        const produtoId = produtos.length === 1 ? produtos[0].id : buscaProduto
        if (!produtoId) return notify('Produto obrigatório', 'Selecione um produto ou ative "Criar novo"', 'warning')
        await api.put(`/solicitacoes/${aprovarItem.solId}/itens/${aprovarItem.item.id}/aprovar-sugestao`, {
          produto_id: produtoId,
        })
      }
      setAprovarItem(null)
      if (periodoSel) {
        loadSolicitacoesPeriodo(periodoSel.id)
        if (tab === 'totais') loadConsolidado(periodoSel.id)
      }
      if (detalheSol) {
        const r = await api.get(`/solicitacoes/${detalheSol.id}`)
        setDetalheSol(r.data)
      }
    } catch (e) { notify('Erro ao aprovar item', getErrorMessage(e)) }
  }

  function resolveUnidadeIdFromItem(item: ItemSolicitacao): string {
    if (item.unidade_medida_id) return item.unidade_medida_id
    const nome = item.unidade_medida?.trim()
    if (nome) {
      const opt = opcoesUnid.find(u => u.nome.toLowerCase() === nome.toLowerCase())
      if (opt) return opt.id
    }
    return opcoesUnid[0]?.id ?? ''
  }

  function resolveApresentacaoIdFromItem(item: ItemSolicitacao): string {
    if (item.apresentacao_id) return item.apresentacao_id
    const nome = item.apresentacao?.trim()
    if (nome) {
      const opt = opcoesApres.find(a => a.nome.toLowerCase() === nome.toLowerCase())
      if (opt) return opt.id
    }
    return ''
  }

  function abrirEditarProvisorio(solId: string, item: ItemSolicitacao) {
    setEditarProv({ solId, item })
    setEditNome(item.produto_nome ?? '')
    setEditQtd(String(Number(item.quantidade_solicitada)))
    setEditUnidadeId(resolveUnidadeIdFromItem(item))
    setEditApresentacaoId(resolveApresentacaoIdFromItem(item))
    setEditCatId(item.categoria_id ?? '')
    setEditObs(item.observacao?.trim() ?? '')
  }

  async function salvarEdicaoProvisorio() {
    if (!editarProv) return
    const qtd = parseDecimalInput(editQtd)
    if (!editNome.trim()) return notify('Nome obrigatório', 'Informe o nome do item', 'warning')
    if (!editUnidadeId) return notify('Unidade obrigatória', 'Selecione a unidade de medida', 'warning')
    if (qtd == null || qtd <= 0) return notify('Quantidade inválida', 'Informe uma quantidade maior que zero', 'warning')
    setSalvandoProv(true)
    try {
      const unid = opcoesUnid.find(u => u.id === editUnidadeId)
      const apres = opcoesApres.find(a => a.id === editApresentacaoId)
      await api.put(`/solicitacoes/${editarProv.solId}/itens/${editarProv.item.id}`, {
        produto_nome: editNome.trim(),
        quantidade_solicitada: qtd,
        unidade_medida_id: editUnidadeId || null,
        unidade_medida: unid?.nome ?? null,
        apresentacao_id: editApresentacaoId || null,
        apresentacao: apres?.nome ?? null,
        categoria_id: editCatId || null,
        observacao: editObs.trim() || null,
      })
      setEditarProv(null)
      if (periodoSel) loadSolicitacoesPeriodo(periodoSel.id)
      if (detalheSol?.id === editarProv.solId) {
        const r = await api.get(`/solicitacoes/${editarProv.solId}`)
        setDetalheSol(r.data)
      }
    } catch (e) { notify('Erro ao salvar item', getErrorMessage(e)) }
    finally { setSalvandoProv(false) }
  }

  async function rejeitarItemSugestao(solId: string, itemId: string) {
    try {
      await api.put(`/solicitacoes/${solId}/itens/${itemId}/rejeitar-sugestao`)
      if (periodoSel) loadSolicitacoesPeriodo(periodoSel.id)
      if (detalheSol?.id === solId) {
        const r = await api.get(`/solicitacoes/${solId}`)
        setDetalheSol(r.data)
      }
    } catch (e) { notify('Erro ao rejeitar item', getErrorMessage(e)) }
  }

  function abrirDetalhe(sol: Solicitacao) {
    setDetalheSol(sol)
    api.get(`/solicitacoes/${sol.id}`)
      .then(r => setDetalheSol(r.data))
      .catch(() => {})
  }

  function abrirFornecedoresPeriodo() {
    if (!periodoSel) return
    setFornModalAberto(true)
    setFornError(''); setSelForn(new Set()); setEnvios([])
    setLoadingForn(true)
    Promise.all([
      api.get('/fornecedores'),
      api.get(`/periodos/${periodoSel.id}/fornecedores`),
      api.get(`/periodos/${periodoSel.id}/consolidado`),
    ]).then(([rForn, rEnv, rCons]) => {
      setFornecedores(rForn.data)
      setEnvios(rEnv.data)
      setConsolidado(rCons.data)
    }).catch(e => setFornError(getErrorMessage(e)))
      .finally(() => setLoadingForn(false))
  }

  function statusEnvioFornecedor(fornId: string): SolicitacaoFornecedor | undefined {
    return envios.find(e => e.fornecedor_id === fornId)
  }

  function fornecedorBloqueado(fornId: string): boolean {
    const env = statusEnvioFornecedor(fornId)
    return !!env && env.status !== 'rejeitada'
  }

  async function enviarParaFornecedores() {
    if (!periodoSel || selForn.size === 0 || pendentesFornModal || !consolidado?.pode_enviar) return
    setEnviandoForn(true); setFornError('')
    try {
      const selecionados = Array.from(selForn)
      const rejeitados = selecionados.filter(id => statusEnvioFornecedor(id)?.status === 'rejeitada')
      const novos = selecionados.filter(id => !rejeitados.includes(id))

      for (const fornId of rejeitados) {
        await api.post(`/periodos/${periodoSel.id}/reenviar-fornecedor`, null, {
          params: { fornecedor_id: fornId },
        })
      }
      if (novos.length > 0) {
        await api.post(`/periodos/${periodoSel.id}/enviar-fornecedores`, {
          fornecedor_ids: novos,
        })
      }
      const [rEnv, rCons] = await Promise.all([
        api.get(`/periodos/${periodoSel.id}/fornecedores`),
        api.get(`/periodos/${periodoSel.id}/consolidado`),
      ])
      setEnvios(rEnv.data)
      setConsolidado(rCons.data)
      setSelForn(new Set())
      loadSolicitacoesPeriodo(periodoSel.id)
    } catch (e) { setFornError(getErrorMessage(e)) }
    finally { setEnviandoForn(false) }
  }

  async function aprovarCotacao(envio: SolicitacaoFornecedor) {
    setAcaoCot(true)
    try {
      await api.post(`/cotacoes/${envio.id}/aprovar`)
      loadCotacoes(abaCotacao)
    } catch (e) { notify('Erro ao aprovar cotação', getErrorMessage(e)) }
    finally { setAcaoCot(false) }
  }

  async function confirmarRejeitarCotacao() {
    if (!rejeitarCot || !obsRejeicao.trim()) return
    setAcaoCot(true)
    try {
      await api.post(`/cotacoes/${rejeitarCot.id}/rejeitar`, { observacao: obsRejeicao.trim() })
      setRejeitarCot(null)
      setObsRejeicao('')
      loadCotacoes(abaCotacao)
    } catch (e) { notify('Erro ao rejeitar cotação', getErrorMessage(e)) }
    finally { setAcaoCot(false) }
  }

  function labelPeriodoSol(s: Solicitacao) {
    return labelPeriodoSolicitacao(s)
  }

  // ════════════════════════════════════════════════════════════════════════════
  // VISÃO PESSOAL (docente / coord — aba Minhas)
  // ════════════════════════════════════════════════════════════════════════════
  if (mostrarVisaoPessoal) {
    const canSend = (s: Solicitacao) => s.status === 'rascunho'
    const canEdit = (s: Solicitacao) => s.status === 'rascunho'
    const canDelete = (s: Solicitacao) => s.status === 'rascunho'

    return (
      <div className="max-w-5xl mx-auto w-full flex flex-col gap-5">
        {isCoordenacao && (
          <Tabs tabs={COORD_VISAO_TABS} active={visaoCoord} onChange={mudarVisaoCoord}/>
        )}
        {error && <Alert type="error" message={error}/>}

        <Card>
          <CardHeader
            title={`Minhas Solicitações (${loading ? '…' : solicitacoes.length})`}
            actions={solicitacoes.length > 0 ? (
              <Button className="w-full sm:w-auto" icon={<Plus size={16}/>} onClick={() => navigate('/solicitacoes/nova', { state: { nova: true } })}>
                Nova solicitação
              </Button>
            ) : undefined}
          />

          {loading ? <LoadingSpinner/> : solicitacoes.length === 0 ? (
            <EmptyState
              message="Você ainda não criou nenhuma solicitação."
              action={
                <Button className="w-full" icon={<Plus size={16}/>} onClick={() => navigate('/solicitacoes/nova', { state: { nova: true } })}>
                  Nova solicitação
                </Button>
              }
            />
          ) : (
            <>
              <div className="md:hidden flex flex-col gap-3 p-4">
                {paginados.map(s => {
                  const dataStr = new Date(s.criado_em).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' })
                  const editavel = canEdit(s) || canSend(s) || canDelete(s)
                  return (
                    <div key={s.id} className="border border-stone-200 rounded-xl bg-white overflow-hidden shadow-sm">
                      <button
                        type="button"
                        onClick={() => navigate(`/solicitacoes/${s.id}`)}
                        className="w-full text-left px-4 pt-4 pb-3.5 active:bg-stone-50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-stone-900 text-[0.9375rem] leading-snug">{labelPeriodoSol(s)}</p>
                            {referenciaDataSolicitacao(s) && (
                              <p className="text-xs text-stone-600 mt-0.5 leading-relaxed font-medium tracking-wide">{referenciaDataSolicitacao(s)}</p>
                            )}
                            <p className="text-xs text-stone-500 mt-1">
                              Criada em {dataStr}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <StatusSolicitacaoBadge status={s.status}/>
                            <ChevronRight size={16} className="text-stone-300"/>
                          </div>
                        </div>
                        <p className="text-sm text-stone-600 mt-2.5">
                          {s.itens.length} {s.itens.length === 1 ? 'item' : 'itens'}
                        </p>
                      </button>

                      {editavel ? (
                        <div className="px-4 pb-4 flex flex-col gap-2 border-t border-stone-100 pt-3">
                          {s.itens.length > 0 && (
                            <Button
                              className="w-full justify-center"
                              variant="secondary"
                              icon={<Printer size={15}/>}
                              onClick={e => { e.stopPropagation(); exportarListaInsumosSolicitacao(s, geradorPdf) }}
                            >
                              Imprimir
                            </Button>
                          )}
                          {(canEdit(s) || canSend(s)) && (
                            <div className="flex gap-2">
                              {canEdit(s) && (
                                <Button
                                  className="flex-1 justify-center"
                                  variant="secondary"
                                  icon={<Pencil size={15}/>}
                                  onClick={() => navigate(`/solicitacoes/${s.id}/editar`)}
                                >
                                  Editar
                                </Button>
                              )}
                              {canSend(s) && (
                                <Button
                                  className="flex-1 justify-center"
                                  icon={<Send size={15}/>}
                                  onClick={() => setEnviarSol(s)}
                                >
                                  {s.status === 'enviada' ? 'Reenviar' : 'Enviar'}
                                </Button>
                              )}
                            </div>
                          )}
                          {canDelete(s) && (
                            <button
                              type="button"
                              onClick={() => setExcluirSol(s)}
                              className="w-full py-2 text-sm font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              Excluir solicitação
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="px-4 pb-4 border-t border-stone-100 pt-3 flex flex-col gap-2">
                          {s.itens.length > 0 && (
                            <Button
                              className="w-full justify-center"
                              variant="secondary"
                              icon={<Printer size={15}/>}
                              onClick={e => { e.stopPropagation(); exportarListaInsumosSolicitacao(s, geradorPdf) }}
                            >
                              Imprimir
                            </Button>
                          )}
                          <Button
                            className="w-full justify-center"
                            variant="secondary"
                            icon={<Eye size={15}/>}
                            onClick={() => navigate(`/solicitacoes/${s.id}`)}
                          >
                            Ver detalhes
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-100 text-left bg-stone-50">
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Período</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide hidden sm:table-cell">Criada em</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-center">Itens</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
                      <th className="px-4 py-1"/>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-50">
                    {paginados.map((s, idx) => {
                      const zebra = idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'
                      const dataStr = new Date(s.criado_em).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' })
                      return (
                        <tr key={s.id} className={`${zebra} hover:bg-stone-50 transition-colors`}>
                          <td className="px-4 py-1 font-medium text-stone-900">
                            <div>{labelPeriodoSol(s)}</div>
                            {referenciaDataSolicitacao(s) && (
                              <div className="text-xs font-medium text-stone-500 mt-0.5 tracking-wide">{referenciaDataSolicitacao(s)}</div>
                            )}
                          </td>
                          <td className="px-4 py-1 text-stone-500 hidden sm:table-cell">{dataStr}</td>
                          <td className="px-4 py-1 text-stone-600 text-center tabular-nums">
                            {s.itens.length}
                          </td>
                          <td className="px-4 py-1">
                            <StatusSolicitacaoBadge status={s.status}/>
                          </td>
                          <td className="px-4 py-1">
                            <div className="flex items-center gap-1 justify-end">
                              {s.itens.length > 0 && (
                                <button
                                  onClick={() => exportarListaInsumosSolicitacao(s, geradorPdf)}
                                  className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700"
                                  title="Imprimir lista"
                                >
                                  <Printer size={15}/>
                                </button>
                              )}
                              <button
                                onClick={() => navigate(`/solicitacoes/${s.id}`)}
                                className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-blue-600"
                                title="Detalhar"
                              >
                                <Eye size={15}/>
                              </button>
                              {canEdit(s) && (
                                <button
                                  onClick={() => navigate(`/solicitacoes/${s.id}/editar`)}
                                  className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600"
                                  title="Editar"
                                >
                                  <Pencil size={15}/>
                                </button>
                              )}
                              {canSend(s) && (
                                <button
                                  onClick={() => setEnviarSol(s)}
                                  className="p-1.5 rounded-lg hover:bg-brand-50 text-stone-400 hover:text-brand-600"
                                  title={s.status === 'enviada' ? 'Reenviar' : 'Enviar'}
                                >
                                  <Send size={15}/>
                                </button>
                              )}
                              {canDelete(s) && (
                                <button
                                  onClick={() => setExcluirSol(s)}
                                  className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600"
                                  title="Excluir"
                                >
                                  <Trash2 size={15}/>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {solicitacoes.length > porPagina && (
                <Pagination
                  total={solicitacoes.length}
                  pagina={pagina}
                  porPagina={porPagina}
                  onPagina={setPagina}
                  onPorPagina={setPorPagina}
                />
              )}
            </>
          )}
        </Card>

        <ConfirmDialog
          open={!!enviarSol}
          onClose={() => setEnviarSol(null)}
          onConfirm={confirmarEnvio}
          title={enviarSol?.status === 'enviada' ? 'Reenviar solicitação?' : 'Enviar solicitação?'}
          description={enviarSol
            ? `A solicitação de ${labelPeriodoSol(enviarSol)} será enviada para análise da coordenação/direção.`
            : ''}
          confirmLabel={enviarSol?.status === 'enviada' ? 'Sim, reenviar' : 'Sim, enviar'}
        />

        <ConfirmDialog
          open={!!excluirSol}
          onClose={() => setExcluirSol(null)}
          onConfirm={confirmarExclusao}
          title="Excluir solicitação?"
          description={excluirSol
            ? `A solicitação de ${labelPeriodoSol(excluirSol)} será excluída permanentemente.`
            : ''}
          confirmLabel="Sim, excluir"
          variant="danger"
        />
        <AlertDialog
          open={!!alertDlg}
          onClose={() => setAlertDlg(null)}
          title={alertDlg?.title ?? ''}
          description={alertDlg?.description}
          variant={alertDlg?.variant ?? 'error'}
        />
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════════════════════
  // VISÃO ADMIN / COORD / DIRECAO
  // ════════════════════════════════════════════════════════════════════════════
  const adminTabs = [
    { key: 'solicitacoes', label: 'Solicitações' },
    { key: 'totais', label: 'Pedidos' },
    ...(canVerCotacoes ? [{ key: 'precos', label: 'Cotações de pedidos' }] : []),
  ]

  return (
    <div className="flex flex-col gap-5">
      {isCoordenacao && (
        <Tabs tabs={COORD_VISAO_TABS} active={visaoCoord} onChange={mudarVisaoCoord}/>
      )}
      {error && <Alert type="error" message={error}/>}
      {apiStale && (
        <Alert type="warning" message="Backend desatualizado — reinicie o servidor para usar Pedidos consolidados e envio a fornecedores."/>
      )}

      {adminTabs.length > 1 && (
        <Tabs tabs={adminTabs} active={tab} onChange={handleTabChange}/>
      )}
      {isAdmin && tab === 'solicitacoes' && (
        <div className="flex justify-end">
          <Button icon={<Plus size={16}/>} onClick={() => navigate('/solicitacoes/nova', { state: { nova: true } })}>
            Nova solicitação
          </Button>
        </div>
      )}

      {(tab === 'solicitacoes' || tab === 'totais') && !periodoSel && (
        <div className="flex flex-col items-center gap-5 w-full max-w-4xl mx-auto">
          <div className="text-center w-full">
            <h2 className="text-lg font-semibold text-stone-900">Períodos de solicitação</h2>
            <p className="text-sm text-stone-500 mt-0.5">Selecione um período para analisar solicitações ou montar pedidos</p>
          </div>
          {loadingPeriodos ? <LoadingSpinner/> : periodos.length === 0 ? (
            <EmptyState message="Nenhum período cadastrado."/>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
              {periodos.map(p => (
                <Card key={p.id} className="hover:shadow-md hover:border-brand-200 transition-all">
                  <button
                    type="button"
                    className="w-full flex flex-col items-start text-left p-4 sm:p-5 gap-2.5 cursor-pointer"
                    onClick={() => { setError(''); setPeriodoSel(p) }}
                  >
                    <div className="flex items-start justify-between gap-3 w-full">
                      <p className="font-semibold text-stone-900 text-base leading-snug">{p.nome}</p>
                      {p.aberto
                        ? <Badge variant="success">Aberto</Badge>
                        : <Badge variant="default">Fechado</Badge>}
                    </div>
                    <p className="text-sm text-stone-600 leading-relaxed">{descricaoPeriodo(p)}</p>
                    {p.descricao && (
                      <p className="text-xs text-stone-400 leading-relaxed">{p.descricao}</p>
                    )}
                  </button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'solicitacoes' && periodoSel && (
        <Card>
          <CardHeader
            title={`Solicitações — ${periodoSel.nome} (${loading ? '…' : solicitacoes.length})`}
            actions={
              <Button variant="secondary" icon={<ArrowLeft size={15}/>} onClick={() => { setPeriodoSel(null); setSolicitacoes([]) }}>
                Voltar aos períodos
              </Button>
            }
          />
          <div className="px-6 py-3 border-b border-stone-100 flex flex-wrap gap-3">
            <Select value={statusFiltro} onChange={e => setStatusFiltro(e.target.value)} className="w-40">
              <option value="">Todos os status</option>
              <option value="rascunho">Rascunho</option>
              <option value="enviada">Enviada</option>
              <option value="em_analise">Em análise</option>
              <option value="aprovada">Aprovada</option>
              <option value="rejeitada">Rejeitada</option>
            </Select>
          </div>

          {loading ? <LoadingSpinner/> : solicitacoes.length === 0 ? (
            <EmptyState message="Nenhuma solicitação neste período"/>
          ) : (
            <>
              <TableScrollHint />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr className="border-b border-stone-100 text-left bg-stone-50">
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Docente</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Itens</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">A comprar</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Provisórios</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
                      <th className="px-4 py-1 sticky right-0 z-10 bg-stone-50"/>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-50">
                    {paginados.map(s => {
                      const resumoComprar = totaisPorUnidade(s.itens, 'quantidade_comprar')
                      const pendentes = itensProvisoriosPendentes(s)
                      return (
                        <tr key={s.id} className="hover:bg-stone-50">
                          <td className="px-4 py-1 font-medium text-stone-900">{s.docente?.nome || '—'}</td>
                          <td className="px-4 py-1 text-stone-600">{s.itens.length} {s.itens.length === 1 ? 'item' : 'itens'}</td>
                          <td className="px-4 py-1 text-brand-700 font-medium text-sm">
                            {resumoComprar}
                          </td>
                          <td className="px-4 py-1">
                            {pendentes.length > 0 ? (
                              <Badge variant="warning">{pendentes.length} pendente{pendentes.length > 1 ? 's' : ''}</Badge>
                            ) : (
                              <span className="text-stone-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-1"><StatusSolicitacaoBadge status={s.status}/></td>
                          <td className="px-4 py-1 sticky right-0 z-10 bg-white">
                            <div className="flex items-center gap-1 justify-end">
                              <button onClick={() => abrirDetalhe(s)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-blue-600" title="Ver detalhes">
                                <Eye size={15}/>
                              </button>
                              {(podeAprovarSolicitacao(s) || canWrite) && (
                                <>
                                  {podeAprovarSolicitacao(s) && (s.status === 'enviada' || s.status === 'em_analise') && (
                                    <>
                                      <button onClick={() => setConfirmarStatus({ sol: s, status: 'aprovada' })} disabled={itensProvisoriosPendentes(s).length > 0} className={`p-1.5 rounded-lg ${itensProvisoriosPendentes(s).length > 0 ? 'text-stone-300 cursor-not-allowed' : 'hover:bg-emerald-50 text-stone-400 hover:text-emerald-600'}`} title={itensProvisoriosPendentes(s).length > 0 ? 'Resolva os itens pendentes primeiro' : 'Aprovar'}>
                                        <CheckCircle size={15}/>
                                      </button>
                                      <button onClick={() => setConfirmarStatus({ sol: s, status: 'rejeitada' })} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Rejeitar">
                                        <XCircle size={15}/>
                                      </button>
                                    </>
                                  )}
                                  {podeAprovarSolicitacao(s) && (s.status === 'aprovada' || s.status === 'rejeitada') && (
                                    <button onClick={() => setDesfazerStatus(s)} className="p-1.5 rounded-lg hover:bg-amber-50 text-stone-400 hover:text-amber-600" title="Desfazer decisão">
                                      <Undo2 size={15}/>
                                    </button>
                                  )}
                                  {canWrite && (
                                    <button onClick={() => setExcluirSol(s)} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Excluir">
                                      <Trash2 size={15}/>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                total={solicitacoes.length}
                pagina={pagina}
                porPagina={porPagina}
                onPagina={setPagina}
                onPorPagina={n => { setPorPagina(n); setPagina(1) }}
              />
            </>
          )}
        </Card>
      )}

      {tab === 'totais' && periodoSel && (
        <Card>
          <CardHeader
            title={`Pedidos — ${periodoSel.nome}`}
            actions={
              <div className="flex items-center gap-2 flex-wrap">
                <Button variant="secondary" icon={<ArrowLeft size={15}/>} onClick={() => { setPeriodoSel(null); setConsolidado(null) }}>
                  Voltar aos períodos
                </Button>
                {(consolidado?.itens.length ?? 0) > 0 && (
                  <Button
                    variant="secondary"
                    icon={<Printer size={15}/>}
                    onClick={() => exportarListaInsumosConsolidado(consolidado!, geradorPdf)}
                  >
                    Imprimir
                  </Button>
                )}
                {canWrite && (
                  <Button icon={<Truck size={15}/>} onClick={abrirFornecedoresPeriodo} disabled={!consolidado?.pode_enviar}>
                    Enviar para fornecedores
                  </Button>
                )}
              </div>
            }
          />

          {loadingConsolidado ? <LoadingSpinner/> : !consolidado ? (
            <div className="p-6 pt-0 flex flex-col gap-3">
              {error && <Alert type="error" message={error}/>}
              <EmptyState message="Não foi possível carregar o consolidado"/>
            </div>
          ) : (
            <div className="flex flex-col gap-5 p-6 pt-0">
              {consolidado.tem_provisorios_pendentes && (
                <Alert type="warning" message="Existem itens provisórios pendentes de análise. Resolva na aba Solicitações antes de enviar o pedido ao fornecedor."/>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl border border-stone-200 bg-stone-50">
                  <p className="text-2xl font-bold text-stone-900">{consolidado.docentes_enviados}/{consolidado.docentes_total}</p>
                  <p className="text-xs text-stone-500 mt-0.5">Aprovadas / com solicitação enviada no período</p>
                </div>
                <div className="p-4 rounded-xl border border-stone-200 bg-stone-50">
                  <p className="text-2xl font-bold text-stone-900">{consolidado.itens.length}</p>
                  <p className="text-xs text-stone-500 mt-0.5">Produtos no pedido consolidado</p>
                </div>
                <div className="p-4 rounded-xl border border-stone-200 bg-stone-50">
                  <p className="text-2xl font-bold text-stone-900">{consolidado.envios_fornecedor.length}</p>
                  <p className="text-xs text-stone-500 mt-0.5">Envios a fornecedores</p>
                </div>
              </div>

              {consolidado.itens.length === 0 ? (
                <EmptyState message="Nenhum item nas solicitações enviadas ou aprovadas deste período."/>
              ) : (
                <div className="overflow-x-auto border border-stone-200 rounded-lg">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-stone-100 text-left bg-stone-50">
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide">Apresentação</th>
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Total solicitado</th>
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right" title="Quantidade atendida pelo estoque da cozinha">Do estoque</th>
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">A comprar</th>
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide">Unidade</th>
                        <th className="px-4 py-2 text-xs font-semibold text-stone-500 uppercase tracking-wide w-24"/>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-50">
                      {consolidadoPorCategoria.map(grupo => (
                        <Fragment key={grupo.id}>
                          <tr className="bg-stone-50">
                            <td colSpan={7} className="px-4 py-2 text-xs font-semibold text-stone-600 uppercase tracking-wide">
                              {grupo.nome}
                            </td>
                          </tr>
                          {grupo.itens.map(item => {
                            const qtdObs = item.detalhe_docentes.filter(d => d.observacao?.trim()).length
                            return (
                            <Fragment key={item.produto_id}>
                              <tr className="hover:bg-stone-50">
                                <td className="px-4 py-2 font-medium text-stone-900">
                                  <span className="inline-flex items-center gap-2">
                                    {item.produto_nome}
                                    {qtdObs > 0 && (
                                      <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                                        {qtdObs} obs
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="px-4 py-2 text-stone-500">{item.apresentacao || '—'}</td>
                                <td className="px-4 py-2 text-right font-semibold text-stone-800 tabular-nums">{Number(item.quantidade_total).toFixed(2)}</td>
                                <td className="px-4 py-2 text-right font-medium text-stone-600 tabular-nums">
                                  {Number(item.quantidade_estoque ?? 0).toFixed(2)}
                                </td>
                                <td className="px-4 py-2 text-right font-semibold text-brand-700 tabular-nums">
                                  {Number(item.quantidade_comprar ?? 0).toFixed(2)}
                                </td>
                                <td className="px-4 py-2 text-stone-500">{item.unidade_medida || '—'}</td>
                                <td className="px-4 py-2 text-right">
                                  <button
                                    type="button"
                                    className="text-xs text-brand-600 hover:text-brand-800 font-medium"
                                    onClick={() => setExpandido(expandido === item.produto_id ? null : item.produto_id)}
                                  >
                                    {expandido === item.produto_id ? 'Ocultar' : 'Detalhe'}
                                  </button>
                                </td>
                              </tr>
                              {expandido === item.produto_id && (
                                <tr>
                                  <td colSpan={7} className="px-4 py-3 bg-stone-50">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {item.detalhe_docentes.map((d, i) => (
                                        <div key={i} className="text-xs bg-white border border-stone-200 rounded-lg px-3 py-2">
                                          <p className="text-stone-800">
                                            <span className="font-medium">{d.docente_nome}</span>
                                            <span className="text-stone-400"> · </span>
                                            <strong className="tabular-nums">{Number(d.quantidade).toFixed(2)}</strong>
                                          </p>
                                          {d.observacao?.trim() && (
                                            <p className="mt-1.5 text-stone-600 italic leading-snug border-l-2 border-amber-300 pl-2">
                                              {d.observacao}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          )})}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {consolidado.envios_fornecedor.length > 0 && (
                <div>
                  <p className="text-sm font-semibold text-stone-700 mb-2">Pedidos enviados aos fornecedores</p>
                  <div className="flex flex-col gap-2">
                    {consolidado.envios_fornecedor.map(env => {
                      const total = totalPrecoEnvio(env)
                      return (
                        <div key={env.id} className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-stone-200 bg-stone-50/60 flex-wrap">
                          <span className="text-sm font-medium text-stone-800">{env.fornecedor_nome}</span>
                          <div className="flex items-center gap-2 flex-wrap">
                            <StatusEnvioBadge status={env.status}/>
                            {total != null && (
                              <span className="text-sm font-semibold text-brand-700 tabular-nums">
                                {formatMoedaDisplay(total)}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {tab === 'precos' && canVerCotacoes && (
        <Card>
          <CardHeader
            title="Cotações de pedidos"
            actions={<DollarSign size={18} className="text-stone-400"/>}
          />
          {!canWrite && (
            <div className="px-6 pt-4">
              <Alert
                type="warning"
                message="Visualização somente leitura. A aprovação ou rejeição de cotações é feita pela direção."
              />
            </div>
          )}
          <div className="px-6 pt-2 pb-4">
            <Tabs
              tabs={[
                { key: 'pendentes', label: 'Aguardando aprovação' },
                { key: 'andamento', label: 'Em andamento' },
                { key: 'historico', label: 'Histórico' },
              ]}
              active={abaCotacao}
              onChange={k => setAbaCotacao(k as AbaCotacao)}
            />
          </div>
          {loadingCot ? <LoadingSpinner/> : cotacoes.length === 0 ? (
            <EmptyState message={
              abaCotacao === 'pendentes'
                ? 'Nenhuma cotação aguardando aprovação da direção.'
                : abaCotacao === 'andamento'
                  ? 'Nenhum pedido aprovado ou em entrega no momento.'
                  : 'Nenhum pedido concluído ou rejeitado neste período.'
            }/>
          ) : (
            <div className="flex flex-col gap-4 p-6 pt-0">
              {cotacoes.map(env => {
                const total = totalPrecoEnvio(env)
                const pendente = env.status === 'aguardando_direcao'
                return (
                  <div key={env.id} className="border border-stone-200 rounded-lg overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 bg-stone-50 border-b border-stone-100 flex-wrap gap-2">
                      <div>
                        <p className="text-sm font-semibold text-stone-800">{env.fornecedor_nome}</p>
                        <p className="text-xs text-stone-500">
                          {env.tipo_envio === 'consolidado'
                            ? `Período: ${env.periodo_nome ?? '—'}`
                            : env.docente_nome ?? '—'}
                          {env.mes && env.ano ? ` · ${MESES[env.mes - 1]}/${env.ano}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusEnvioBadge status={env.status}/>
                        <span className="text-sm font-semibold text-brand-700 tabular-nums">
                          Total: {total != null ? formatMoedaDisplay(total) : '—'}
                        </span>
                        {pendente && canWrite && (
                          <>
                            <button onClick={() => aprovarCotacao(env)} disabled={acaoCot}
                              className="p-1.5 rounded-lg hover:bg-emerald-50 text-stone-400 hover:text-emerald-600" title="Aprovar preços">
                              <CheckCircle size={16}/>
                            </button>
                            <button onClick={() => { setRejeitarCot(env); setObsRejeicao('') }} disabled={acaoCot}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Rejeitar preços">
                              <XCircle size={16}/>
                            </button>
                          </>
                        )}
                        {podeImprimirListaInsumos(env.status) && (
                          <button
                            type="button"
                            onClick={() => exportarListaInsumosCotacao(env, geradorPdf)}
                            className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700"
                            title="Imprimir lista de insumos"
                          >
                            <Printer size={16}/>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)] gap-0 lg:gap-4 p-4">
                      <div className="min-w-0 pb-4 lg:pb-0 border-b lg:border-b-0 border-stone-100">
                        <p className="text-xs font-semibold text-stone-500 uppercase mb-3">Andamento</p>
                        <EnvioTimeline envio={env}/>
                      </div>
                      <div className="min-w-0 overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-stone-100 text-left bg-white">
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Quantidade</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-center">Entrega</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Preço un.</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Total</th>
                              {env.status === 'entregue' && (
                                <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Recebido</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-50">
                            {env.itens.map(it => (
                              <tr key={it.id}>
                                <td className="px-4 py-2 text-stone-700">{it.produto_nome}</td>
                                <td className="px-4 py-2 text-stone-500 text-right tabular-nums">
                                  {Number(it.quantidade_solicitada ?? 0)} {it.unidade_medida}
                                </td>
                                <td className="px-4 py-2 text-center">
                                  {it.pode_entregar == null
                                    ? <span className="text-xs text-stone-400">—</span>
                                    : it.pode_entregar
                                      ? <span className="text-xs font-medium text-emerald-600">Sim</span>
                                      : <span className="text-xs font-medium text-red-600">Não</span>}
                                </td>
                                <td className="px-4 py-2 text-right tabular-nums text-stone-700">
                                  {it.preco_unitario != null ? formatMoedaDisplay(Number(it.preco_unitario)) : '—'}
                                </td>
                                <td className="px-4 py-2 text-right tabular-nums text-stone-700">
                                  {itemPrecoTotal(it) != null ? formatMoedaDisplay(itemPrecoTotal(it)!) : '—'}
                                </td>
                                {env.status === 'entregue' && (
                                  <td className="px-4 py-2 text-right tabular-nums text-emerald-700">
                                    {it.quantidade_recebida != null ? `${Number(it.quantidade_recebida)} ${it.unidade_medida}` : '—'}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {/* Modal detalhe com itens provisórios */}
      <Modal open={!!detalheSol} onClose={() => setDetalheSol(null)} size="xl"
        title={detalheSol ? `Solicitação — ${detalheSol.docente?.nome ?? '—'}` : ''}
        footer={<>
          <Button variant="secondary" onClick={() => setDetalheSol(null)}>Fechar</Button>
          {detalheSol && detalheSol.itens.length > 0 && canAprovarSolicitacaoDocente && (
            <Button
              variant="secondary"
              icon={<Printer size={15}/>}
              onClick={() => exportarListaInsumosSolicitacao(
                detalheSol,
                geradorPdf,
                !!usuario && detalheSol.docente_id === usuario.id,
              )}
            >
              Imprimir
            </Button>
          )}
          {detalheSol && (
            <Button variant="ghost" onClick={() => navigate(`/solicitacoes/${detalheSol.id}`)}>
              Página completa
            </Button>
          )}
        </>}>
        {detalheSol && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3 flex-wrap">
                <StatusSolicitacaoBadge status={detalheSol.status}/>
                <span className="text-sm font-medium text-stone-800">{labelPeriodoSol(detalheSol)}</span>
                <span className="text-sm text-stone-500">
                  {detalheSol.itens.length} {detalheSol.itens.length === 1 ? 'item' : 'itens'}
                </span>
              </div>
              {referenciaDataSolicitacao(detalheSol) && (
                <p className="text-sm text-stone-500 font-medium tracking-wide">{referenciaDataSolicitacao(detalheSol)}</p>
              )}
            </div>

            {detalhePorCategoria.length > 0 && (
              <div className="flex flex-col gap-4">
                {detalhePorCategoria.map(grupo => (
                  <div key={grupo.id}>
                    <p className="text-sm font-semibold text-stone-700 mb-2">{grupo.nome}</p>
                    <div className="border border-stone-200 rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                      <table className="w-full text-sm">
                        <tbody className="divide-y divide-stone-50">
                          {grupo.itens.map(it => (
                            <tr key={it.id}>
                              <td className="px-3 py-2 text-stone-700 min-w-0 align-top">
                                <div className="flex items-start gap-2 min-w-0">
                                  <div className="min-w-0 flex-1">
                                    <ProdutoInsumoCelula
                                      nome={it.produto?.nome ?? it.produto_nome ?? '—'}
                                      apresentacao={it.produto?.apresentacao ?? it.apresentacao}
                                      subtituloSoMobile={false}
                                    />
                                  </div>
                                  {it.observacao?.trim() && (
                                    <ObservacaoBotao
                                      temObs
                                      onClick={() => setObsModalSol({
                                        nome: it.produto?.nome ?? it.produto_nome ?? 'Item',
                                        texto: it.observacao!.trim(),
                                      })}
                                    />
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-stone-500">
                                {Number(it.quantidade_comprar) > 0
                                  ? `${Number(it.quantidade_comprar)} ${it.produto?.unidade_medida ?? it.unidade_medida ?? ''}`.trim()
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {detalheSol.itens.filter(i => i.sugerido).length > 0 && (
              <div>
                <p className="text-sm font-semibold text-stone-700 mb-2 flex items-center gap-1.5">
                  <Lightbulb size={14} className="text-amber-500"/>
                  Itens provisórios (fora do catálogo)
                </p>
                <div className="border border-stone-200 rounded-lg overflow-x-auto">
                  <TabelaItensForaCatalogo
                    itens={detalheSol.itens.filter(i => i.sugerido)}
                    showDirecaoActions={canGerenciarProvisorios}
                    onEdit={item => abrirEditarProvisorio(detalheSol.id, item)}
                    onApprove={item => setAprovarItem({ solId: detalheSol.id, item })}
                    onReject={item => rejeitarItemSugestao(detalheSol.id, item.id)}
                    onObsClick={item => setObsModalSol({
                      nome: item.produto_nome || item.produto?.nome || 'Item',
                      texto: item.observacao!.trim(),
                    })}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal enviar / ver fornecedores */}
      <Modal open={fornModalAberto} onClose={() => setFornModalAberto(false)} size="lg"
        title={`Enviar pedido — ${periodoSel?.nome ?? ''}`}
        footer={canWrite ? <>
          <Button variant="secondary" onClick={() => setFornModalAberto(false)}>Fechar</Button>
          <Button
            onClick={enviarParaFornecedores}
            loading={enviandoForn}
            disabled={selForn.size === 0 || pendentesFornModal || !consolidado?.pode_enviar}
            icon={<Send size={15}/>}
          >
            Enviar para {selForn.size > 0 ? `${selForn.size} ` : ''}selecionado(s)
          </Button>
        </> : <Button variant="secondary" onClick={() => setFornModalAberto(false)}>Fechar</Button>}>
        {loadingForn ? <LoadingSpinner/> : (
          <div className="flex flex-col gap-5">
            {fornError && <Alert type="error" message={fornError}/>}

            {pendentesFornModal && (
              <Alert
                type="warning"
                message="Não é possível enviar: existem itens provisórios pendentes de análise neste período."
              />
            )}

            {canWrite && (
              <div>
                <p className="text-sm font-semibold text-stone-700 mb-2">Selecione fornecedores para enviar</p>
                <div className="border border-stone-200 rounded-lg divide-y divide-stone-50 max-h-52 overflow-y-auto">
                  {fornecedores.map(f => {
                    const env = statusEnvioFornecedor(f.id)
                    const bloqueado = fornecedorBloqueado(f.id)
                    const rejeitada = env?.status === 'rejeitada'
                    return (
                      <label key={f.id} className={`flex items-center gap-3 px-4 py-2.5 text-sm ${bloqueado ? 'opacity-60' : 'cursor-pointer hover:bg-stone-50'}`}>
                        <input type="checkbox" disabled={bloqueado}
                          checked={selForn.has(f.id)}
                          onChange={e => {
                            setSelForn(prev => {
                              const n = new Set(prev)
                              if (e.target.checked) n.add(f.id); else n.delete(f.id)
                              return n
                            })
                          }}
                          className="rounded border-stone-300"/>
                        <span className="flex-1 text-stone-800">{f.razao_social}</span>
                        {env && !rejeitada && <Badge variant="info">Enviado</Badge>}
                        {rejeitada && <Badge variant="danger">Rejeitada</Badge>}
                      </label>
                    )
                  })}
                  {fornecedores.length === 0 && <p className="px-4 py-3 text-sm text-stone-400">Nenhum fornecedor cadastrado.</p>}
                </div>
              </div>
            )}

            {envios.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-stone-700 mb-2">Pedidos enviados — respostas dos fornecedores</p>
                <div className="flex flex-col gap-3">
                  {envios.map(env => {
                    const total = totalPrecoEnvio(env)
                    return (
                    <div key={env.id} className="border border-stone-200 rounded-lg overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-stone-50 border-b border-stone-100 flex-wrap gap-2">
                        <span className="text-sm font-medium text-stone-800">{env.fornecedor_nome}</span>
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusEnvioBadge status={env.status}/>
                          {total != null && (
                            <span className="text-sm font-semibold text-brand-700 tabular-nums">
                              Total: {formatMoedaDisplay(total)}
                            </span>
                          )}
                        </div>
                      </div>
                      {env.observacao_rejeicao && (
                        <p className="px-4 py-2 text-xs text-red-600 bg-red-50 border-b border-red-100">
                          Motivo: {env.observacao_rejeicao}
                        </p>
                      )}
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-stone-100 text-left bg-white">
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Qtd.</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-center">Entrega</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Preço un.</th>
                              <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-50">
                            {env.itens.map(it => (
                              <tr key={it.id}>
                                <td className="px-4 py-2 text-stone-700">{it.produto_nome}</td>
                                <td className="px-4 py-2 text-stone-500 text-right tabular-nums">{Number(it.quantidade_solicitada ?? 0)} {it.unidade_medida}</td>
                                <td className="px-4 py-2 text-center w-28">
                                  {it.pode_entregar == null
                                    ? <span className="text-xs text-stone-400">—</span>
                                    : it.pode_entregar
                                      ? <span className="text-xs font-medium text-emerald-600">Pode entregar</span>
                                      : <span className="text-xs font-medium text-red-600">Não pode</span>}
                                </td>
                                <td className="px-4 py-2 text-right w-28 tabular-nums text-stone-700">
                                  {it.preco_unitario != null ? formatMoedaDisplay(Number(it.preco_unitario)) : '—'}
                                </td>
                                <td className="px-4 py-2 text-right w-28 tabular-nums font-medium text-stone-800">
                                  {itemPrecoTotal(it) != null ? formatMoedaDisplay(itemPrecoTotal(it)!) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          {total != null && (
                            <tfoot>
                              <tr className="bg-stone-50 border-t border-stone-200">
                                <td colSpan={4} className="px-4 py-2 text-right text-xs font-semibold text-stone-500 uppercase tracking-normal">
                                  Total do pedido
                                </td>
                                <td className="px-4 py-2 text-right font-semibold text-brand-700 tabular-nums">
                                  {formatMoedaDisplay(total)}
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                    </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal aprovar sugestão de item */}
      <Modal open={!!aprovarItem} onClose={() => setAprovarItem(null)} title="Aprovar item provisório" size="md"
        footer={<><Button variant="ghost" onClick={() => setAprovarItem(null)}>Cancelar</Button><Button onClick={aprovarItemSugestao}>Confirmar</Button></>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-stone-600">
            Item sugerido: <strong>{aprovarItem?.item.produto_nome || aprovarItem?.item.produto?.nome}</strong>
          </p>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={criarNovo} onChange={e => { setCriarNovo(e.target.checked); setCriarNovoCatId(aprovarItem?.item.categoria_id ?? '') }} className="rounded border-stone-300"/>
            <span className="text-sm text-stone-700">Criar novo produto automaticamente</span>
          </label>
          {criarNovo && (
            <>
              <Input
                label="Nome do produto no catálogo"
                value={aprovarNome}
                onChange={e => setAprovarNome(e.target.value)}
              />
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-stone-600">Categoria do novo produto *</label>
                <select value={criarNovoCatId} onChange={e => setCriarNovoCatId(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500">
                  <option value="">Selecione a categoria...</option>
                  {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-stone-600">Unidade de medida *</label>
                  <select value={aprovarUnidadeId} onChange={e => setAprovarUnidadeId(e.target.value)}
                    className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500">
                    {opcoesUnid.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-stone-600">Apresentação</label>
                  <select value={aprovarApresentacaoId} onChange={e => setAprovarApresentacaoId(e.target.value)}
                    className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500">
                    <option value="">Nenhuma</option>
                    {opcoesApres.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}
          {!criarNovo && (
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Vincular a produto existente</label>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"/>
                <input value={buscaProduto} onChange={e => setBuscaProduto(e.target.value)}
                  placeholder="Buscar produto..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500"/>
              </div>
              {produtos.length > 0 && (
                <div className="mt-2 border border-stone-200 rounded-lg overflow-hidden">
                  {produtos.map(p => (
                    <button key={p.id} onClick={() => { setBuscaProduto(p.id); setProdutos([p]) }}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-stone-50 flex items-center justify-between ${buscaProduto === p.id ? 'bg-brand-50 text-brand-700' : ''}`}>
                      <span>{p.nome}</span>
                      <span className="text-xs text-stone-400">{p.unidade_medida}</span>
                    </button>
                  ))}
                </div>
              )}
              {buscaProduto && produtos.length === 0 && (
                <p className="text-xs text-stone-400 mt-1">Nenhum produto encontrado. Marque "Criar novo" acima.</p>
              )}
            </div>
          )}
        </div>
      </Modal>

      <Modal open={!!editarProv} onClose={() => setEditarProv(null)} title="Editar item provisório" size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditarProv(null)}>Cancelar</Button>
            <Button onClick={salvarEdicaoProvisorio} loading={salvandoProv}>Salvar</Button>
          </>
        }>
        <div className="flex flex-col gap-4">
          <Input label="Nome do item *" value={editNome} onChange={e => setEditNome(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantidade *" value={editQtd} onChange={e => setEditQtd(e.target.value)} />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-stone-600">Unidade *</label>
              <select value={editUnidadeId} onChange={e => setEditUnidadeId(e.target.value)}
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500">
                {opcoesUnid.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-stone-600">Apresentação</label>
            <select value={editApresentacaoId} onChange={e => setEditApresentacaoId(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500">
              <option value="">Nenhuma</option>
              {opcoesApres.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-stone-600">Categoria</label>
            <select value={editCatId} onChange={e => setEditCatId(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500">
              <option value="">Selecione...</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <Input label="Observação" value={editObs} onChange={e => setEditObs(e.target.value)} />
        </div>
      </Modal>

      {/* Modal rejeitar cotação */}
      <Modal open={!!rejeitarCot} onClose={() => { setRejeitarCot(null); setObsRejeicao('') }}
        title="Rejeitar preços do fornecedor" size="md"
        footer={<>
          <Button variant="ghost" onClick={() => { setRejeitarCot(null); setObsRejeicao('') }}>Cancelar</Button>
          <Button variant="danger" onClick={confirmarRejeitarCotacao} loading={acaoCot} disabled={!obsRejeicao.trim()}>
            Rejeitar
          </Button>
        </>}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-stone-600">
            Fornecedor: <strong>{rejeitarCot?.fornecedor_nome}</strong>
          </p>
          <Input
            label="Observação (obrigatória)"
            value={obsRejeicao}
            onChange={e => setObsRejeicao(e.target.value)}
            placeholder="Informe o motivo da rejeição..."
          />
        </div>
      </Modal>

      {obsModalSol && (
        <ItemObservacaoModal
          open
          produtoNome={obsModalSol.nome}
          value={obsModalSol.texto}
          readOnly
          onClose={() => setObsModalSol(null)}
        />
      )}

      <ConfirmDialog
        open={!!confirmarStatus}
        onClose={() => setConfirmarStatus(null)}
        onConfirm={() => {
          if (confirmarStatus) void atualizarStatus(confirmarStatus.sol, confirmarStatus.status)
        }}
        title={confirmarStatus?.status === 'aprovada' ? 'Aprovar solicitação?' : 'Rejeitar solicitação?'}
        description={confirmarStatus
          ? `A solicitação de ${confirmarStatus.sol.docente?.nome || '—'} será ${confirmarStatus.status === 'aprovada' ? 'aprovada' : 'rejeitada'}.`
          : ''}
        confirmLabel={confirmarStatus?.status === 'aprovada' ? 'Sim, aprovar' : 'Sim, rejeitar'}
        variant={confirmarStatus?.status === 'rejeitada' ? 'danger' : 'primary'}
      />
      <ConfirmDialog
        open={!!desfazerStatus}
        onClose={() => setDesfazerStatus(null)}
        onConfirm={confirmarDesfazerStatus}
        title="Desfazer decisão?"
        description={desfazerStatus
          ? `A solicitação de ${desfazerStatus.docente?.nome || '—'} voltará para análise.`
          : ''}
        confirmLabel="Sim, desfazer"
      />
      <ConfirmDialog
        open={!!excluirSol}
        onClose={() => setExcluirSol(null)}
        onConfirm={confirmarExclusao}
        title="Excluir solicitação?"
        description={excluirSol
          ? mostrarVisaoPessoal
            ? `A solicitação de ${labelPeriodoSol(excluirSol)} será excluída permanentemente.`
            : `A solicitação de ${excluirSol.docente?.nome || '—'} será excluída permanentemente.`
          : ''}
        confirmLabel="Sim, excluir"
        variant="danger"
      />
      <AlertDialog
        open={!!alertDlg}
        onClose={() => setAlertDlg(null)}
        title={alertDlg?.title ?? ''}
        description={alertDlg?.description}
        variant={alertDlg?.variant ?? 'error'}
      />
    </div>
  )
}
