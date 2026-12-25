/**
 * Página: Categorias.
 */
import { useEffect, useState, useMemo } from 'react'
import { Plus, Pencil, Trash2, ArrowLeft, Tag } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Categoria, Produto } from '../types'
import { Button, Card, CardHeader, Input, Textarea, Modal, EmptyState, LoadingSpinner, Alert, Badge, ConfirmDialog, AlertDialog } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function Categorias() {
  const { canEditCatalogo } = useAuth()
  const [cats, setCats] = useState<Categoria[]>([])
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [categoriaSel, setCategoriaSel] = useState<Categoria | null>(null)
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState<Categoria | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ nome: '', descricao: '' })
  const [excluirDlg, setExcluirDlg] = useState<Categoria | null>(null)
  const [alertDlg, setAlertDlg] = useState<{ title: string; description?: string } | null>(null)

  function load() {
    setLoading(true)
    Promise.allSettled([
      api.get('/categorias'),
      api.get('/produtos', { params: { apenas_ativos: false } }),
    ]).then(([rCat, rProd]) => {
      if (rCat.status === 'fulfilled') setCats(rCat.value.data)
      if (rProd.status === 'fulfilled') setProdutos(rProd.value.data)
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

  const produtosDaCategoria = useMemo(() => {
    if (!categoriaSel) return []
    return produtos.filter(p => p.categoria_id === categoriaSel.id)
  }, [produtos, categoriaSel])

  function selecionarCategoria(c: Categoria) {
    setCategoriaSel(c)
  }

  function voltarCategorias() {
    setCategoriaSel(null)
  }

  function openModal(c?: Categoria) {
    setEditando(c || null)
    setForm({ nome: c?.nome || '', descricao: c?.descricao || '' })
    setError('')
    setModal(true)
  }

  function openEditarSelecionada() {
    if (categoriaSel) openModal(categoriaSel)
  }

  async function salvar() {
    if (!form.nome) return setError('Nome é obrigatório')
    setSaving(true)
    setError('')
    try {
      if (editando) {
        await api.put(`/categorias/${editando.id}`, form)
        if (categoriaSel?.id === editando.id) {
          setCategoriaSel({ ...categoriaSel, nome: form.nome, descricao: form.descricao })
        }
      } else {
        await api.post('/categorias', form)
      }
      setModal(false)
      load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  async function confirmarExclusao() {
    if (!excluirDlg) return
    try {
      await api.delete(`/categorias/${excluirDlg.id}`)
      if (categoriaSel?.id === excluirDlg.id) setCategoriaSel(null)
      load()
    } catch (e) { setAlertDlg({ title: 'Erro ao excluir', description: getErrorMessage(e) }) }
    finally { setExcluirDlg(null) }
  }

  if (!categoriaSel) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Categorias</h2>
            <p className="text-sm text-stone-500 mt-0.5">Selecione uma categoria para ver detalhes e produtos vinculados</p>
          </div>
          {canEditCatalogo && (
            <Button icon={<Plus size={16}/>} onClick={() => openModal()}>Nova categoria</Button>
          )}
        </div>
        {loading ? <LoadingSpinner/> : cats.length === 0 ? (
          <EmptyState message="Nenhuma categoria cadastrada."/>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {cats.map(c => (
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
                    {c.descricao ? (
                      <p className="text-xs text-stone-400 mt-1 line-clamp-2">{c.descricao}</p>
                    ) : (
                      <p className="text-xs text-stone-400 mt-1 italic">Sem descrição</p>
                    )}
                  </div>
                </button>
              </Card>
            ))}
          </div>
        )}

        <Modal open={modal} onClose={() => setModal(false)} title={editando ? 'Editar categoria' : 'Nova categoria'} size="sm"
          footer={<><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={salvar} loading={saving}>Salvar</Button></>}>
          <div className="flex flex-col gap-5">
            {error && <Alert type="error" message={error}/>}
            <Input label="Nome *" value={form.nome} onChange={e => setForm({...form, nome:e.target.value})} placeholder="Ex: Carnes"/>
            <Textarea label="Descrição" value={form.descricao} onChange={e => setForm({...form, descricao:e.target.value})} placeholder="Descrição opcional"/>
          </div>
        </Modal>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title={categoriaSel.nome}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="secondary" icon={<ArrowLeft size={15}/>} onClick={voltarCategorias}>
                Voltar às categorias
              </Button>
              {canEditCatalogo && (
                <>
                  <Button variant="secondary" icon={<Pencil size={15}/>} onClick={openEditarSelecionada}>Editar</Button>
                  <Button variant="danger" icon={<Trash2 size={15}/>} onClick={() => setExcluirDlg(categoriaSel)}>Excluir</Button>
                </>
              )}
            </div>
          }
        />
        <div className="px-6 py-4 border-b border-stone-100">
          <p className="text-sm text-stone-500">
            {categoriaSel.descricao || 'Sem descrição cadastrada.'}
          </p>
          <p className="text-xs text-stone-400 mt-2">
            {produtosDaCategoria.length} {produtosDaCategoria.length === 1 ? 'produto vinculado' : 'produtos vinculados'}
          </p>
        </div>

        {loading ? <LoadingSpinner/> : produtosDaCategoria.length === 0 ? (
          <EmptyState message="Nenhum produto nesta categoria"/>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left bg-stone-50">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Produto</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Apresentação</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Unidade</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {produtosDaCategoria.map(p => (
                  <tr key={p.id} className="hover:bg-stone-50">
                    <td className="px-4 py-1 font-medium text-stone-900">{p.nome}</td>
                    <td className="px-4 py-1 text-stone-600">{p.apresentacao || '—'}</td>
                    <td className="px-4 py-1 text-stone-600">{p.unidade_medida}</td>
                    <td className="px-4 py-1">
                      <Badge variant={p.ativo ? 'success' : 'default'}>{p.ativo ? 'Ativo' : 'Inativo'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modal} onClose={() => setModal(false)} title="Editar categoria" size="sm"
        footer={<><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={salvar} loading={saving}>Salvar</Button></>}>
        <div className="flex flex-col gap-5">
          {error && <Alert type="error" message={error}/>}
          <Input label="Nome *" value={form.nome} onChange={e => setForm({...form, nome:e.target.value})} placeholder="Ex: Carnes"/>
          <Textarea label="Descrição" value={form.descricao} onChange={e => setForm({...form, descricao:e.target.value})} placeholder="Descrição opcional"/>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!excluirDlg}
        onClose={() => setExcluirDlg(null)}
        onConfirm={confirmarExclusao}
        title="Excluir categoria?"
        description={excluirDlg ? `A categoria "${excluirDlg.nome}" será excluída permanentemente.` : ''}
        confirmLabel="Sim, excluir"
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
