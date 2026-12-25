/**
 * Página de login (autenticação do usuário).
 */
import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Mail, Lock, Eye, EyeOff, LogIn,
  ShieldCheck, Package, ClipboardList,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/ui'
import LogoMark from '../components/LogoMark'
import { getErrorMessage } from '../services/api'

const CHIPS = [
  { icon: ClipboardList, label: 'Solicitações' },
  { icon: Package, label: 'Estoque e compras' },
  { icon: ShieldCheck, label: 'Acesso por perfil' },
]

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { login } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, senha)
      navigate('/dashboard')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex font-['Sora',sans-serif]">
      {/* Painel esquerdo — destaque visual */}
      <aside className="hidden lg:flex lg:flex-1 relative flex-col justify-between overflow-hidden bg-[#071630]">
        <div
          className="absolute inset-0 z-0"
          style={{
            background: `
              radial-gradient(ellipse 70% 55% at 20% 15%, rgba(58,123,213,0.35) 0%, transparent 60%),
              radial-gradient(ellipse 60% 50% at 80% 80%, rgba(30,90,168,0.30) 0%, transparent 60%),
              linear-gradient(160deg, #071630 0%, #0d2447 45%, #132f5c 100%)
            `,
          }}
        />
        <div
          className="absolute inset-0 z-[1] opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.15) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        <div className="relative z-[2] px-11 pt-10">
          <div className="flex items-center gap-3 mb-6">
            <LogoMark size={44} tone="onDark" />
            <div>
              <p className="text-white font-bold text-[1.35rem] tracking-wide leading-tight">
                Gestão de Insumos
              </p>
              <p className="text-[#b8cce4] text-[0.67rem] uppercase tracking-[0.08em] mt-0.5">
                Cozinha escolar
              </p>
            </div>
          </div>
          <div className="w-10 h-0.5 rounded-full bg-gradient-to-r from-[#3a7bd5] to-transparent" />
        </div>

        <div className="relative z-[2] px-11 pb-9">
          <div className="flex flex-wrap gap-2 mb-4">
            {CHIPS.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[rgba(58,123,213,0.38)] bg-[rgba(10,22,50,0.55)] text-[#d6e4f7] text-[0.7rem] font-medium backdrop-blur-sm"
              >
                <Icon size={12} />
                {label}
              </span>
            ))}
          </div>
          <h1 className="font-['Source_Serif_4',serif] italic font-light text-[1.65rem] text-white leading-snug mb-2">
            Controle de insumos para a cozinha escolar
          </h1>
          <p className="text-[#b8cce4] text-[0.79rem] font-light leading-relaxed max-w-md">
            Solicitações de compra, cotações com fornecedores, movimentação de estoque e
            relatórios — em um só lugar, com acesso por perfil.
          </p>
          <p className="text-[rgba(184,204,228,0.5)] text-[0.67rem] tracking-wider font-light mt-5">
            Sistema web para gestão de suprimentos
          </p>
        </div>
      </aside>

      {/* Painel direito — formulário */}
      <main className="flex-1 flex flex-col bg-[#eef4fc]">
        <div className="lg:hidden bg-[#071630] px-6 py-5 flex items-center gap-3">
          <LogoMark size={36} tone="onDark" />
          <div>
            <p className="text-white text-sm font-semibold">Gestão de Insumos</p>
            <p className="text-[#b8cce4] text-[0.65rem] uppercase tracking-wider">Cozinha escolar · Estoque e compras</p>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-[400px] bg-white rounded-2xl shadow-[0_2px_8px_rgba(10,22,40,0.07),0_12px_40px_rgba(10,22,40,0.11)] px-9 pt-10 pb-8 relative overflow-hidden animate-[fadeUp_0.42s_ease_both]">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#1a4480] to-[#3a7bd5] rounded-t-2xl" />

            <div className="flex items-center gap-3 mb-8">
              <LogoMark size={44} tone="onLight" />
              <div>
                <p className="font-bold text-[#0d2247] text-[1.08rem] tracking-wide leading-none">
                  Gestão de Insumos
                </p>
                <p className="text-[#4a6080] text-[0.68rem] uppercase tracking-[0.07em] mt-1">
                  Cozinha escolar
                </p>
              </div>
            </div>

            <div className="mb-6">
              <h2 className="text-[#1a2b45] font-semibold text-2xl mb-1">Bem-vindo de volta</h2>
              <p className="text-[#4a6080] text-[0.82rem] font-light">
                Entre com seu e-mail e senha para acessar o sistema.
              </p>
            </div>

            {error && (
              <div className="mb-4">
                <Alert type="error" message={error} />
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-[0.68rem] font-semibold text-[#4a6080] uppercase tracking-wider mb-1.5"
                >
                  E-mail
                </label>
                <div className="relative">
                  <Mail
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a9ab5] pointer-events-none"
                  />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-[10px] border border-[#dde5f0] bg-[#f7fafd] text-[#1a2b45] text-[0.86rem] placeholder-[#b0bfd4] outline-none transition focus:border-[#3a7bd5] focus:ring-[3px] focus:ring-[#3a7bd5]/[0.10] focus:bg-white"
                    placeholder="seu@email.com"
                    required
                    autoFocus
                    autoComplete="email"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="senha"
                  className="block text-[0.68rem] font-semibold text-[#4a6080] uppercase tracking-wider mb-1.5"
                >
                  Senha
                </label>
                <div className="relative">
                  <Lock
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a9ab5] pointer-events-none"
                  />
                  <input
                    id="senha"
                    type={mostrarSenha ? 'text' : 'password'}
                    value={senha}
                    onChange={e => setSenha(e.target.value)}
                    className="w-full pl-10 pr-11 py-3 rounded-[10px] border border-[#dde5f0] bg-[#f7fafd] text-[#1a2b45] text-[0.86rem] placeholder-[#b0bfd4] outline-none transition focus:border-[#3a7bd5] focus:ring-[3px] focus:ring-[#3a7bd5]/[0.10] focus:bg-white"
                    placeholder="Digite sua senha"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(v => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8a9ab5] hover:text-[#4a6080] transition-colors"
                    aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {mostrarSenha ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full flex items-center justify-center gap-2.5 bg-gradient-to-br from-[#1a4480] to-[#2d6abf] hover:from-[#153a6e] hover:to-[#255da8] disabled:opacity-60 disabled:cursor-not-allowed text-white text-[0.88rem] font-semibold py-3.5 rounded-[10px] shadow-[0_2px_8px_rgba(26,68,128,0.28)] hover:shadow-[0_4px_16px_rgba(26,68,128,0.36)] transition-all tracking-[0.01em]"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Entrando...
                  </>
                ) : (
                  <>
                    <LogIn size={17} />
                    Entrar
                  </>
                )}
              </button>
            </form>

            <p className="text-center text-[#8a9ab5] text-[0.72rem] font-light mt-6">
              Acesso restrito a usuários autorizados.
            </p>
          </div>
        </div>

        <p className="text-center text-[#8a9ab5] text-[0.68rem] font-light pb-5">
          © {new Date().getFullYear()} · Gestão de Insumos
        </p>
      </main>
    </div>
  )
}
