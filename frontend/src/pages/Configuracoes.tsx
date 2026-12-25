/**
 * Página: Configuracoes.
 */
import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, CalendarClock, Tag } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Periodo, TipoPeriodo, Categoria, OpcaoProduto } from '../types'
import {
  Button, Card, CardHeader, Modal, Input, Select, Alert,
  EmptyState, LoadingSpinner, ConfirmDialog, Badge,
} from '../components/ui'
import { useAuth } from '../context/AuthContext'

const TIPOS: { value: TipoPeriodo; label: string; desc: string }[] = [
  { value: 'diaria',  label: 'Diária',  desc: 'Abre todo dia, no mesmo horário' },
  { value: 'semanal', label: 'Semanal', desc: 'Abre toda semana, nos mesmos dias' },
  { value: 'mensal',  label: 'Mensal',  desc: 'Abre todo mês, no mesmo intervalo de dias' },
  { value: 'avulso',  label: 'Avulso',  desc: 'Abre uma única vez, entre duas datas' },
]

const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

interface Form {
  nome: string
  descricao: string
  tipo: TipoPeriodo
  ativo: boolean
  hora_inicio: string
  hora_fim: string
  dia_semana_inicio: number
  dia_semana_fim: number
  dia_inicio: number
  dia_fim: number
  data_inicio: string
  data_fim: string
  categoria_ids: string[]
}

const formVazio: Form = {
  nome: '', descricao: '', tipo: 'mensal', ativo: true,
  hora_inicio: '', hora_fim: '',
  dia_semana_inicio: 0, dia_semana_fim: 4,
  dia_inicio: 1, dia_fim: 20,
  data_inicio: '', data_fim: '',
  categoria_ids: [],
}

function descricaoPeriodo(p: Periodo): string {
  const horario = p.hora_inicio && p.hora_fim ? ` · ${p.hora_inicio}–${p.hora_fim}` : ''
  if (p.tipo === 'diaria')  return `Todo dia${horario || ' (dia todo)'}`
  if (p.tipo === 'semanal') return `${DIAS_SEMANA[p.dia_semana_inicio ?? 0]} a ${DIAS_SEMANA[p.dia_semana_fim ?? 0]}${horario}`
  if (p.tipo === 'mensal')  return `Dia ${p.dia_inicio} ao ${p.dia_fim} de cada mês${horario}`
  if (p.tipo === 'avulso')  return `De ${p.data_inicio ?? '—'} até ${p.data_fim ?? '—'}`
  return ''
}

/** CRUD simples (nome único) para opções de produto — admin, direção e coordenação. */
function CrudOpcoes({ titulo, singular, endpoint, descricao }: {
  titulo: string
  singular: string
  endpoint: string
  descricao: string
}) {
  const [itens,    setItens]    = useState<OpcaoProduto[]>([])
  const [loading,  setLoading]  = useState(true)
  const [modal,    setModal]    = useState(false)
  const [editando, setEditando] = useState<OpcaoProduto | null>(null)
  const [nome,     setNome]     = useState('')
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState('')
  const [excluir,  setExcluir]  = useState<OpcaoProduto | null>(null)

  function load() {
    setLoading(true)
    api.get(endpoint)
      .then(r => setItens(r.data))
      .catch(e => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  function openModal(item?: OpcaoProduto) {
    setError('')
    setEditando(item ?? null)
    setNome(item?.nome ?? '')
    setModal(true)
  }

  async function salvar() {
    if (!nome.trim()) return setError(`Informe o nome da ${singular.toLowerCase()}`)
    setSaving(true); setError('')
    try {
      if (editando) await api.put(`${endpoint}/${editando.id}`, { nome: nome.trim() })
      else await api.post(endpoint, { nome: nome.trim() })
      setModal(false)
      load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  async function confirmarExclusao() {
    if (!excluir) return
    try {
      await api.delete(`${endpoint}/${excluir.id}`)
      load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setExcluir(null) }
  }

  return (
    <Card>
      <CardHeader
        title={`${titulo} (${itens.length})`}
        actions={<Button icon={<Plus size={16}/>} onClick={() => openModal()}>Nova</Button>}
      />
      <p className="px-6 pt-1 text-xs text-stone-400">{descricao}</p>
      {error && !modal && <div className="px-6 pt-3"><Alert type="error" message={error}/></div>}
      {loading ? <LoadingSpinner/> : itens.length === 0 ? (
        <EmptyState message={`Nenhuma ${singular.toLowerCase()} cadastrada.`}/>
      ) : (
        <ul className="divide-y divide-stone-50 mt-2 max-h-72 overflow-y-auto">
          {itens.map(item => (
            <li key={item.id} className="flex items-center justify-between px-6 py-1.5 hover:bg-stone-50 text-sm">
              <span className="flex items-center gap-2 text-stone-800">
                <Tag size={13} className="text-brand-500"/>{item.nome}
              </span>
              <span className="flex items-center gap-1">
                <button onClick={() => openModal(item)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-blue-600" title="Editar"><Pencil size={14}/></button>
                <button onClick={() => setExcluir(item)} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Excluir"><Trash2 size={14}/></button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editando ? `Editar ${singular.toLowerCase()}` : `Nova ${singular.toLowerCase()}`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={salvar} loading={saving}>Salvar</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert type="error" message={error}/>}
          <Input label={`Nome da ${singular.toLowerCase()} *`} value={nome} onChange={e => setNome(e.target.value)} autoFocus/>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!excluir}
        onClose={() => setExcluir(null)}
        onConfirm={confirmarExclusao}
        title={`Excluir ${singular.toLowerCase()}?`}
        description={excluir ? `"${excluir.nome}" será removida das opções. Produtos já cadastrados com esse valor não são alterados.` : ''}
        confirmLabel="Sim, excluir"
        variant="danger"
      />
    </Card>
  )
}

export default function Configuracoes() {
  const { usuario } = useAuth()
  const podeGerenciarOpcoes = usuario?.perfil === 'admin' || usuario?.perfil === 'direcao' || usuario?.perfil === 'coordenacao'
  const [periodos, setPeriodos] = useState<Periodo[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [loading,  setLoading]  = useState(true)
  const [modal,    setModal]    = useState(false)
  const [editando, setEditando] = useState<Periodo | null>(null)
  const [form,     setForm]     = useState<Form>(formVazio)
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState('')
  const [excluir,  setExcluir]  = useState<Periodo | null>(null)

  function load() {
    setLoading(true)
    setError('')
    Promise.allSettled([api.get('/periodos'), api.get('/categorias')]).then(([rPer, rCat]) => {
      if (rPer.status === 'fulfilled') setPeriodos(rPer.value.data)
      else setError(prev => prev || getErrorMessage(rPer.reason))
      if (rCat.status === 'fulfilled') setCategorias(rCat.value.data)
      else setError(prev => prev || getErrorMessage(rCat.reason))
    }).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  function openModal(p?: Periodo) {
    setError('')
    if (p) {
      setEditando(p)
      setForm({
        nome: p.nome, descricao: p.descricao ?? '', tipo: p.tipo, ativo: p.ativo,
        hora_inicio: p.hora_inicio ?? '', hora_fim: p.hora_fim ?? '',
        dia_semana_inicio: p.dia_semana_inicio ?? 0, dia_semana_fim: p.dia_semana_fim ?? 4,
        dia_inicio: p.dia_inicio ?? 1, dia_fim: p.dia_fim ?? 20,
        data_inicio: p.data_inicio ?? '', data_fim: p.data_fim ?? '',
        categoria_ids: p.categorias?.map(c => c.id) ?? [],
      })
    } else {
      setEditando(null)
      setForm(formVazio)
    }
    setModal(true)
  }

  function montarPayload() {
    const base: Record<string, unknown> = {
      nome: form.nome,
      descricao: form.descricao.trim() || null,
      tipo: form.tipo,
      ativo: form.ativo,
      categoria_ids: form.categoria_ids,
    }
    if (form.hora_inicio && form.hora_fim) {
      base.hora_inicio = form.hora_inicio
      base.hora_fim = form.hora_fim
    } else {
      base.hora_inicio = null
      base.hora_fim = null
    }
    if (form.tipo === 'semanal') {
      base.dia_semana_inicio = form.dia_semana_inicio
      base.dia_semana_fim = form.dia_semana_fim
    }
    if (form.tipo === 'mensal') {
      base.dia_inicio = form.dia_inicio
      base.dia_fim = form.dia_fim
    }
    if (form.tipo === 'avulso') {
      base.data_inicio = form.data_inicio || null
      base.data_fim = form.data_fim || null
    }
    return base
  }

  async function salvar() {
    if (!form.nome.trim()) return setError('Informe um nome para o período')
    if (form.tipo === 'avulso' && (!form.data_inicio || !form.data_fim))
      return setError('Informe as datas de início e fim')
    setSaving(true); setError('')
    try {
      const payload = montarPayload()
      if (editando) await api.put(`/periodos/${editando.id}`, payload)
      else await api.post('/periodos', payload)
      setModal(false)
      load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  async function confirmarExclusao() {
    if (!excluir) return
    try {
      await api.delete(`/periodos/${excluir.id}`)
      load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setExcluir(null) }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold text-stone-900">Configurações</h1>
        <p className="text-sm text-stone-500 mt-0.5">Períodos em que os docentes podem preencher solicitações</p>
      </div>

      <Card>
        <CardHeader
          title={`Períodos de Solicitação (${periodos.length})`}
          actions={<Button icon={<Plus size={16}/>} onClick={() => openModal()}>Novo período</Button>}
        />
        {error && !modal && <div className="px-6 pt-4"><Alert type="error" message={error}/></div>}
        {loading ? <LoadingSpinner/> : periodos.length === 0 ? (
          <EmptyState message="Nenhum período criado. Clique em Novo período para começar."/>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left bg-stone-50">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Nome</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Recorrência</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Quando</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Situação</th>
                  <th className="px-4 py-1"/>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {periodos.map(p => (
                  <tr key={p.id} className="hover:bg-stone-50">
                    <td className="px-4 py-1 font-medium text-stone-900 flex items-center gap-2">
                      <CalendarClock size={15} className="text-brand-500"/>{p.nome}
                    </td>
                    <td className="px-4 py-1 text-stone-600 capitalize">{p.tipo}</td>
                    <td className="px-4 py-1 text-stone-500">{descricaoPeriodo(p)}</td>
                    <td className="px-4 py-1">
                      {!p.ativo ? <Badge variant="default">Inativo</Badge>
                        : p.aberto ? <Badge variant="success">Aberto agora</Badge>
                        : <Badge variant="warning">Fechado</Badge>}
                    </td>
                    <td className="px-4 py-1">
                      <div className="flex items-center gap-1 justify-end">
                        <button onClick={() => openModal(p)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-blue-600" title="Editar"><Pencil size={15}/></button>
                        <button onClick={() => setExcluir(p)} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Excluir"><Trash2 size={15}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {podeGerenciarOpcoes && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <CrudOpcoes
            titulo="Apresentações de produto"
            singular="Apresentação"
            endpoint="/apresentacoes"
            descricao="Formas de apresentação disponíveis no cadastro de produtos (ex.: Fatiado, Moído)."
          />
          <CrudOpcoes
            titulo="Unidades de medida"
            singular="Unidade"
            endpoint="/unidades"
            descricao="Unidades disponíveis no cadastro de produtos e nas solicitações (ex.: kg, L)."
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editando ? 'Editar período' : 'Novo período'} size="md"
        footer={<><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={salvar} loading={saving}>Salvar</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert type="error" message={error}/>}

          <Input label="Nome do período *" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} placeholder="Ex: Solicitação mensal — cozinha"/>

          <Input label="Descrição" value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} placeholder="Texto exibido aos docentes ao escolher o período"/>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-stone-700">Categorias disponíveis</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm(f => ({ ...f, categoria_ids: categorias.map(c => c.id) }))}
                  className="text-xs text-brand-600 hover:text-brand-800 font-medium">Selecionar todas</button>
                <button type="button" onClick={() => setForm(f => ({ ...f, categoria_ids: [] }))}
                  className="text-xs text-stone-500 hover:text-stone-700">Limpar</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 p-3 border border-stone-200 rounded-lg max-h-40 overflow-y-auto">
              {categorias.length === 0 ? (
                <p className="text-sm text-stone-400">Nenhuma categoria cadastrada</p>
              ) : categorias.map(c => {
                const isSelected = form.categoria_ids.includes(c.id)
                return (
                  <label key={c.id} className="flex items-center gap-1.5 cursor-pointer text-sm text-stone-700 select-none">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={e => {
                        setForm(f => ({
                          ...f,
                          categoria_ids: e.target.checked
                            ? [...f.categoria_ids, c.id]
                            : f.categoria_ids.filter(id => id !== c.id),
                        }))
                      }}
                      onContextMenu={e => {
                        e.preventDefault()
                        setForm(f => ({
                          ...f,
                          categoria_ids: isSelected
                            ? f.categoria_ids.filter(id => id !== c.id)
                            : [...f.categoria_ids, c.id],
                        }))
                      }}
                      className="rounded border-stone-300"
                    />
                    {c.nome}
                  </label>
                )
              })}
            </div>
            <span className="text-xs text-stone-400">Deixe vazio para permitir todas as categorias. Clique com o botão direito para alternar.</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-stone-700">Recorrência *</label>
            <div className="grid grid-cols-2 gap-2">
              {TIPOS.map(t => (
                <button key={t.value} type="button" onClick={() => setForm({ ...form, tipo: t.value })}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors ${form.tipo === t.value ? 'border-brand-500 bg-brand-50' : 'border-stone-200 hover:bg-stone-50'}`}>
                  <p className={`text-sm font-medium ${form.tipo === t.value ? 'text-brand-700' : 'text-stone-700'}`}>{t.label}</p>
                  <p className="text-xs text-stone-400 leading-tight mt-0.5">{t.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {form.tipo === 'semanal' && (
            <div className="grid grid-cols-2 gap-3">
              <Select label="Do dia" value={form.dia_semana_inicio} onChange={e => setForm({ ...form, dia_semana_inicio: Number(e.target.value) })}>
                {DIAS_SEMANA.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </Select>
              <Select label="Até" value={form.dia_semana_fim} onChange={e => setForm({ ...form, dia_semana_fim: Number(e.target.value) })}>
                {DIAS_SEMANA.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </Select>
            </div>
          )}

          {form.tipo === 'mensal' && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Dia de início" type="number" min={1} max={31} value={form.dia_inicio} onChange={e => setForm({ ...form, dia_inicio: Number(e.target.value) })}/>
              <Input label="Dia de fim" type="number" min={1} max={31} value={form.dia_fim} onChange={e => setForm({ ...form, dia_fim: Number(e.target.value) })}/>
            </div>
          )}

          {form.tipo === 'avulso' && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Data de início *" type="date" value={form.data_inicio} onChange={e => setForm({ ...form, data_inicio: e.target.value })}/>
              <Input label="Data de fim *" type="date" value={form.data_fim} onChange={e => setForm({ ...form, data_fim: e.target.value })}/>
            </div>
          )}

          {form.tipo !== 'avulso' && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-stone-700">Janela de horário (opcional)</label>
              <div className="grid grid-cols-2 gap-3">
                <Input type="time" value={form.hora_inicio} onChange={e => setForm({ ...form, hora_inicio: e.target.value })}/>
                <Input type="time" value={form.hora_fim} onChange={e => setForm({ ...form, hora_fim: e.target.value })}/>
              </div>
              <span className="text-xs text-stone-400">Deixe em branco para abrir o dia inteiro.</span>
            </div>
          )}

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.ativo} onChange={e => setForm({ ...form, ativo: e.target.checked })} className="rounded border-stone-300"/>
            <span className="text-sm text-stone-700">Período ativo</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!excluir}
        onClose={() => setExcluir(null)}
        onConfirm={confirmarExclusao}
        title="Excluir período?"
        description={excluir ? `O período "${excluir.nome}" será removido permanentemente.` : ''}
        confirmLabel="Sim, excluir"
        variant="danger"
      />
    </div>
  )
}
