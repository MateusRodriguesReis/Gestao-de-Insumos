/**
 * Contexto de autenticação: usuário logado, login/logout e verificação de permissão.
 */
import { createContext, useContext, useState, useCallback, ReactNode } from 'react'
import api from '../services/api'
import type { Usuario, Perfil } from '../types'

interface AuthContextType {
  usuario: Usuario | null
  token: string | null
  login: (email: string, senha: string) => Promise<void>
  logout: () => void
  refreshUsuario: (usuario: Usuario) => void
  hasPermission: (perfis: Perfil[]) => boolean
  canWrite: boolean
  canAprovarSolicitacaoDocente: boolean
  canEditCatalogo: boolean
  canGerenciarProvisorios: boolean
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(() => {
    const raw = localStorage.getItem('usuario')
    return raw ? JSON.parse(raw) : null
  })
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'))

  const login = useCallback(async (email: string, senha: string) => {
    const { data } = await api.post('/auth/login', { email, senha })
    localStorage.setItem('token', data.access_token)
    localStorage.setItem('usuario', JSON.stringify(data.usuario))
    setToken(data.access_token)
    setUsuario(data.usuario)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    localStorage.removeItem('usuario')
    setToken(null)
    setUsuario(null)
  }, [])

  const refreshUsuario = useCallback((u: Usuario) => {
    localStorage.setItem('usuario', JSON.stringify(u))
    setUsuario(u)
  }, [])

  const hasPermission = useCallback(
    (perfis: Perfil[]) => {
      if (!usuario) return false
      if (usuario.perfil === 'admin') return true
      if (perfis.length === 0) return true
      return perfis.includes(usuario.perfil)
    },
    [usuario]
  )

  const canWrite = !!usuario && usuario.perfil !== 'coordenacao'
  const canAprovarSolicitacaoDocente = !!usuario && ['admin', 'direcao', 'coordenacao'].includes(usuario.perfil)
  const canEditCatalogo = !!usuario && ['admin', 'direcao', 'coordenacao'].includes(usuario.perfil)
  const canGerenciarProvisorios = canEditCatalogo

  return (
    <AuthContext.Provider value={{ usuario, token, login, logout, refreshUsuario, hasPermission, canWrite, canAprovarSolicitacaoDocente, canEditCatalogo, canGerenciarProvisorios }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fora do AuthProvider')
  return ctx
}
