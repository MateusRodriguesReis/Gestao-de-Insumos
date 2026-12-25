/**
 * Página: Solicitar.
 */
﻿import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Send, Plus, Clock, CalendarOff, Save, Pencil, ArrowLeft } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Produto, Categoria, Solicitacao, ItemSolicitacao, Periodo, OpcaoProduto } from '../types'
import { Button, Card, Modal, ConfirmDialog, EmptyState, LoadingSpinner, Alert, Input, StatusSolicitacaoBadge, FormActionsBar } from '../components/ui'
import { ItemObservacaoModal, ObservacaoBotao, MAX_OBS_ITEM_SOLICITACAO } from '../components/ItemObservacaoModal'
import { tituloSolicitacao, contextoPeriodo } from '../utils/periodoLabel'
import { formatDecimalQuantity, parseDecimalInput } from '../utils/masks'
import { TabelaItensForaCatalogo } from '../components/TabelaItensForaCatalogo'
import { ProdutoInsumoCelula } from '../components/ProdutoInsumoCelula'

function categoriasDoPeriodo(todas: Categoria[], periodo?: Periodo | null): Categoria[] {
  const restritas = periodo?.categorias
  if (!restritas?.length) return todas
  const ids = new Set(restritas.map(c => c.id))
  return todas.filter(c => ids.has(c.id))
}

function CardItemForaCatalogo({ onClick }: { onClick: () => void }) {
  return (
    <Card>
      <div className="px-4 sm:px-6 py-4 flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold text-stone-800">Item fora do catálogo</h3>
          <p className="text-sm text-stone-500 mt-1 leading-relaxed">
            Não encontrou o que precisa na lista acima? Solicite um item que ainda não está cadastrado.
          </p>
        </div>
        <Button className="w-full sm:w-auto self-start" icon={<Plus size={16}/>} onClick={onClick}>
          Adicionar item fora do catálogo
        </Button>
      </div>
    </Card>
  )
}

interface SolicitarBotoesProps {
  modo: 'editar' | 'revisar'
  periodoSel: string
  isReadOnly: boolean
  podeEnviar: boolean
  jaEnviado: boolean
  salvandoTudo: boolean
  enviando: boolean
  onSalvar: () => void
  onEditar: () => void
  onEnviar: () => void
  layout?: 'header' | 'footer'
}

function SolicitarBotoes({
  modo,
  periodoSel,
  isReadOnly,
  podeEnviar,
  jaEnviado,
  salvandoTudo,
  enviando,
  onSalvar,
  onEditar,
  onEnviar,
  layout = 'header',
}: SolicitarBotoesProps) {
  const footer = layout === 'footer'

  if (modo === 'editar' && periodoSel) {
    return (
      <Button
        className={footer ? 'w-full justify-center sm:w-auto' : undefined}
        icon={<Save size={15}/>}
        onClick={onSalvar}
        loading={salvandoTudo}
      >
        Salvar
      </Button>
    )
  }

  if (modo === 'revisar') {
    return (
      <div className={footer ? 'flex flex-col gap-2 w-full sm:flex-row sm:justify-end' : 'flex gap-2'}>
        {!isReadOnly && (
          <Button
            className={footer ? 'w-full justify-center sm:w-auto' : 'flex-1 justify-center'}
            variant="secondary"
            icon={<Pencil size={15}/>}
            onClick={onEditar}
          >
            Editar
          </Button>
        )}
        <Button
          className={footer
            ? `${isReadOnly ? 'w-full' : 'w-full sm:flex-1'} justify-center`
            : `${isReadOnly ? 'w-full' : 'flex-1'} justify-center`}
          icon={<Send size={15}/>}
          onClick={onEnviar}
          loading={enviando}
          disabled={!podeEnviar}
        >
          {jaEnviado ? (footer ? 'Reenviar solicitação' : 'Reenviar') : (footer ? 'Enviar solicitação' : 'Enviar')}
        </Button>
      </div>
    )
  }

  return null
}

export function Solicitar() {
  const { id: solId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [periodos,     setPeriodos]     = useState<Periodo[]>([])
  const [periodoSel,   setPeriodoSel]   = useState('')
  const [solsExistentes, setSolsExistentes] = useState<Solicitacao[]>([])
  const [loading,      setLoading]      = useState(true)
  const [produtos,     setProdutos]     = useState<Produto[]>([])
  const [categorias,   setCategorias]   = useState<Categoria[]>([])
  const [solAtual,     setSolAtual]     = useState<Solicitacao | null>(null)
  const [abaAtiva,     setAbaAtiva]     = useState('')
  const [busca,        setBusca]        = useState('')
  const [error,        setError]        = useState('')
  const [enviando,     setEnviando]     = useState(false)
  const [modo,         setModo]         = useState<'editar' | 'revisar'>('editar')
  const [salvandoTudo, setSalvandoTudo] = useState(false)

  const [qtds,      setQtds]      = useState<Record<string, string>>({})
  const [itensMapa, setItensMapa] = useState<Record<string, ItemSolicitacao>>({})
  const [observacoes, setObservacoes] = useState<Record<string, string>>({})
  const [obsModal, setObsModal] = useState<{ produtoId: string; produtoNome: string; readOnly: boolean } | null>(null)
  const [obsModalSug, setObsModalSug] = useState<{ nome: string; texto: string } | null>(null)

  const [showModal,  setShowModal]  = useState(false)
  const [editSug,    setEditSug]    = useState<ItemSolicitacao | null>(null)
  const [opcoesUnid, setOpcoesUnid] = useState<OpcaoProduto[]>([])
  const [opcoesApres, setOpcoesApres] = useState<OpcaoProduto[]>([])
  const [sugNome,    setSugNome]    = useState('')
  const [sugUnidadeId, setSugUnidadeId] = useState('')
  const [sugApresentacaoId, setSugApresentacaoId] = useState('')
  const [sugCatId,   setSugCatId]   = useState('')
  const [sugQtd,     setSugQtd]     = useState('')
  const [sugObs,     setSugObs]     = useState('')
  const [sugError,   setSugError]   = useState('')
  const [savingSug,  setSavingSug]  = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [excluirSug, setExcluirSug] = useState<ItemSolicitacao | null>(null)

  function resetNovaSolicitacao() {
    setPeriodoSel('')
    setSolAtual(null)
    setItensMapa({})
    setQtds({})
    setObservacoes({})
    setModo('editar')
    setBusca('')
    setError('')
  }

  function aplicarPeriodo(id: string, sols: Solicitacao[], forceModo?: 'editar' | 'revisar') {
    setPeriodoSel(id)
    const sol = sols.find(s => s.periodo_id === id) ?? null
    setSolAtual(sol)
    if (sol) reconstruirMapa(sol, forceModo)
    else {
      setItensMapa({})
      setQtds({})
      setModo('editar')
    }
  }

  function escolherPeriodo(id: string) {
    aplicarPeriodo(id, solsExistentes)
  }

  async function recarregarSolicitacao(solId: string, forceModo?: 'editar' | 'revisar') {
    const { data: sol } = await api.get<Solicitacao>(`/solicitacoes/${solId}`)
    setSolAtual(sol)
    reconstruirMapa(sol, forceModo)
    return sol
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

  async function loadData(forceModo?: 'editar' | 'revisar', ignorarPeriodo = false) {
    setLoading(true)
    try {
      if (solId) {
        // Editar solicitação existente pelo ID
        const [rProd, rCat, rSol] = await Promise.all([
          api.get('/produtos', { params: { apenas_ativos: true } }),
          api.get('/categorias'),
          api.get(`/solicitacoes/${solId}`),
        ])
        const prods: Produto[]   = rProd.data
        const cats:  Categoria[] = rCat.data
        const sol: Solicitacao   = rSol.data
        setProdutos(prods)
        setCategorias(cats)
        setSolAtual(sol)
        if (sol.periodo_id) setPeriodoSel(sol.periodo_id)
        reconstruirMapa(sol, forceModo)
      } else {
        const rPer = await api.get('/periodos/abertos')
        const abertos: Periodo[] = rPer.data
        setPeriodos(abertos)
        if (abertos.length === 0) return

        const now = new Date()
        const [rProd, rCat, rSol] = await Promise.all([
          api.get('/produtos', { params: { apenas_ativos: true } }),
          api.get('/categorias'),
          api.get('/solicitacoes', { params: { mes: now.getMonth() + 1, ano: now.getFullYear() } }),
        ])
        const sols: Solicitacao[] = rSol.data
        setProdutos(rProd.data)
        setCategorias(rCat.data)
        setSolsExistentes(sols)

        const solIdAtual = solAtual?.id
        if (!ignorarPeriodo && periodoSel && abertos.some(p => p.id === periodoSel)) {
          aplicarPeriodo(periodoSel, sols, forceModo)
        } else if (solIdAtual) {
          const refreshed = sols.find(s => s.id === solIdAtual)
          if (refreshed) {
            setSolAtual(refreshed)
            reconstruirMapa(refreshed, forceModo)
          }
        }
      }
    } finally {
      setLoading(false)
    }
  }

  function reconstruirMapa(sol: Solicitacao, forceModo?: 'editar' | 'revisar') {
    const mapa: Record<string, ItemSolicitacao> = {}
    const qtdInit: Record<string, string> = {}
    const obsInit: Record<string, string> = {}
    for (const item of sol.itens ?? []) {
      if (item.produto_id) {
        mapa[item.produto_id] = item
        qtdInit[item.produto_id] = String(Number(item.quantidade_solicitada))
        if (item.observacao?.trim()) obsInit[item.produto_id] = item.observacao.trim()
      }
    }
    setItensMapa(mapa)
    setQtds(qtdInit)
    setObservacoes(obsInit)
    if (forceModo) {
      setModo(forceModo)
    } else if (solId) {
      // Abriu via /solicitacoes/:id/editar — ir direto ao formulário
      setModo('editar')
    } else if (Object.keys(mapa).length > 0) {
      setModo('revisar')
    } else {
      setModo('editar')
    }
  }

  useEffect(() => {
    const forcarNova = !solId && !!(location.state as { nova?: boolean })?.nova
    if (forcarNova) {
      resetNovaSolicitacao()
      navigate('.', { replace: true, state: {} })
    }
    loadData(undefined, forcarNova)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solId, location.key])

  useEffect(() => {
    Promise.all([
      api.get('/unidades'),
      api.get('/apresentacoes'),
    ]).then(([rUnid, rApres]) => {
      const unids = rUnid.data as OpcaoProduto[]
      setOpcoesUnid(unids)
      setOpcoesApres(rApres.data as OpcaoProduto[])
      setSugUnidadeId(prev => (prev && unids.some(u => u.id === prev)) ? prev : (unids[0]?.id ?? ''))
    }).catch(() => {})
  }, [])

  async function garantirSol(): Promise<Solicitacao> {
    if (solAtual) return solAtual
    const now = new Date()
    const r = await api.post('/solicitacoes', {
      mes: now.getMonth() + 1,
      ano: now.getFullYear(),
      periodo_id: periodoSel || undefined,
    })
    setSolAtual(r.data)
    return r.data
  }

  async function salvarTudo() {
    setSalvandoTudo(true)
    setError('')
    try {
      const sol = await garantirSol()
      const prodIds = new Set([...Object.keys(qtds), ...Object.keys(itensMapa)])

      const promises: Promise<unknown>[] = []
      for (const prodId of prodIds) {
        const qtdStr = qtds[prodId] ?? ''
        const qtdNum = parseDecimalInput(qtdStr)
        const item   = itensMapa[prodId]
        const obs    = observacoes[prodId]?.trim().slice(0, MAX_OBS_ITEM_SOLICITACAO) || null
        if (!qtdStr || qtdNum == null || qtdNum <= 0) {
          if (item) promises.push(api.delete(`/solicitacoes/${sol.id}/itens/${item.id}`))
        } else if (item) {
          promises.push(api.put(`/solicitacoes/${sol.id}/itens/${item.id}`, {
            quantidade_solicitada: qtdNum,
            observacao: obs,
          }))
        } else {
          promises.push(api.post(`/solicitacoes/${sol.id}/itens`, {
            produto_id: prodId,
            quantidade_solicitada: qtdNum,
            observacao: obs,
          }))
        }
      }
      await Promise.all(promises)
      await loadData('revisar')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSalvandoTudo(false)
    }
  }

  async function enviar() {
    if (!solAtual) return
    setShowConfirm(true)
  }

  async function confirmarEnvio() {
    if (!solAtual) return
    setEnviando(true)
    try {
      await api.put(`/solicitacoes/${solAtual.id}/status`, null, { params: { status: 'enviada' } })
      setShowConfirm(false)
      navigate('/solicitacoes')
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setEnviando(false) }
  }

  function payloadItemForaCatalogo(qtd: number) {
    const unid = opcoesUnid.find(u => u.id === sugUnidadeId)
    const apres = opcoesApres.find(a => a.id === sugApresentacaoId)
    return {
      produto_nome: sugNome.trim(),
      quantidade_solicitada: qtd,
      unidade_medida_id: sugUnidadeId || null,
      unidade_medida: unid?.nome ?? null,
      apresentacao_id: sugApresentacaoId || null,
      apresentacao: apres?.nome ?? null,
      categoria_id: sugCatId || null,
      observacao: sugObs.trim().slice(0, MAX_OBS_ITEM_SOLICITACAO) || null,
    }
  }

  async function adicionarSugestao() {
    if (!sugNome.trim()) return setSugError('Informe o nome do item')
    if (!sugUnidadeId) return setSugError('Selecione a unidade de medida')
    const sugQtdNum = parseDecimalInput(sugQtd)
    if (sugQtdNum == null || sugQtdNum <= 0) return setSugError('Quantidade inválida')
    setSavingSug(true); setSugError('')
    try {
      const sol = await garantirSol()
      await api.post(`/solicitacoes/${sol.id}/itens`, payloadItemForaCatalogo(sugQtdNum))
      setShowModal(false)
      resetFormSugestao()
      await recarregarSolicitacao(sol.id, 'revisar')
    } catch (e) { setSugError(getErrorMessage(e)) }
    finally { setSavingSug(false) }
  }

  function resetFormSugestao() {
    setSugNome('')
    setSugUnidadeId(opcoesUnid[0]?.id ?? '')
    setSugApresentacaoId('')
    setSugCatId('')
    setSugQtd('')
    setSugObs('')
  }

  function abrirEditarSugestao(item: ItemSolicitacao) {
    setEditSug(item)
    setSugNome(item.produto_nome ?? '')
    setSugUnidadeId(resolveUnidadeIdFromItem(item))
    setSugApresentacaoId(resolveApresentacaoIdFromItem(item))
    setSugCatId(item.categoria_id ?? '')
    setSugQtd(String(Number(item.quantidade_solicitada)))
    setSugObs(item.observacao?.trim() ?? '')
    setSugError('')
  }

  async function salvarEdicaoSugestao() {
    if (!editSug || !solAtual) return
    if (!sugNome.trim()) return setSugError('Informe o nome do item')
    if (!sugUnidadeId) return setSugError('Selecione a unidade de medida')
    const qtd = parseDecimalInput(sugQtd)
    if (qtd == null || qtd <= 0) return setSugError('Quantidade inválida')
    setSavingSug(true); setSugError('')
    try {
      await api.put(`/solicitacoes/${solAtual.id}/itens/${editSug.id}`, payloadItemForaCatalogo(qtd))
      setEditSug(null)
      resetFormSugestao()
      await recarregarSolicitacao(solAtual.id, 'revisar')
    } catch (e) { setSugError(getErrorMessage(e)) }
    finally { setSavingSug(false) }
  }

  async function confirmarExclusaoSug() {
    if (!solAtual || !excluirSug) return
    try {
      await api.delete(`/solicitacoes/${solAtual.id}/itens/${excluirSug.id}`)
      await recarregarSolicitacao(solAtual.id, 'revisar')
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setExcluirSug(null) }
  }

  function excluirSugestao(item: ItemSolicitacao) {
    if (!solAtual) return
    setExcluirSug(item)
  }

  const periodoAtivo = useMemo(() => {
    if (solAtual?.periodo) return solAtual.periodo
    return periodos.find(p => p.id === (solAtual?.periodo_id ?? periodoSel)) ?? null
  }, [solAtual, periodos, periodoSel])

  const categoriasVisiveis = useMemo(
    () => categoriasDoPeriodo(categorias, periodoAtivo),
    [categorias, periodoAtivo],
  )

  const produtosVisiveis = useMemo(() => {
    const ids = new Set(categoriasVisiveis.map(c => c.id))
    return produtos.filter(p => ids.has(p.categoria_id))
  }, [produtos, categoriasVisiveis])

  const prodsPorCat = useMemo(() => {
    const m: Record<string, Produto[]> = {}
    for (const p of produtosVisiveis) {
      if (!m[p.categoria_id]) m[p.categoria_id] = []
      m[p.categoria_id].push(p)
    }
    return m
  }, [produtosVisiveis])

  const buscaNorm = busca.trim().toLowerCase()
  const buscaGlobal = buscaNorm.length > 0

  /** Lista por categoria: sem busca = só a aba ativa; com busca = todas as categorias que tiverem match */
  const gruposEdicao = useMemo(() => {
    const match = (p: Produto) =>
      p.nome.toLowerCase().includes(buscaNorm) ||
      (p.apresentacao ?? '').toLowerCase().includes(buscaNorm)

    if (!buscaGlobal) {
      const cat = categoriasVisiveis.find(c => c.id === abaAtiva)
      const produtos = prodsPorCat[abaAtiva] ?? []
      if (!cat || produtos.length === 0) return []
      return [{ cat, produtos }]
    }

    return categoriasVisiveis
      .map(cat => ({
        cat,
        produtos: (prodsPorCat[cat.id] ?? []).filter(match),
      }))
      .filter(g => g.produtos.length > 0)
  }, [buscaGlobal, buscaNorm, abaAtiva, prodsPorCat, categoriasVisiveis])

  const sugestoesManuais = useMemo(() =>
    (solAtual?.itens ?? []).filter(i => i.sugerido && i.sugestao_status !== 'aprovada')
  , [solAtual])

  // Itens do catálogo salvos, agrupados por categoria para a revisão
  const itensPorCat = useMemo(() => {
    const m: Record<string, { cat: Categoria; itens: Array<{ item: ItemSolicitacao; prod: Produto }> }> = {}
    for (const [prodId, item] of Object.entries(itensMapa)) {
      const prod = produtosVisiveis.find(p => p.id === prodId)
      if (!prod) continue
      const cat = categoriasVisiveis.find(c => c.id === prod.categoria_id)
      if (!cat) continue
      if (!m[cat.id]) m[cat.id] = { cat, itens: [] }
      m[cat.id].itens.push({ item, prod })
    }
    return Object.values(m).sort((a, b) => a.cat.nome.localeCompare(b.cat.nome))
  }, [itensMapa, produtosVisiveis, categoriasVisiveis])

  useEffect(() => {
    if (categoriasVisiveis.length === 0) return
    if (!categoriasVisiveis.some(c => c.id === abaAtiva)) {
      setAbaAtiva(categoriasVisiveis[0].id)
    }
  }, [categoriasVisiveis, abaAtiva, periodoSel])

  const itensAbaRevisao = useMemo(() => {
    const grupo = itensPorCat.find(g => g.cat.id === abaAtiva)
    return grupo?.itens ?? []
  }, [itensPorCat, abaAtiva])

  useEffect(() => {
    if (modo !== 'revisar' || itensPorCat.length === 0) return
    const ids = itensPorCat.map(g => g.cat.id)
    if (!ids.includes(abaAtiva)) setAbaAtiva(ids[0])
  }, [modo, itensPorCat, abaAtiva])

  const STATUS_FINALIZADOS = ['aprovada', 'rejeitada']
  const totalItens  = Object.keys(itensMapa).length + sugestoesManuais.length
  const isReadOnly  = solAtual !== null && STATUS_FINALIZADOS.includes(solAtual.status)
  const jaEnviado   = solAtual?.status === 'enviada'
  const podeEnviar  = !isReadOnly && totalItens > 0
  const mostrarItemForaCatalogo = Boolean(periodoSel) && !isReadOnly

  const acoesProps: Omit<SolicitarBotoesProps, 'layout'> = {
    modo,
    periodoSel,
    isReadOnly,
    podeEnviar,
    jaEnviado,
    salvandoTudo,
    enviando,
    onSalvar: salvarTudo,
    onEditar: () => setModo('editar'),
    onEnviar: enviar,
  }

  function abrirItemForaCatalogo() {
    resetFormSugestao()
    setSugError('')
    setShowModal(true)
  }

  if (loading) return <div className="flex flex-col gap-4"><Card><LoadingSpinner/></Card></div>

  // Sem período aberto só bloqueia quando criando nova solicitação (sem ID)
  if (!solId && periodos.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <Card>
          <div className="px-6 py-10 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-full bg-stone-100 flex items-center justify-center">
              <CalendarOff size={26} className="text-stone-400"/>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-stone-800">Nenhum período de solicitação aberto</h2>
              <p className="text-sm text-stone-500 mt-1 max-w-sm">
                No momento não há período aberto para preencher solicitações.
                A coordenação/direção define quando as solicitações ficam disponíveis.
              </p>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  const tituloSolicitacaoTexto = periodoAtivo
    ? tituloSolicitacao({ periodo: periodoAtivo, mes: solAtual?.mes ?? new Date().getMonth() + 1, ano: solAtual?.ano ?? new Date().getFullYear() })
    : (periodoSel ? periodos.find(p => p.id === periodoSel)?.nome : null) ?? 'Nova solicitação'

  const contextoPeriodoAtivo = periodoAtivo ? contextoPeriodo(periodoAtivo) : null

  return (
    <div className="max-w-5xl mx-auto w-full flex flex-col gap-5">

      {/* Cabeçalho */}
      <Card>
        <div className="px-4 sm:px-6 py-4 flex flex-col gap-3 sm:gap-4">
          <div className="flex items-start gap-3 min-w-0">
            {solId && (
              <button
                onClick={() => navigate('/solicitacoes')}
                className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600 transition-colors shrink-0 mt-0.5"
              >
                <ArrowLeft size={18}/>
              </button>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 className="text-lg font-semibold text-stone-900 leading-snug">
                  {tituloSolicitacaoTexto}
                </h1>
                {solAtual && <StatusSolicitacaoBadge status={solAtual.status}/>}
              </div>
              {contextoPeriodoAtivo && (
                <p className="text-sm text-stone-600 mt-0.5 leading-relaxed">
                  {contextoPeriodoAtivo}
                </p>
              )}
              <p className="text-sm text-stone-500 mt-0.5 leading-relaxed">
                {!periodoSel && !solAtual
                  ? 'Escolha um período abaixo para começar'
                  : modo === 'editar'
                    ? 'Preencha as quantidades e salve para revisar'
                    : 'Revise os itens e envie a solicitação para análise'}
                {totalItens > 0 && (
                  <> · {totalItens} {totalItens === 1 ? 'item' : 'itens'}</>
                )}
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-3 shrink-0">
              <SolicitarBotoes {...acoesProps} layout="header"/>
            </div>
          </div>

          {modo === 'editar' && periodoSel && (
            <div className="sm:hidden">
              <SolicitarBotoes {...acoesProps} layout="footer"/>
            </div>
          )}

          {modo === 'revisar' && (
            <div className="sm:hidden">
              <SolicitarBotoes {...acoesProps} layout="footer"/>
            </div>
          )}
        </div>
      </Card>

      {error && <Alert type="error" message={error}/>}

      {/* Seleção de período — antes de escolher qual preencher */}
      {!solId && !periodoSel && periodos.length > 0 && (
        <div className="flex flex-col items-center gap-5 w-full">
          <div className="text-center">
            <h2 className="text-lg font-semibold text-stone-900">Períodos abertos</h2>
            <p className="text-sm text-stone-500 mt-1">Escolha qual solicitação deseja preencher</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
          {periodos.map(p => {
            const jaPreenchido = solsExistentes.some(s => s.periodo_id === p.id)
            return (
            <button
              key={p.id}
              type="button"
              onClick={() => escolherPeriodo(p.id)}
              className="flex flex-col items-center text-center p-5 rounded-xl border border-stone-200 bg-white hover:border-brand-300 hover:bg-brand-50/50 transition-colors"
            >
              <p className="font-semibold text-stone-900 text-base w-full">{p.nome}</p>
              <p className="text-sm text-stone-600 mt-1 w-full">{contextoPeriodo(p)}</p>
              {jaPreenchido && (
                <span className="mt-2 text-xs font-medium text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                  Já preenchido
                </span>
              )}
              {p.descricao && (
                <p className="text-sm text-stone-500 mt-2">{p.descricao}</p>
              )}
              {p.categorias && p.categorias.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-3 justify-center">
                  {p.categorias.map(c => (
                    <span key={c.id} className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">{c.nome}</span>
                  ))}
                </div>
              )}
              {p.aberto && (
                <span className="inline-block mt-3 text-xs font-medium text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Aberto agora</span>
              )}
            </button>
            )
          })}
          </div>
        </div>
      )}

      {/* ── MODO EDITAR ── */}
      {modo === 'editar' && periodoSel && (
        <>
        <Card>
          {/* Abas */}
          <div className="flex overflow-x-auto border-b border-stone-100 px-2">
            {categoriasVisiveis.map(c => {
              const cnt = Object.keys(qtds).filter(id => {
                const p = produtosVisiveis.find(pp => pp.id === id)
                return p?.categoria_id === c.id && (parseDecimalInput(qtds[id]) ?? 0) > 0
              }).length
              return (
                <button
                  key={c.id}
                  onClick={() => { setAbaAtiva(c.id); setBusca('') }}
                  className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                    abaAtiva === c.id
                      ? 'text-brand-600 border-brand-600'
                      : 'text-stone-500 border-transparent hover:text-stone-700'
                  }`}
                >
                  {c.nome}
                  {cnt > 0 && (
                    <span className="bg-brand-100 text-brand-700 text-xs font-semibold px-1.5 py-0.5 rounded-full leading-none">
                      {cnt}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Filtro */}
          <div className="px-6 py-3 border-b border-stone-100">
            <input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder={buscaGlobal
                ? 'Buscar em todos os insumos do período…'
                : `Filtrar em ${categoriasVisiveis.find(c => c.id === abaAtiva)?.nome ?? 'categoria'}…`}
              className="w-full px-3 py-1.5 text-sm border border-stone-300 rounded-lg bg-white placeholder-stone-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
            />
          </div>

          {/* Tabela */}
          {gruposEdicao.length === 0 ? (
            <EmptyState message={buscaGlobal ? 'Nenhum insumo encontrado com esse filtro.' : undefined}/>
          ) : (
            <div className="overflow-x-auto divide-y divide-stone-100">
              {gruposEdicao.map(({ cat, produtos }) => (
                <div key={cat.id}>
                  {buscaGlobal && (
                    <div className="px-4 sm:px-6 py-2 bg-stone-50 border-b border-stone-100 sticky top-0 z-[1]">
                      <p className="text-xs font-semibold text-stone-600 uppercase tracking-wide">{cat.nome}</p>
                    </div>
                  )}
                  <table className="w-full text-sm table-auto sm:table-fixed">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-left">
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-20">Qtd.</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide min-w-[9rem]">Produto</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-36 hidden sm:table-cell">Apresentação</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-20 hidden sm:table-cell">Unidade</th>
                        <th className="px-2 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-12 text-center">Obs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {produtos.map((p, idx) => {
                        const qtdLocal = qtds[p.id] ?? ''
                        const temQtd   = (parseDecimalInput(qtdLocal) ?? 0) > 0
                        const temObs   = Boolean(observacoes[p.id]?.trim())
                        const zebra    = idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'
                        return (
                          <tr key={p.id} className={`transition-colors border-b border-stone-100 last:border-0 ${temQtd ? 'bg-emerald-50' : zebra}`}>
                            <td className="px-4 py-1">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={qtdLocal}
                                onChange={e => setQtds(q => ({ ...q, [p.id]: e.target.value }))}
                                onBlur={e => {
                                  const n = parseDecimalInput(e.target.value)
                                  if (n != null && n > 0) {
                                    setQtds(q => ({ ...q, [p.id]: formatDecimalQuantity(n) }))
                                  }
                                }}
                                onKeyDown={e => {
                                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                                    e.preventDefault()
                                    const allInputs = Array.from(
                                      document.querySelectorAll<HTMLInputElement>('table input[inputmode="decimal"]')
                                    )
                                    const i = allInputs.indexOf(e.target as HTMLInputElement)
                                    const next = allInputs[e.key === 'ArrowDown' ? i + 1 : i - 1]
                                    if (next) { next.focus(); next.select() }
                                  }
                                }}
                                placeholder="0"
                                className={`w-16 text-center px-1.5 py-0.5 rounded border text-sm focus:outline-none focus:ring-1 ${
                                  temQtd
                                    ? 'border-emerald-400 bg-white text-emerald-800 font-semibold focus:ring-emerald-400'
                                    : 'border-stone-300 bg-white text-stone-700 focus:ring-brand-400 focus:border-brand-400'
                                }`}
                              />
                            </td>
                            <td className="px-4 py-1 min-w-0 align-top">
                              <ProdutoInsumoCelula
                                nome={p.nome}
                                apresentacao={p.apresentacao}
                                unidade={p.unidade_medida}
                                destacado={temQtd}
                                incluirUnidadeNoSubtitulo
                              />
                            </td>
                            <td className="px-4 py-1 text-stone-500 w-36 hidden sm:table-cell">{p.apresentacao || '—'}</td>
                            <td className="px-4 py-1 text-stone-500 hidden sm:table-cell">{p.unidade_medida}</td>
                            <td className="px-2 py-1 text-center">
                              <ObservacaoBotao
                                temObs={temObs}
                                onClick={() => setObsModal({ produtoId: p.id, produtoNome: p.nome, readOnly: false })}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          <div className="px-4 sm:px-6 py-3 border-t border-stone-100">
            <p className="text-xs text-stone-400">
              {Object.keys(qtds).filter(id => (parseDecimalInput(qtds[id]) ?? 0) > 0).length} item(s) preenchido(s)
            </p>
          </div>
        </Card>
        {sugestoesManuais.length > 0 && (
          <Card>
            <div className="px-4 sm:px-6 py-3 border-b border-stone-100 flex items-center gap-2">
              <Clock size={14} className="text-amber-500"/>
              <span className="text-sm font-semibold text-stone-700">Itens fora do catálogo</span>
            </div>
            <TabelaItensForaCatalogo
              itens={sugestoesManuais}
              showDocenteActions={!isReadOnly}
              onEdit={abrirEditarSugestao}
              onDelete={excluirSugestao}
              onObsClick={item => setObsModalSug({
                nome: item.produto_nome || 'Item',
                texto: item.observacao!.trim(),
              })}
            />
          </Card>
        )}
        {mostrarItemForaCatalogo && (
          <CardItemForaCatalogo onClick={abrirItemForaCatalogo} />
        )}

        <FormActionsBar
          hint={modo === 'editar'
            ? 'Revise as quantidades acima e salve para continuar.'
            : 'Confira os itens antes de enviar para análise.'}
        >
          <SolicitarBotoes {...acoesProps} layout="footer"/>
        </FormActionsBar>
        </>
      )}

      {/* ── MODO REVISAR ── */}
      {modo === 'revisar' && periodoSel && (
        <>
          {itensPorCat.length === 0 && sugestoesManuais.length === 0 ? (
            <Card>
              <div className="px-6 py-8 flex flex-col items-center gap-3 text-center">
                <p className="text-sm text-stone-500">Nenhum item solicitado. Clique em <strong>Editar</strong> para adicionar itens.</p>
              </div>
            </Card>
          ) : itensPorCat.length > 0 && (
            <Card>
              {/* Abas por categoria */}
              <div className="flex overflow-x-auto border-b border-stone-100 px-2">
                {itensPorCat.map(({ cat, itens }) => (
                  <button
                    key={cat.id}
                    onClick={() => setAbaAtiva(cat.id)}
                    className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                      abaAtiva === cat.id
                        ? 'text-brand-600 border-brand-600'
                        : 'text-stone-500 border-transparent hover:text-stone-700'
                    }`}
                  >
                    {cat.nome}
                    <span className={`text-xs font-semibold px-1.5 py-0.5 rounded-full leading-none ${
                      abaAtiva === cat.id ? 'bg-brand-100 text-brand-700' : 'bg-stone-100 text-stone-500'
                    }`}>
                      {itens.length}
                    </span>
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm table-auto sm:table-fixed">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-left">
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide min-w-[9rem]">Produto</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-36 hidden sm:table-cell">Apresentação</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-24 text-right">Qtd.</th>
                      <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-20">Un.</th>
                      <th className="px-2 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-12 text-center">Obs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itensAbaRevisao.map(({ item, prod }, idx) => {
                      const obs = observacoes[prod.id] ?? item.observacao ?? ''
                      const temObs = Boolean(obs.trim())
                      return (
                      <tr key={item.id} className={`border-b border-stone-100 last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'}`}>
                        <td className="px-4 py-1 min-w-0 align-top">
                          <ProdutoInsumoCelula
                            nome={prod.nome}
                            apresentacao={prod.apresentacao}
                          />
                        </td>
                        <td className="px-4 py-1 text-stone-500 w-36 hidden sm:table-cell">{prod.apresentacao || '—'}</td>
                        <td className="px-4 py-1 text-right font-semibold text-emerald-700 tabular-nums">
                          {Number(item.quantidade_solicitada)}
                        </td>
                        <td className="px-4 py-1 text-stone-500">{prod.unidade_medida}</td>
                        <td className="px-2 py-1 text-center">
                          {temObs && (
                            <ObservacaoBotao
                              temObs
                              onClick={() => setObsModal({ produtoId: prod.id, produtoNome: prod.nome, readOnly: true })}
                            />
                          )}
                        </td>
                      </tr>
                    )})}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Itens fora do catálogo na revisão */}
          {sugestoesManuais.length > 0 && (
            <Card>
              <div className="px-6 py-3 border-b border-stone-100 flex items-center gap-2">
                <Clock size={14} className="text-amber-500"/>
                <span className="text-sm font-semibold text-stone-700">Itens fora do catálogo</span>
              </div>
              <TabelaItensForaCatalogo
                itens={sugestoesManuais}
                showDocenteActions={!isReadOnly}
                onEdit={abrirEditarSugestao}
                onDelete={excluirSugestao}
                onObsClick={item => setObsModalSug({
                  nome: item.produto_nome || 'Item',
                  texto: item.observacao!.trim(),
                })}
              />
            </Card>
          )}

          {/* Adicionar item fora do catálogo — ao final da lista */}
          {mostrarItemForaCatalogo && (
            <CardItemForaCatalogo onClick={abrirItemForaCatalogo} />
          )}

          <FormActionsBar hint="Confira os itens antes de enviar para análise.">
            <SolicitarBotoes {...acoesProps} layout="footer"/>
          </FormActionsBar>
        </>
      )}

      {/* Modal item não encontrado */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Adicionar item fora do catálogo"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancelar</Button>
            <Button onClick={adicionarSugestao} loading={savingSug}>Adicionar à solicitação</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
            O item será incluído na sua solicitação como <strong>pendente</strong> e enviado
            para aprovação da coordenação para entrar no catálogo oficial.
          </div>

          {sugError && <Alert type="error" message={sugError}/>}

          <Input
            label="Nome do item *"
            value={sugNome}
            onChange={e => setSugNome(e.target.value)}
            placeholder="Ex: Molho de Ostra"
            autoFocus
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Quantidade *"
              type="text"
              inputMode="decimal"
              value={sugQtd}
              onChange={e => setSugQtd(e.target.value)}
              onBlur={e => {
                const n = parseDecimalInput(e.target.value)
                if (n != null && n > 0) setSugQtd(formatDecimalQuantity(n))
              }}
              placeholder="Ex: 2 ou 1,5"
            />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-stone-700">Unidade *</label>
              <select
                value={sugUnidadeId}
                onChange={e => setSugUnidadeId(e.target.value)}
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
              >
                {opcoesUnid.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-stone-700">Apresentação</label>
            <select
              value={sugApresentacaoId}
              onChange={e => setSugApresentacaoId(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
            >
              <option value="">Nenhuma / não se aplica</option>
              {opcoesApres.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-stone-700">Categoria sugerida</label>
            <select
              value={sugCatId}
              onChange={e => setSugCatId(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
            >
              <option value="">Selecione (opcional)</option>
              {categoriasVisiveis.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>

          <Input
            label={`Observação (máx. ${MAX_OBS_ITEM_SOLICITACAO} caracteres)`}
            value={sugObs}
            onChange={e => setSugObs(e.target.value.slice(0, MAX_OBS_ITEM_SOLICITACAO))}
            placeholder="Ex: Marca Neugebauer"
            maxLength={MAX_OBS_ITEM_SOLICITACAO}
          />
        </div>
      </Modal>

      <Modal
        open={!!editSug}
        onClose={() => { setEditSug(null); resetFormSugestao(); setSugError('') }}
        title="Editar item fora do catálogo"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setEditSug(null); resetFormSugestao(); setSugError('') }}>Cancelar</Button>
            <Button onClick={salvarEdicaoSugestao} loading={savingSug}>Salvar alterações</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {sugError && <Alert type="error" message={sugError}/>}
          <Input label="Nome do item *" value={sugNome} onChange={e => setSugNome(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Quantidade *"
              type="text"
              inputMode="decimal"
              value={sugQtd}
              onChange={e => setSugQtd(e.target.value)}
            />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-stone-700">Unidade *</label>
              <select
                value={sugUnidadeId}
                onChange={e => setSugUnidadeId(e.target.value)}
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
              >
                {opcoesUnid.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-stone-700">Apresentação</label>
            <select
              value={sugApresentacaoId}
              onChange={e => setSugApresentacaoId(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
            >
              <option value="">Nenhuma / não se aplica</option>
              {opcoesApres.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-stone-700">Categoria sugerida</label>
            <select
              value={sugCatId}
              onChange={e => setSugCatId(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
            >
              <option value="">Selecione (opcional)</option>
              {categoriasVisiveis.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <Input
            label={`Observação (máx. ${MAX_OBS_ITEM_SOLICITACAO} caracteres)`}
            value={sugObs}
            onChange={e => setSugObs(e.target.value.slice(0, MAX_OBS_ITEM_SOLICITACAO))}
            maxLength={MAX_OBS_ITEM_SOLICITACAO}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={confirmarEnvio}
        title={jaEnviado ? 'Reenviar solicitação?' : 'Enviar solicitação?'}
        description={
          jaEnviado
            ? `A solicitação "${tituloSolicitacaoTexto}" já foi enviada. Deseja confirmá-la novamente com as alterações feitas?`
            : `A solicitação "${tituloSolicitacaoTexto}" será enviada para análise da coordenação/direção.`
        }
        confirmLabel={jaEnviado ? 'Sim, reenviar' : 'Sim, enviar'}
      />

      <ConfirmDialog
        open={!!excluirSug}
        onClose={() => setExcluirSug(null)}
        onConfirm={confirmarExclusaoSug}
        title="Remover item?"
        description={excluirSug ? `"${excluirSug.produto_nome}" será removido da solicitação.` : ''}
        confirmLabel="Sim, remover"
        variant="danger"
      />

      {obsModalSug && (
        <ItemObservacaoModal
          open
          produtoNome={obsModalSug.nome}
          value={obsModalSug.texto}
          readOnly
          onClose={() => setObsModalSug(null)}
        />
      )}

      {obsModal && (
        <ItemObservacaoModal
          open
          produtoNome={obsModal.produtoNome}
          value={observacoes[obsModal.produtoId] ?? ''}
          readOnly={obsModal.readOnly}
          onFechar={v => {
            if (obsModal.readOnly) return
            const texto = v.slice(0, MAX_OBS_ITEM_SOLICITACAO)
            setObservacoes(prev => {
              const next = { ...prev }
              if (texto) next[obsModal.produtoId] = texto
              else delete next[obsModal.produtoId]
              return next
            })
          }}
          onClose={() => setObsModal(null)}
        />
      )}
    </div>
  )
}

export default Solicitar
