/**
 * Gestão de usuários (admin).
 */
import { useEffect, useState, useMemo } from 'react'
import { Plus, Pencil, UserX, ArrowLeft, Users, Shield, GraduationCap, Building2, ClipboardList, ChefHat, Truck, KeyRound } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Usuario } from '../types'
import { Button, Card, CardHeader, Input, Select, Modal, EmptyState, LoadingSpinner, Alert, Badge, ConfirmDialog, AlertDialog } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { SENHA_PADRAO } from '../constants/auth'

const PERFIS_CRIAR = ['admin','docente','direcao','coordenacao','cozinha']

const PERFIS_ORDEM = ['admin','direcao','coordenacao','docente','cozinha','fornecedor'] as const

const PERFIL_INFO: Record<string, { label: string; descricao: string; icon: typeof Users; cor: string }> = {
  admin:        { label: 'Administrador',  descricao: 'Gestão completa do sistema',        icon: Shield,         cor: 'text-purple-600 bg-purple-50' },
  direcao:      { label: 'Direção',        descricao: 'Analisa solicitações e envia pedidos a fornecedores', icon: Building2,    cor: 'text-amber-600 bg-amber-50' },
  coordenacao:  { label: 'Coordenação',    descricao: 'Acompanha solicitações, pedidos e catálogo de produtos', icon: ClipboardList,  cor: 'text-amber-600 bg-amber-50' },
  docente:      { label: 'Docente',        descricao: 'Solicita insumos à direção e registra movimentações', icon: GraduationCap, cor: 'text-blue-600 bg-blue-50' },
  cozinha:      { label: 'Cozinha',        descricao: 'Gerencia estoque e movimentações',                  icon: ChefHat,        cor: 'text-emerald-600 bg-emerald-50' },
  fornecedor:   { label: 'Fornecedor',     descricao: 'Responde a pedidos da direção',                     icon: Truck,          cor: 'text-stone-600 bg-stone-100' },
}

export default function Usuarios() {
  const { usuario: usuarioLogado } = useAuth()
  const isAdmin = usuarioLogado?.perfil === 'admin'
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [perfilSel, setPerfilSel] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState<Usuario | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ nome:'', email:'', perfil:'docente', senha:'', ativo:true })
  const [desativarDlg, setDesativarDlg] = useState<Usuario | null>(null)
  const [resetSenhaDlg, setResetSenhaDlg] = useState<Usuario | null>(null)
  const [alertDlg, setAlertDlg] = useState<{ title: string; description?: string; variant?: 'error' | 'success' } | null>(null)

  function load() {
    setLoading(true)
    api.get('/usuarios').then(r => setUsuarios(r.data)).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const contagemPorPerfil = useMemo(() => {
    const map: Record<string, number> = {}
    for (const u of usuarios) {
      map[u.perfil] = (map[u.perfil] || 0) + 1
    }
    return map
  }, [usuarios])

  const usuariosDoPerfil = useMemo(() => {
    if (!perfilSel) return []
    return usuarios.filter(u => u.perfil === perfilSel)
  }, [usuarios, perfilSel])

  const perfisComUsuarios = useMemo(() => {
    const presentes = new Set(usuarios.map(u => u.perfil))
    return PERFIS_ORDEM.filter(p => presentes.has(p))
  }, [usuarios])

  function selecionarPerfil(perfil: string) {
    setPerfilSel(perfil)
  }

  function voltarPerfis() {
    setPerfilSel(null)
  }

  function openModal(u?: Usuario) {
    if (u?.perfil === 'fornecedor') return
    setEditando(u || null)
    setForm({
      nome: u?.nome || '',
      email: u?.email || '',
      perfil: u?.perfil || perfilSel || 'docente',
      senha: '',
      ativo: u?.ativo ?? true,
    })
    setError('')
    setModal(true)
  }

  async function salvar() {
    if (!form.nome || !form.email) return setError('Nome e e-mail são obrigatórios')
    if (!editando && !form.senha) return setError('Senha obrigatória para novo usuário')
    setSaving(true); setError('')
    try {
      const payload: Record<string, unknown> = { nome:form.nome, email:form.email, perfil:form.perfil, ativo:form.ativo }
      if (form.senha) payload.senha = form.senha
      if (editando) await api.put(`/usuarios/${editando.id}`, payload)
      else await api.post('/usuarios', { ...payload, senha: form.senha })
      setModal(false); load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  async function confirmarDesativar() {
    if (!desativarDlg) return
    try { await api.delete(`/usuarios/${desativarDlg.id}`); load() }
    catch (e) { setAlertDlg({ title: 'Erro ao desativar', description: getErrorMessage(e), variant: 'error' }) }
    finally { setDesativarDlg(null) }
  }

  async function confirmarResetSenha() {
    if (!resetSenhaDlg) return
    try {
      await api.post(`/usuarios/${resetSenhaDlg.id}/reset-senha`)
      setAlertDlg({
        title: 'Senha resetada',
        description: `A senha de "${resetSenhaDlg.nome}" foi alterada para ${SENHA_PADRAO}.`,
        variant: 'success',
      })
    } catch (e) { setAlertDlg({ title: 'Erro ao resetar senha', description: getErrorMessage(e), variant: 'error' }) }
    finally { setResetSenhaDlg(null) }
  }

  const legendaSenha = (
    <div className="rounded-xl border border-sky-100 bg-sky-50 px-5 py-4 text-sm text-sky-900/80">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 mb-2">Legenda</p>
      <p>
        Cada usuário pode alterar e-mail e senha em{' '}
        <strong className="text-sky-900">Perfil / Minha conta</strong>, no rodapé do menu lateral (clique no seu nome ou avatar).
      </p>
      {isAdmin && (
        <p className="mt-2">
          Como administrador, você pode <strong>resetar a senha</strong> de qualquer usuário para a senha padrão:{' '}
          <code className="rounded bg-white/90 px-1.5 py-0.5 text-sky-900 border border-sky-200 font-mono text-xs">{SENHA_PADRAO}</code>
        </p>
      )}
    </div>
  )

  const modalUsuario = (
    <Modal open={modal} onClose={() => setModal(false)} title={editando ? 'Editar usuário' : 'Novo usuário'} size="md"
      footer={<><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={salvar} loading={saving}>Salvar</Button></>}>
      <div className="flex flex-col gap-4">
        {error && <Alert type="error" message={error}/>}
        <Input label="Nome completo *" value={form.nome} onChange={e => setForm({...form,nome:e.target.value})}/>
        <Input label="E-mail *" type="email" value={form.email} onChange={e => setForm({...form,email:e.target.value})}/>
        <Select label="Perfil *" value={form.perfil} onChange={e => setForm({...form,perfil:e.target.value})}>
          {PERFIS_CRIAR.map(p => (
            <option key={p} value={p}>{PERFIL_INFO[p]?.label || p}</option>
          ))}
        </Select>
        <Input label={editando ? 'Nova senha (deixe em branco para manter)' : 'Senha *'} type="password" value={form.senha} onChange={e => setForm({...form,senha:e.target.value})} placeholder="••••••••"/>
        {editando && (
          <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
            <input type="checkbox" checked={form.ativo} onChange={e => setForm({...form,ativo:e.target.checked})} className="rounded"/>
            Usuário ativo
          </label>
        )}
      </div>
    </Modal>
  )

  const rodapeLegenda = (
    <footer className="mt-auto pt-6 shrink-0">
      {legendaSenha}
    </footer>
  )

  if (!perfilSel) {
    return (
      <div className="flex flex-1 flex-col gap-4 min-h-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Usuários por perfil</h2>
            <p className="text-sm text-stone-500 mt-0.5">Selecione um perfil para ver e gerenciar os usuários</p>
          </div>
          <Button icon={<Plus size={16}/>} onClick={() => openModal()}>Novo usuário</Button>
        </div>
        {loading ? <LoadingSpinner/> : perfisComUsuarios.length === 0 ? (
          <EmptyState message="Nenhum usuário cadastrado."/>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {perfisComUsuarios.map(perfil => {
              const info = PERFIL_INFO[perfil] || { label: perfil, descricao: '', icon: Users, cor: 'text-stone-600 bg-stone-100' }
              const Icon = info.icon
              const count = contagemPorPerfil[perfil] || 0
              return (
                <Card key={perfil} className="hover:shadow-md hover:border-brand-200 transition-all">
                  <button
                    type="button"
                    className="w-full text-left p-5 flex flex-col gap-3 cursor-pointer"
                    onClick={() => selecionarPerfil(perfil)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${info.cor.split(' ')[1]}`}>
                        <Icon size={18} className={info.cor.split(' ')[0]}/>
                      </div>
                      <Badge variant="default">
                        {count} {count === 1 ? 'usuário' : 'usuários'}
                      </Badge>
                    </div>
                    <div>
                      <p className="font-semibold text-stone-900">{info.label}</p>
                      <p className="text-xs text-stone-400 mt-1">{info.descricao}</p>
                    </div>
                  </button>
                </Card>
              )
            })}
          </div>
        )}

        {modalUsuario}
        {rodapeLegenda}

        <ConfirmDialog
          open={!!desativarDlg}
          onClose={() => setDesativarDlg(null)}
          onConfirm={confirmarDesativar}
          title="Desativar usuário?"
          description={desativarDlg ? `O usuário "${desativarDlg.nome}" será desativado.` : ''}
          confirmLabel="Sim, desativar"
          variant="danger"
        />
        <ConfirmDialog
          open={!!resetSenhaDlg}
          onClose={() => setResetSenhaDlg(null)}
          onConfirm={confirmarResetSenha}
          title="Resetar senha?"
          description={resetSenhaDlg ? `A senha de "${resetSenhaDlg.nome}" será alterada para a senha padrão (${SENHA_PADRAO}).` : ''}
          confirmLabel="Sim, resetar"
          variant="danger"
        />
        <AlertDialog
          open={!!alertDlg}
          onClose={() => setAlertDlg(null)}
          title={alertDlg?.title ?? ''}
          description={alertDlg?.description}
          variant={alertDlg?.variant ?? 'info'}
        />
      </div>
    )
  }

  const infoPerfil = PERFIL_INFO[perfilSel] || { label: perfilSel, descricao: '' }
  const somenteLeitura = perfilSel === 'fornecedor'

  return (
    <div className="flex flex-1 flex-col gap-4 min-h-0">
      <Card>
        <CardHeader
          title={`${infoPerfil.label} (${usuariosDoPerfil.length})`}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="secondary" icon={<ArrowLeft size={15}/>} onClick={voltarPerfis}>
                Voltar aos perfis
              </Button>
              {!somenteLeitura && (
                <Button icon={<Plus size={16}/>} onClick={() => openModal()}>Novo usuário</Button>
              )}
            </div>
          }
        />
        {infoPerfil.descricao && (
          <div className="px-6 py-3 border-b border-stone-100">
            <p className="text-sm text-stone-500">{infoPerfil.descricao}</p>
            {somenteLeitura && (
              <p className="text-xs text-stone-400 mt-1 italic">Usuários fornecedor são criados e editados no menu Fornecedores.</p>
            )}
          </div>
        )}

        {loading ? <LoadingSpinner/> : usuariosDoPerfil.length === 0 ? (
          <EmptyState message="Nenhum usuário neste perfil"/>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left bg-stone-50">
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Nome</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">E-mail</th>
                  <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</th>
                  <th className="px-4 py-1"/>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {usuariosDoPerfil.map(u => (
                  <tr key={u.id} className="hover:bg-stone-50">
                    <td className="px-4 py-1 font-medium text-stone-900">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-xs font-semibold text-brand-700">{u.nome[0].toUpperCase()}</span>
                        </div>
                        {u.nome}
                      </div>
                    </td>
                    <td className="px-4 py-1 text-stone-500">{u.email}</td>
                    <td className="px-4 py-1">
                      <Badge variant={u.ativo ? 'success' : 'default'}>{u.ativo ? 'Ativo' : 'Inativo'}</Badge>
                    </td>
                    <td className="px-4 py-1">
                      <div className="flex items-center gap-1 justify-end">
                        {!somenteLeitura && (
                          <button onClick={() => openModal(u)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600"><Pencil size={15}/></button>
                        )}
                        {!somenteLeitura && u.ativo && (
                          <button onClick={() => setDesativarDlg(u)} className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600" title="Desativar"><UserX size={15}/></button>
                        )}
                        {isAdmin && u.ativo && (
                          <button onClick={() => setResetSenhaDlg(u)} className="p-1.5 rounded-lg hover:bg-amber-50 text-stone-400 hover:text-amber-600" title={`Resetar senha para ${SENHA_PADRAO}`}><KeyRound size={15}/></button>
                        )}
                        {somenteLeitura && (
                          <span className="text-xs text-stone-400 italic">Gerido em Fornecedores</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modalUsuario}
      {rodapeLegenda}

      <ConfirmDialog
        open={!!desativarDlg}
        onClose={() => setDesativarDlg(null)}
        onConfirm={confirmarDesativar}
        title="Desativar usuário?"
        description={desativarDlg ? `O usuário "${desativarDlg.nome}" será desativado.` : ''}
        confirmLabel="Sim, desativar"
        variant="danger"
      />
      <ConfirmDialog
        open={!!resetSenhaDlg}
        onClose={() => setResetSenhaDlg(null)}
        onConfirm={confirmarResetSenha}
        title="Resetar senha?"
        description={resetSenhaDlg ? `A senha de "${resetSenhaDlg.nome}" será alterada para a senha padrão (${SENHA_PADRAO}).` : ''}
        confirmLabel="Sim, resetar"
        variant="danger"
      />
      <AlertDialog
        open={!!alertDlg}
        onClose={() => setAlertDlg(null)}
        title={alertDlg?.title ?? ''}
        description={alertDlg?.description}
        variant={alertDlg?.variant ?? 'info'}
      />
    </div>
  )
}
