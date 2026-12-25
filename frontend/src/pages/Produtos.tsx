/**
 * Página: Produtos.
 */
import { useEffect, useState, useMemo } from 'react'
import { Plus, Search, Pencil, Trash2, ArrowLeft, Tag } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Produto, Categoria, OpcaoProduto } from '../types'
import { Button, Card, CardHeader, Input, Select, Modal, EmptyState, LoadingSpinner, Alert, Badge, Pagination, ConfirmDialog, AlertDialog } from '../components/ui'
import { useAuth } from '../context/AuthContext'

const OPCOES_POR_PAGINA = [10, 20, 30]

export default function Produtos() {
  const { canEditCatalogo } = useAuth()
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [apresentacoes, setApresentacoes] = useState<OpcaoProduto[]>([])
  const [unidades, setUnidades] = useState<OpcaoProduto[]>([])
  const [categoriaSel, setCategoriaSel] = useState<Categoria | null>(null)
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [buscaGlobalInput, setBuscaGlobalInput] = useState('')
  const [buscaGlobal, setBuscaGlobal] = useState('')
  const [apresFiltro, setApresFiltro] = useState('')
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState(10)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState<Produto | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [excluirDlg, setExcluirDlg] = useState<Produto | null>(null)
  const [alertDlg, setAlertDlg] = useState<{ title: string; description?: string } | null>(null)
  const [form, setForm] = useState({
    nome: '',
    apresentacao_id: '',
    unidade_medida_id: '',
    categoria_id: '',
    ativo: true,
  })

  function load() {
    setLoading(true)
    Promise.allSettled([
      api.get('/produtos', { params: { apenas_ativos: false } }),
      api.get('/categorias'),
      api.get('/apresentacoes'),
      api.get('/unidades'),
    ]).then(([rProd, rCat, rApres, rUnid]) => {
      if (rProd.status === 'fulfilled') setProdutos(rProd.value.data)
      if (rCat.status === 'fulfilled') setCategorias(rCat.value.data)
      if (rApres.status === 'fulfilled') setApresentacoes(rApres.value.data)
      if (rUnid.status === 'fulfilled') setUnidades(rUnid.value.data)
    }).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const contagemPorCategoria = useMemo(() => {
    const map: Record<string, number> = {}
    for (const p of produtos) {
      map[p.categoria_id] = (map[p.categoria_id] || 0) + 1
    }
    return map
  }, [produtos])

  const nomeCategoria = useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of categorias) map[c.id] = c.nome
    return map
  }, [categorias])

  const resultadosGlobais = useMemo(() => {
    const q = buscaGlobal.trim().toLowerCase()
    if (!q) return []
    return produtos.filter(p => {
      const cat = nomeCategoria[p.categoria_id] ?? p.categoria?.nome ?? ''
      return (
        p.nome.toLowerCase().includes(q) ||
        (p.apresentacao ?? '').toLowerCase().includes(q) ||
        (p.unidade_medida ?? '').toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q)
      )
    })
  }, [produtos, buscaGlobal, nomeCategoria])

  const totalPaginasGlobal = Math.max(1, Math.ceil(resultadosGlobais.length / porPagina))
  const paginaGlobal = Math.min(pagina, totalPaginasGlobal)
  const paginadosGlobal = resultadosGlobais.slice(
    (paginaGlobal - 1) * porPagina,
    paginaGlobal * porPagina,
  )

  function aplicarBuscaGlobal() {
    setBuscaGlobal(buscaGlobalInput.trim())
    setPagina(1)
  }

  function limparBuscaGlobal() {
    setBuscaGlobalInput('')
    setBuscaGlobal('')
    setPagina(1)
  }

  function abrirProdutoNaCategoria(p: Produto) {
    const cat = categorias.find(c => c.id === p.categoria_id)
    if (!cat) return
    setCategoriaSel(cat)
    setBusca(buscaGlobal)
    setApresFiltro('')
    setPagina(1)
  }

  function selecionarCategoria(c: Categoria) {
    setCategoriaSel(c)
    setBusca('')
    setApresFiltro('')
    setPagina(1)
  }

  function voltarCategorias() {
    setCategoriaSel(null)
    setBusca('')
    setApresFiltro('')
    setPagina(1)
  }

  function openModal(p?: Produto) {
    if (p) {
      setEditando(p)
      setForm({
        nome: p.nome,
        apresentacao_id: p.apresentacao_id || '',
        unidade_medida_id: p.unidade_medida_id,
        categoria_id: p.categoria_id,
        ativo: p.ativo,
      })
    } else {
      setEditando(null)
      setForm({
        nome: '',
        apresentacao_id: '',
        unidade_medida_id: unidades[0]?.id || '',
        categoria_id: categoriaSel?.id || categorias[0]?.id || '',
        ativo: true,
      })
    }
    setError('')
    setModal(true)
  }

  async function salvar() {
    if (!form.nome || !form.categoria_id) return setError('Nome e categoria são obrigatórios')
    if (!form.unidade_medida_id) return setError('Selecione a unidade de medida')
    setSaving(true)
    setError('')
    const payload = {
      nome: form.nome,
      categoria_id: form.categoria_id,
      apresentacao_id: form.apresentacao_id || null,
      unidade_medida_id: form.unidade_medida_id,
      ativo: form.ativo,
    }
    try {
      if (editando) {
        await api.put(`/produtos/${editando.id}`, payload)
      } else {
        await api.post('/produtos', payload)
      }
      setModal(false)
      load()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function confirmarDesativar() {
    if (!excluirDlg) return
    try { await api.delete(`/produtos/${excluirDlg.id}`); load() }
    catch (e) { setAlertDlg({ title: 'Erro ao desativar', description: getErrorMessage(e) }) }
    finally { setExcluirDlg(null) }
  }

  const produtosDaCategoria = useMemo(() => {
    if (!categoriaSel) return []
    return produtos.filter(p => p.categoria_id === categoriaSel.id)
  }, [produtos, categoriaSel])

  const filtrados = useMemo(() => {
    return produtosDaCategoria.filter(p => {
      const okBusca = p.nome.toLowerCase().includes(busca.toLowerCase())
      const okApres = !apresFiltro || p.apresentacao_id === apresFiltro
      return okBusca && okApres
    })
  }, [produtosDaCategoria, busca, apresFiltro])

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina))
  const paginaAtual  = Math.min(pagina, totalPaginas)
  const paginados    = filtrados.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina)

  function resetPagina() { setPagina(1) }
  function handleBusca(v: string)     { setBusca(v);       resetPagina() }
  function handleApres(v: string)     { setApresFiltro(v); resetPagina() }
  function handlePorPagina(v: number) { setPorPagina(v);   resetPagina() }

  if (!categoriaSel) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold text-stone-900">Produtos por categoria</h2>
          <p className="text-sm text-stone-500 mt-0.5">Selecione uma categoria ou busque em todo o catálogo</p>
        </div>

        <Card>
          <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"/>
              <input
                value={buscaGlobalInput}
                onChange={e => setBuscaGlobalInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') aplicarBuscaGlobal() }}
                placeholder="Buscar produto, apresentação, unidade ou categoria..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="flex gap-2 shrink-0">
              <Button icon={<Search size={15}/>} onClick={aplicarBuscaGlobal}>
                Buscar
              </Button>
              {buscaGlobal && (
                <Button variant="secondary" onClick={limparBuscaGlobal}>
                  Limpar
                </Button>
              )}
            </div>
          </div>
        </Card>

        {buscaGlobal ? (
          <Card>
            <CardHeader
              title={`Resultados — “${buscaGlobal}” (${resultadosGlobais.length})`}
            />
            {loading ? <LoadingSpinner/> : resultadosGlobais.length === 0 ? (
              <EmptyState message="Nenhum produto encontrado no catálogo."/>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-stone-100 text-left bg-stone-50">
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Categoria</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Apresentação</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Unidade</th>
                        <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
                        {canEditCatalogo && <th className="px-4 py-1"/>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-50">
                      {paginadosGlobal.map(p => (
                        <tr key={p.id} className="hover:bg-stone-50 transition-colors">
                          <td className="px-4 py-1.5">
                            <button
                              type="button"
                              onClick={() => abrirProdutoNaCategoria(p)}
                              className="font-medium text-stone-900 text-left hover:text-brand-700"
                            >
                              {p.nome}
                            </button>
                          </td>
                          <td className="px-4 py-1.5 text-stone-600">
                            {nomeCategoria[p.categoria_id] ?? p.categoria?.nome ?? '—'}
                          </td>
                          <td className="px-4 py-1.5 text-stone-600">{p.apresentacao || '—'}</td>
                          <td className="px-4 py-1.5 text-stone-600">{p.unidade_medida}</td>
                          <td className="px-4 py-1.5">
                            <Badge variant={p.ativo ? 'success' : 'default'}>{p.ativo ? 'Ativo' : 'Inativo'}</Badge>
                          </td>
                          {canEditCatalogo && (
                            <td className="px-4 py-1.5">
                              <div className="flex items-center gap-1 justify-end">
                                <button onClick={() => openModal(p)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600" title="Editar">
                                  <Pencil size={15}/>
                                </button>
                                <button onClick={() => setExcluirDlg(p)} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Desativar">
                                  <Trash2 size={15}/>
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  total={resultadosGlobais.length}
                  pagina={paginaGlobal}
                  porPagina={porPagina}
                  onPagina={setPagina}
                  onPorPagina={handlePorPagina}
                  opcoesPorPagina={OPCOES_POR_PAGINA}
                />
              </>
            )}
          </Card>
        ) : null}

        {!buscaGlobal && (loading ? <LoadingSpinner/> : categorias.length === 0 ? (
          <EmptyState message="Nenhuma categoria cadastrada. Cadastre categorias primeiro."/>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {categorias.map(c => (
              <Card key={c.id} className="hover:shadow-md hover:border-brand-200 transition-all">
                <button
                  type="button"
                  className="w-full text-left p-5 flex flex-col gap-3 cursor-pointer"
                  onClick={() => selecionarCategoria(c)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
                      <Tag size={18} className="text-brand-600"/>
                    </div>
                    <Badge variant="default">
                      {contagemPorCategoria[c.id] || 0} {(contagemPorCategoria[c.id] || 0) === 1 ? 'produto' : 'produtos'}
                    </Badge>
                  </div>
                  <div>
                    <p className="font-semibold text-stone-900">{c.nome}</p>
                    {c.descricao && (
                      <p className="text-xs text-stone-400 mt-1 line-clamp-2">{c.descricao}</p>
                    )}
                  </div>
                </button>
              </Card>
            ))}
          </div>
        ))}

        <Modal
          open={modal}
          onClose={() => setModal(false)}
          title={editando ? 'Editar produto' : 'Novo produto'}
          size="md"
          footer={
            <>
              <Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button>
              <Button onClick={salvar} loading={saving}>Salvar</Button>
            </>
          }
        >
          <div className="flex flex-col gap-5">
            {error && <Alert type="error" message={error}/>}
            <Input label="Nome do produto *" value={form.nome} onChange={e => setForm({...form, nome:e.target.value})} placeholder="Ex: Farinha de Trigo"/>
            <div className="grid grid-cols-2 gap-3">
              <Select label="Apresentação" value={form.apresentacao_id} onChange={e => setForm({...form, apresentacao_id:e.target.value})}>
                <option value="">Nenhuma</option>
                {apresentacoes.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </Select>
              <Select label="Unidade de medida *" value={form.unidade_medida_id} onChange={e => setForm({...form, unidade_medida_id:e.target.value})}>
                <option value="">Selecione...</option>
                {unidades.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </Select>
            </div>
            <Select label="Categoria *" value={form.categoria_id} onChange={e => setForm({...form, categoria_id:e.target.value})}>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
            <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
              <input type="checkbox" checked={form.ativo} onChange={e => setForm({...form, ativo:e.target.checked})} className="rounded border-stone-300"/>
              Produto ativo
            </label>
          </div>
        </Modal>

        <ConfirmDialog
          open={!!excluirDlg}
          onClose={() => setExcluirDlg(null)}
          onConfirm={confirmarDesativar}
          title="Desativar produto?"
          description={excluirDlg ? `O produto "${excluirDlg.nome}" será desativado.` : ''}
          confirmLabel="Sim, desativar"
          variant="danger"
        />
        <AlertDialog
          open={!!alertDlg}
          onClose={() => setAlertDlg(null)}
          title={alertDlg?.title ?? ''}
          description={alertDlg?.description}
          variant="error"
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title={`${categoriaSel.nome} — produtos`}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="secondary" icon={<ArrowLeft size={15}/>} onClick={voltarCategorias}>
                Categorias
              </Button>
              {canEditCatalogo && (
                <Button icon={<Plus size={16}/>} onClick={() => openModal()}>Novo produto</Button>
              )}
            </div>
          }
        />
        <div className="px-6 py-3 border-b border-stone-100 flex flex-col sm:flex-row gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[160px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"/>
            <input
              value={busca} onChange={e => handleBusca(e.target.value)}
              placeholder="Buscar produto..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <select value={apresFiltro} onChange={e => handleApres(e.target.value)}
            className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500 w-full sm:w-44">
            <option value="">Todas as apresentações</option>
            {apresentacoes.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>

        {loading ? <LoadingSpinner/> : filtrados.length === 0 ? (
          <EmptyState message="Nenhum produto nesta categoria"/>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-100 text-left bg-stone-50">
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Apresentação</th>
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Unidade</th>
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
                    {canEditCatalogo && <th className="px-4 py-1"/>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {paginados.map(p => (
                    <tr key={p.id} className="hover:bg-stone-50 transition-colors">
                      <td className="px-4 py-1 font-medium text-stone-900">{p.nome}</td>
                      <td className="px-4 py-1 text-stone-600">{p.apresentacao || '—'}</td>
                      <td className="px-4 py-1 text-stone-600">{p.unidade_medida}</td>
                      <td className="px-4 py-1">
                        <Badge variant={p.ativo ? 'success' : 'default'}>{p.ativo ? 'Ativo' : 'Inativo'}</Badge>
                      </td>
                      {canEditCatalogo && (
                        <td className="px-4 py-1">
                          <div className="flex items-center gap-1 justify-end">
                            <button onClick={() => openModal(p)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600">
                              <Pencil size={15}/>
                            </button>
                            <button onClick={() => setExcluirDlg(p)} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600">
                              <Trash2 size={15}/>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              total={filtrados.length}
              pagina={paginaAtual}
              porPagina={porPagina}
              onPagina={setPagina}
              onPorPagina={handlePorPagina}
              opcoesPorPagina={OPCOES_POR_PAGINA}
            />
          </>
        )}
      </Card>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editando ? 'Editar produto' : 'Novo produto'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button>
            <Button onClick={salvar} loading={saving}>Salvar</Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {error && <Alert type="error" message={error}/>}
          <Input label="Nome do produto *" value={form.nome} onChange={e => setForm({...form, nome:e.target.value})} placeholder="Ex: Farinha de Trigo"/>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Apresentação" value={form.apresentacao_id} onChange={e => setForm({...form, apresentacao_id:e.target.value})}>
              <option value="">Nenhuma</option>
              {apresentacoes.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </Select>
            <Select label="Unidade de medida *" value={form.unidade_medida_id} onChange={e => setForm({...form, unidade_medida_id:e.target.value})}>
              <option value="">Selecione...</option>
              {unidades.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Select>
          </div>
          <Select label="Categoria *" value={form.categoria_id} onChange={e => setForm({...form, categoria_id:e.target.value})}>
            {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Select>
          <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
            <input type="checkbox" checked={form.ativo} onChange={e => setForm({...form, ativo:e.target.checked})} className="rounded border-stone-300"/>
            Produto ativo
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!excluirDlg}
        onClose={() => setExcluirDlg(null)}
        onConfirm={confirmarDesativar}
        title="Desativar produto?"
        description={excluirDlg ? `O produto "${excluirDlg.nome}" será desativado.` : ''}
        confirmLabel="Sim, desativar"
        variant="danger"
      />
      <AlertDialog
        open={!!alertDlg}
        onClose={() => setAlertDlg(null)}
        title={alertDlg?.title ?? ''}
        description={alertDlg?.description}
        variant="error"
      />
    </div>
  )
}
