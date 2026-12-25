/**
 * Página: SolicitarDetalhe.
 */
﻿import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Pencil, Clock, ArrowLeftRight, Printer, Search } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Solicitacao, ItemSolicitacao, Categoria, OpcaoProduto, Periodo, Produto } from '../types'
import { Card, LoadingSpinner, Alert, Button, StatusSolicitacaoBadge, Badge, Modal, Input, ConfirmDialog } from '../components/ui'
import { ItemObservacaoModal, ObservacaoBotao, MAX_OBS_ITEM_SOLICITACAO } from '../components/ItemObservacaoModal'
import { useAuth } from '../context/AuthContext'
import { groupItensSolicitacaoPorCategoria } from '../utils/groupByCategoria'
import { totaisPorUnidade } from '../utils/totaisPorUnidade'
import { tituloSolicitacao, contextoSolicitacao } from '../utils/periodoLabel'
import { parseDecimalInput } from '../utils/masks'
import { TabelaItensForaCatalogo } from '../components/TabelaItensForaCatalogo'
import { ProdutoInsumoCelula } from '../components/ProdutoInsumoCelula'
import { isPerfilSolicitante } from '../utils/perfil'
import { exportarListaInsumosSolicitacao, geradorFromUsuario } from '../utils/listaInsumosPdf'

function categoriasDoPeriodo(todas: Categoria[], periodo?: Periodo | null): Categoria[] {
  const restritas = periodo?.categorias
  if (!restritas?.length) return todas
  const ids = new Set(restritas.map(c => c.id))
  return todas.filter(c => ids.has(c.id))
}

function labelStatusDocente(status: string, enviadaFornecedor?: boolean): string {
  if (status === 'rejeitada') return 'Rejeitado'
  if (status === 'aprovada' || enviadaFornecedor) return 'Aprovado'
  if (status === 'enviada' || status === 'em_analise') return 'Enviado para análise'
  if (status === 'rascunho') return 'Rascunho'
  return status
}

function variantStatusDocente(status: string): 'default' | 'info' | 'success' | 'danger' {
  if (status === 'rejeitada') return 'danger'
  if (status === 'aprovada') return 'success'
  if (status === 'enviada' || status === 'em_analise') return 'info'
  return 'default'
}

export default function SolicitarDetalhe() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { usuario, canAprovarSolicitacaoDocente, canGerenciarProvisorios } = useAuth()
  const isSolicitante = isPerfilSolicitante(usuario?.perfil)

  const [sol,      setSol]      = useState<Solicitacao | null>(null)
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState('')
  const [abaAtiva, setAbaAtiva] = useState('')
  const [obsModal, setObsModal] = useState<{ nome: string; texto: string } | null>(null)
  const [opcoesUnid, setOpcoesUnid] = useState<OpcaoProduto[]>([])
  const [opcoesApres, setOpcoesApres] = useState<OpcaoProduto[]>([])
  const [todasCategorias, setTodasCategorias] = useState<Categoria[]>([])
  const [editSug, setEditSug] = useState<ItemSolicitacao | null>(null)
  const [excluirSug, setExcluirSug] = useState<ItemSolicitacao | null>(null)
  const [sugNome, setSugNome] = useState('')
  const [sugUnidadeId, setSugUnidadeId] = useState('')
  const [sugApresentacaoId, setSugApresentacaoId] = useState('')
  const [sugCatId, setSugCatId] = useState('')
  const [sugQtd, setSugQtd] = useState('')
  const [sugObs, setSugObs] = useState('')
  const [sugError, setSugError] = useState('')
  const [savingSug, setSavingSug] = useState(false)
  const [aprovarItem, setAprovarItem] = useState<ItemSolicitacao | null>(null)
  const [aprovarNome, setAprovarNome] = useState('')
  const [aprovarUnidadeId, setAprovarUnidadeId] = useState('')
  const [aprovarApresentacaoId, setAprovarApresentacaoId] = useState('')
  const [aprovarError, setAprovarError] = useState('')
  const [buscaProduto, setBuscaProduto] = useState('')
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [criarNovo, setCriarNovo] = useState(false)
  const [criarNovoCatId, setCriarNovoCatId] = useState('')
  const [salvandoAprovar, setSalvandoAprovar] = useState(false)

  const ehMinhaSolicitacao = !!sol && !!usuario && sol.docente_id === usuario.id
  const visaoPessoal = isSolicitante && ehMinhaSolicitacao

  function recarregarSolicitacao() {
    if (!id) return Promise.resolve()
    return api.get(`/solicitacoes/${id}`)
      .then(r => setSol(r.data))
      .catch(e => setError(getErrorMessage(e)))
  }

  const precisaOpcoesItensFora = isSolicitante || canGerenciarProvisorios

  useEffect(() => {
    if (!precisaOpcoesItensFora || !id) return
    Promise.allSettled([
      api.get('/unidades'),
      api.get('/apresentacoes'),
      api.get('/categorias'),
    ]).then(([rU, rA, rC]) => {
      if (rU.status === 'fulfilled') setOpcoesUnid(rU.value.data)
      if (rA.status === 'fulfilled') setOpcoesApres(rA.value.data)
      if (rC.status === 'fulfilled') setTodasCategorias(rC.value.data)
    })
  }, [precisaOpcoesItensFora, id])

  useEffect(() => {
    if (!aprovarItem) return
    setBuscaProduto('')
    setProdutos([])
    setCriarNovo(false)
    setAprovarError('')
    setCriarNovoCatId(aprovarItem.categoria_id ?? '')
    setAprovarNome(aprovarItem.produto_nome ?? aprovarItem.produto?.nome ?? '')
    setAprovarUnidadeId(aprovarItem.unidade_medida_id ?? opcoesUnid[0]?.id ?? '')
    setAprovarApresentacaoId(aprovarItem.apresentacao_id ?? '')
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

  useEffect(() => {
    if (!id) return
    api.get(`/solicitacoes/${id}`)
      .then(r => {
        setSol(r.data)
        const primeiroItem = (r.data as Solicitacao).itens.find(i => !i.sugerido && i.produto?.categoria?.id)
        if (primeiroItem?.produto?.categoria?.id) {
          setAbaAtiva(primeiroItem.produto.categoria.id)
        }
      })
      .catch(e => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [id])

  const categoriasVisiveis = useMemo(
    () => categoriasDoPeriodo(todasCategorias, sol?.periodo ?? null),
    [todasCategorias, sol?.periodo],
  )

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

  function resetFormSugestao() {
    setSugNome('')
    setSugUnidadeId(opcoesUnid[0]?.id ?? '')
    setSugApresentacaoId('')
    setSugCatId('')
    setSugQtd('')
    setSugObs('')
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
    if (!editSug || !sol) return
    if (!sugNome.trim()) return setSugError('Informe o nome do item')
    if (!sugUnidadeId) return setSugError('Selecione a unidade de medida')
    const qtd = parseDecimalInput(sugQtd)
    if (qtd == null || qtd <= 0) return setSugError('Quantidade inválida')
    setSavingSug(true)
    setSugError('')
    try {
      await api.put(`/solicitacoes/${sol.id}/itens/${editSug.id}`, payloadItemForaCatalogo(qtd))
      setEditSug(null)
      resetFormSugestao()
      await recarregarSolicitacao()
    } catch (e) { setSugError(getErrorMessage(e)) }
    finally { setSavingSug(false) }
  }

  async function confirmarExclusaoSug() {
    if (!sol || !excluirSug) return
    try {
      await api.delete(`/solicitacoes/${sol.id}/itens/${excluirSug.id}`)
      await recarregarSolicitacao()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setExcluirSug(null) }
  }

  function excluirSugestao(item: ItemSolicitacao) {
    setExcluirSug(item)
  }

  async function aprovarItemSugestao() {
    if (!aprovarItem || !sol) return
    setSalvandoAprovar(true)
    setAprovarError('')
    try {
      if (criarNovo) {
        if (!criarNovoCatId) {
          setAprovarError('Selecione uma categoria para o novo produto')
          return
        }
        if (!aprovarUnidadeId) {
          setAprovarError('Selecione a unidade de medida')
          return
        }
        await api.put(`/solicitacoes/${sol.id}/itens/${aprovarItem.id}/aprovar-sugestao`, {
          criar_produto: true,
          nome: aprovarNome.trim() || aprovarItem.produto_nome,
          categoria_id: criarNovoCatId,
          unidade_medida_id: aprovarUnidadeId,
          apresentacao_id: aprovarApresentacaoId || null,
        })
      } else {
        const produtoId = produtos.length === 1 ? produtos[0].id : buscaProduto
        if (!produtoId) {
          setAprovarError('Selecione um produto ou marque "Criar novo produto automaticamente"')
          return
        }
        await api.put(`/solicitacoes/${sol.id}/itens/${aprovarItem.id}/aprovar-sugestao`, {
          produto_id: produtoId,
        })
      }
      setAprovarItem(null)
      await recarregarSolicitacao()
    } catch (e) { setAprovarError(getErrorMessage(e)) }
    finally { setSalvandoAprovar(false) }
  }

  async function rejeitarItemSugestao(itemId: string) {
    if (!sol) return
    try {
      await api.put(`/solicitacoes/${sol.id}/itens/${itemId}/rejeitar-sugestao`)
      await recarregarSolicitacao()
    } catch (e) { setError(getErrorMessage(e)) }
  }

  const categorias = useMemo(
    () => groupItensSolicitacaoPorCategoria(sol?.itens ?? []),
    [sol],
  )

  const itensSugeridos = useMemo(() =>
    (sol?.itens ?? []).filter(i => i.sugerido)
  , [sol])

  const itensAba = categorias.find(c => c.id === abaAtiva)?.itens ?? []

  const STATUS_EDITAVEIS = ['rascunho', 'enviada']
  const podeEditar = sol && STATUS_EDITAVEIS.includes(sol.status)
  const podeMovimentar = visaoPessoal && sol && ['enviada', 'em_analise', 'aprovada'].includes(sol.status)
  const podeImprimir = !!sol && sol.itens.length > 0 && (visaoPessoal || canAprovarSolicitacaoDocente)

  if (loading) return <div className="flex flex-col gap-4"><Card><LoadingSpinner/></Card></div>
  if (error)   return <Alert type="error" message={error}/>
  if (!sol)    return <Alert type="error" message="Solicitação não encontrada"/>

  return (
    <div className="max-w-5xl mx-auto w-full flex flex-col gap-5">

      {/* Cabeçalho */}
      <Card>
        <div className="px-4 sm:px-6 py-4 flex flex-col gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <button
              onClick={() => navigate('/solicitacoes')}
              className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600 transition-colors shrink-0 mt-0.5"
            >
              <ArrowLeft size={18}/>
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 className="text-lg font-semibold text-stone-900 leading-snug">
                  {tituloSolicitacao(sol)}
                </h1>
                {visaoPessoal ? (
                  <Badge variant={variantStatusDocente(sol.status)}>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="shrink-0"/>
                      {labelStatusDocente(sol.status, sol.status === 'aprovada')}
                    </span>
                  </Badge>
                ) : (
                  <StatusSolicitacaoBadge status={sol.status}/>
                )}
              </div>
              {contextoSolicitacao(sol) && (
                <p className="text-sm text-stone-600 mt-1 leading-relaxed">
                  {contextoSolicitacao(sol)}
                </p>
              )}
              <p className="text-sm text-stone-500 mt-0.5">
                {sol.itens.length} {sol.itens.length === 1 ? 'item' : 'itens'} solicitados
                {!visaoPessoal && sol.docente?.nome && ` · ${sol.docente.nome}`}
              </p>
            </div>
          </div>

          {((podeEditar && visaoPessoal) || podeMovimentar || podeImprimir) && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:ml-auto sm:max-w-md">
              {podeImprimir && (
                <Button
                  className="w-full justify-center min-h-10 px-3 text-sm col-span-2 sm:col-span-1"
                  icon={<Printer size={15}/>}
                  variant="secondary"
                  onClick={() => exportarListaInsumosSolicitacao(sol, geradorFromUsuario(usuario), ehMinhaSolicitacao)}
                >
                  Imprimir
                </Button>
              )}
              {podeEditar && visaoPessoal && (
                <Button
                  className="w-full justify-center min-h-10 px-3 text-sm"
                  icon={<Pencil size={15}/>}
                  variant="secondary"
                  onClick={() => navigate(`/solicitacoes/${sol.id}/editar`)}
                >
                  Editar
                </Button>
              )}
              {podeMovimentar && (
                <Button
                  className={`w-full justify-center min-h-10 px-3 text-sm ${podeEditar && visaoPessoal ? '' : 'col-span-2 sm:col-span-1'}`}
                  icon={<ArrowLeftRight size={15}/>}
                  variant="secondary"
                  onClick={() => navigate(`/movimentacao?solicitacao=${sol.id}`)}
                >
                  Solicitar separação
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Tabela por categoria com abas */}
      {categorias.length > 0 && (
        <Card>
          {/* Abas */}
          <div className="flex overflow-x-auto border-b border-stone-100 px-2">
            {categorias.map(cat => (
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
                  {cat.itens.length}
                </span>
              </button>
            ))}
          </div>

          {/* Tabela da aba ativa */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-auto sm:table-fixed">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-left">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide min-w-[9rem]">Produto</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-36 hidden sm:table-cell">Apresentação</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-24 text-right">Qtd.</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-20">Un.</th>
                  {!visaoPessoal && (
                    <>
                      <th className="px-3 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-normal whitespace-nowrap w-32 text-right">Do estoque</th>
                      <th className="px-3 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-normal whitespace-nowrap w-32 text-right">A comprar</th>
                    </>
                  )}
                  <th className="px-2 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide w-12 text-center">Obs</th>
                </tr>
              </thead>
              <tbody>
                {itensAba.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={`border-b border-stone-100 last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-stone-50/60'}`}
                  >
                    <td className="px-4 py-1 min-w-0 align-top">
                      <ProdutoInsumoCelula
                        nome={item.produto?.nome || '—'}
                        apresentacao={item.produto?.apresentacao}
                      />
                    </td>
                    <td className="px-4 py-1 text-stone-500 w-36 hidden sm:table-cell">{item.produto?.apresentacao || '—'}</td>
                    <td className="px-4 py-1 text-right font-semibold text-emerald-700 tabular-nums">
                      {Number(item.quantidade_solicitada)}
                    </td>
                    <td className="px-4 py-1 text-stone-500">{item.produto?.unidade_medida}</td>
                    {!visaoPessoal && (
                      <>
                        <td className="px-3 py-1 text-right text-emerald-600 tabular-nums">
                          {Number(item.quantidade_estoque) > 0
                            ? <span className="font-medium">{Number(item.quantidade_estoque)}</span>
                            : <span className="text-stone-300">—</span>}
                        </td>
                        <td className="px-3 py-1 text-right tabular-nums">
                          {Number(item.quantidade_comprar) > 0
                            ? <span className="font-semibold text-brand-700">{Number(item.quantidade_comprar)}</span>
                            : <span className="text-stone-300">—</span>}
                        </td>
                      </>
                    )}
                    <td className="px-2 py-1 text-center">
                      {item.observacao?.trim() && (
                        <ObservacaoBotao
                          temObs
                          onClick={() => setObsModal({
                            nome: item.produto?.nome ?? 'Produto',
                            texto: item.observacao!.trim(),
                          })}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Resumo por unidade de medida */}
          {!visaoPessoal && itensAba.length > 0 && (
            <div className="px-4 sm:px-6 py-3 border-t border-stone-100 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-1 text-xs text-stone-500 bg-stone-50/50">
              <span className="min-w-0">
                <span className="text-stone-400">Solicitado: </span>
                <strong className="text-stone-700">{totaisPorUnidade(itensAba, 'quantidade_solicitada')}</strong>
              </span>
              <span className="min-w-0">
                <span className="text-stone-400">Do estoque: </span>
                <strong className="text-emerald-700">{totaisPorUnidade(itensAba, 'quantidade_estoque')}</strong>
              </span>
              <span className="min-w-0">
                <span className="text-stone-400">A comprar: </span>
                <strong className="text-brand-700">{totaisPorUnidade(itensAba, 'quantidade_comprar')}</strong>
              </span>
            </div>
          )}
        </Card>
      )}

      {/* Itens fora do catálogo */}
      {itensSugeridos.length > 0 && (
        <Card>
          <div className="px-6 py-3 border-b border-stone-100 flex items-center gap-2">
            <Clock size={14} className="text-amber-500"/>
            <span className="text-sm font-semibold text-stone-700">Itens fora do catálogo</span>
          </div>
          <TabelaItensForaCatalogo
            itens={itensSugeridos}
            showDocenteActions={!!(podeEditar && visaoPessoal)}
            showDirecaoActions={canGerenciarProvisorios && !visaoPessoal}
            onEdit={abrirEditarSugestao}
            onDelete={excluirSugestao}
            onApprove={item => setAprovarItem(item)}
            onReject={item => rejeitarItemSugestao(item.id)}
            onObsClick={item => setObsModal({
              nome: item.produto_nome || item.produto?.nome || 'Item',
              texto: item.observacao!.trim(),
            })}
          />
        </Card>
      )}

      {obsModal && (
        <ItemObservacaoModal
          open
          produtoNome={obsModal.nome}
          value={obsModal.texto}
          readOnly
          onClose={() => setObsModal(null)}
        />
      )}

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
        open={!!excluirSug}
        onClose={() => setExcluirSug(null)}
        onConfirm={confirmarExclusaoSug}
        title="Remover item?"
        description={excluirSug ? `"${excluirSug.produto_nome}" será removido da solicitação.` : ''}
        confirmLabel="Sim, remover"
        variant="danger"
      />

      <Modal
        open={!!aprovarItem}
        onClose={() => setAprovarItem(null)}
        title="Aprovar item provisório"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAprovarItem(null)}>Cancelar</Button>
            <Button onClick={aprovarItemSugestao} loading={salvandoAprovar}>Confirmar</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {aprovarError && <Alert type="error" message={aprovarError}/>}
          <p className="text-sm text-stone-600">
            Item sugerido: <strong>{aprovarItem?.produto_nome || aprovarItem?.produto?.nome}</strong>
          </p>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={criarNovo}
              onChange={e => {
                setCriarNovo(e.target.checked)
                setCriarNovoCatId(aprovarItem?.categoria_id ?? '')
              }}
              className="rounded border-stone-300"
            />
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
                <label className="text-sm font-medium text-stone-700">Categoria do novo produto *</label>
                <select
                  value={criarNovoCatId}
                  onChange={e => setCriarNovoCatId(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
                >
                  <option value="">Selecione a categoria...</option>
                  {categoriasVisiveis.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-stone-700">Unidade de medida *</label>
                  <select
                    value={aprovarUnidadeId}
                    onChange={e => setAprovarUnidadeId(e.target.value)}
                    className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
                  >
                    {opcoesUnid.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-stone-700">Apresentação</label>
                  <select
                    value={aprovarApresentacaoId}
                    onChange={e => setAprovarApresentacaoId(e.target.value)}
                    className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500"
                  >
                    <option value="">Nenhuma</option>
                    {opcoesApres.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}
          {!criarNovo && (
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Vincular a produto existente</label>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"/>
                <input
                  value={buscaProduto}
                  onChange={e => setBuscaProduto(e.target.value)}
                  placeholder="Buscar produto..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-stone-300 rounded-lg bg-white outline-none focus:border-brand-500"
                />
              </div>
              {produtos.length > 0 && (
                <div className="mt-2 border border-stone-200 rounded-lg overflow-hidden">
                  {produtos.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setBuscaProduto(p.id); setProdutos([p]) }}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-stone-50 flex items-center justify-between ${buscaProduto === p.id ? 'bg-brand-50 text-brand-700' : ''}`}
                    >
                      <span>{p.nome}</span>
                      <span className="text-xs text-stone-400">{p.unidade_medida}</span>
                    </button>
                  ))}
                </div>
              )}
              {buscaProduto && produtos.length === 0 && (
                <p className="text-xs text-stone-400 mt-1">Nenhum produto encontrado. Marque &quot;Criar novo&quot; acima.</p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}