/**
 * Página de conta do usuário logado (dados/senha).
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserCircle, LogOut } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Button, Card, Input, Alert } from '../components/ui'

export default function MinhaConta() {
  const { usuario, refreshUsuario, logout } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [senhaAtual, setSenhaAtual] = useState('')
  const [senhaNova, setSenhaNova] = useState('')
  const [senhaConfirma, setSenhaConfirma] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (usuario) setEmail(usuario.email)
  }, [usuario])

  async function salvar() {
    setError('')
    setSuccess('')
    if (!senhaAtual) return setError('Informe sua senha atual para confirmar as alterações')
    if (senhaNova && senhaNova !== senhaConfirma) return setError('A confirmação da nova senha não confere')
    if (!senhaNova && email.trim() === usuario?.email) return setError('Altere o e-mail ou informe uma nova senha')

    setSaving(true)
    try {
      const payload: { email?: string; senha_atual: string; senha_nova?: string } = {
        senha_atual: senhaAtual,
      }
      if (email.trim() !== usuario?.email) payload.email = email.trim()
      if (senhaNova) payload.senha_nova = senhaNova

      const { data } = await api.put('/auth/me', payload)
      refreshUsuario(data)
      setSenhaAtual('')
      setSenhaNova('')
      setSenhaConfirma('')
      setSuccess('Dados atualizados com sucesso')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5 max-w-lg w-full mx-auto md:mx-0 md:max-w-none">
      <div>
        <h1 className="text-xl font-semibold text-stone-900 flex items-center gap-2">
          <UserCircle size={22} className="text-brand-600"/>
          Minha conta
        </h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Atualize seu e-mail de acesso e senha. A senha atual é obrigatória para confirmar qualquer alteração.
        </p>
      </div>

      <Card className="p-6 flex flex-col gap-4">
        {error && <Alert type="error" message={error}/>}
        {success && <Alert type="success" message={success}/>}

        <div className="text-sm text-stone-600 pb-2 border-b border-stone-100">
          <p><span className="font-medium text-stone-800">Nome:</span> {usuario?.nome}</p>
          <p className="mt-1"><span className="font-medium text-stone-800">Perfil:</span> <span className="capitalize">{usuario?.perfil}</span></p>
        </div>

        <Input label="E-mail *" type="email" value={email} onChange={e => setEmail(e.target.value)}/>
        <Input label="Senha atual *" type="password" value={senhaAtual} onChange={e => setSenhaAtual(e.target.value)} placeholder="Obrigatória para salvar"/>
        <Input label="Nova senha" type="password" value={senhaNova} onChange={e => setSenhaNova(e.target.value)} placeholder="Deixe em branco para manter"/>
        <Input label="Confirmar nova senha" type="password" value={senhaConfirma} onChange={e => setSenhaConfirma(e.target.value)} placeholder="Repita a nova senha"/>

        <div className="flex justify-end pt-2">
          <Button onClick={salvar} loading={saving}>Salvar alterações</Button>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <button
          type="button"
          onClick={() => { logout(); navigate('/login') }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100 active:bg-red-100"
        >
          <LogOut size={16} />
          Sair do sistema
        </button>
      </Card>
    </div>
  )
}
