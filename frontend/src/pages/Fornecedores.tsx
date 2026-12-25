/**
 * Página: Fornecedores.
 */
import { useEffect, useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Fornecedor } from '../types'
import { Button, Card, CardHeader, Input, Modal, EmptyState, LoadingSpinner, Alert } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { formatCnpj, formatTelefone } from '../utils/masks'

export function Fornecedores() {
  const { canWrite } = useAuth()
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState<Fornecedor | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ razao_social:'', cnpj:'', contato:'', email:'', senha:'' })

  function load() {
    setLoading(true)
    api.get('/fornecedores').then(r => setFornecedores(r.data)).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  function openModal(f?: Fornecedor) {
    setEditando(f || null)
    setForm({
      razao_social: f?.razao_social || '',
      cnpj: f?.cnpj ? formatCnpj(f.cnpj) : '',
      contato: f?.contato ? formatTelefone(f.contato) : '',
      email: f?.usuario?.email || '',
      senha: '',
    })
    setError(''); setModal(true)
  }

  async function salvar() {
    if (!form.razao_social) return setError('Razão social é obrigatória')
    if (!form.email) return setError('E-mail é obrigatório')
    if (!editando && !form.senha) return setError('Senha é obrigatória para novo fornecedor')
    setSaving(true); setError('')
    try {
      if (editando) {
        const payload: Record<string, string> = {
          razao_social: form.razao_social,
          cnpj: form.cnpj,
          contato: form.contato,
          email: form.email.trim(),
        }
        if (form.senha) payload.senha = form.senha
        await api.put(`/fornecedores/${editando.id}`, payload)
      } else {
        await api.post('/fornecedores', form)
      }
      setModal(false); load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title={`Fornecedores (${fornecedores.length})`}
          actions={canWrite ? <Button icon={<Plus size={16}/>} onClick={() => openModal()}>Novo fornecedor</Button> : undefined}
        />
        {loading ? <LoadingSpinner/> : fornecedores.length === 0 ? <EmptyState/> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                    <tr className="border-b border-stone-100 text-left bg-stone-50">
                  {['Razão social','CNPJ','Telefone','Login (e-mail)', ...(canWrite ? [''] : [])].map((h,i) => (
                    <th key={i} className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {fornecedores.map(f => (
                  <tr key={f.id} className="hover:bg-stone-50">
                    <td className="px-4 py-1 font-medium text-stone-900">{f.razao_social}</td>
                    <td className="px-4 py-1 text-stone-500">{f.cnpj ? formatCnpj(f.cnpj) : '—'}</td>
                    <td className="px-4 py-1 text-stone-500">{f.contato ? formatTelefone(f.contato) : '—'}</td>
                    <td className="px-4 py-1 text-stone-500">{f.usuario?.email || '—'}</td>
                    {canWrite && (
                      <td className="px-4 py-1">
                        <button onClick={() => openModal(f)} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600"><Pencil size={15}/></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modal} onClose={() => setModal(false)} title={editando ? 'Editar fornecedor' : 'Novo fornecedor'} size="md"
        footer={<><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={salvar} loading={saving}>Salvar</Button></>}>
    <div className="flex flex-col gap-5">
          {error && <Alert type="error" message={error}/>}
          <Input label="Razão social *" value={form.razao_social} onChange={e => setForm({...form,razao_social:e.target.value})}/>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="CNPJ"
              value={form.cnpj}
              onChange={e => setForm({ ...form, cnpj: formatCnpj(e.target.value) })}
              placeholder="00.000.000/0001-00"
              inputMode="numeric"
            />
            <Input
              label="Telefone"
              value={form.contato}
              onChange={e => setForm({ ...form, contato: formatTelefone(e.target.value) })}
              placeholder="(00) 00000-0000"
              inputMode="tel"
            />
          </div>
          {!editando && (
            <p className="text-xs text-stone-500 border-t border-stone-100 pt-3">Credenciais de acesso ao sistema</p>
          )}
          <Input label="E-mail *" type="email" value={form.email} onChange={e => setForm({...form,email:e.target.value})}/>
          <Input
            label={editando ? 'Nova senha (opcional)' : 'Senha *'}
            type="password"
            value={form.senha}
            onChange={e => setForm({...form,senha:e.target.value})}
            placeholder={editando ? 'Deixe em branco para manter a atual' : undefined}
          />
        </div>
      </Modal>
    </div>
  )
}
export default Fornecedores
