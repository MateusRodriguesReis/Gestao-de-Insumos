/**
 * Definição das rotas da aplicação (React Router) e proteção por autenticação.
 */
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Solicitar from './pages/Solicitar'
import SolicitarDetalhe from './pages/SolicitarDetalhe'
import Produtos from './pages/Produtos'
import Categorias from './pages/Categorias'
import Estoque from './pages/Estoque'
import Solicitacoes from './pages/Solicitacoes'
import Fornecedores from './pages/Fornecedores'
import Aquisicao from './pages/Aquisicao'
import Usuarios from './pages/Usuarios'
import Relatorios from './pages/Relatorios'
import Configuracoes from './pages/Configuracoes'
import Manutencao from './pages/Manutencao'
import MinhaConta from './pages/MinhaConta'
import Movimentacao from './pages/Movimentacao'
import FornecedorSolicitacoes from './pages/FornecedorSolicitacoes'
import FornecedorSolicitacaoDetalhe from './pages/FornecedorSolicitacaoDetalhe'
import Entradas from './pages/Entradas'
import ReceberEnvio from './pages/ReceberEnvio'
import type { Perfil } from './types'

function PrivateRoute({ children, perfis }: { children: React.ReactNode; perfis?: Perfil[] }) {
  const { token, hasPermission } = useAuth()
  if (!token) return <Navigate to="/login" replace />
  if (perfis && perfis.length > 0 && !hasPermission(perfis)) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RedirectSolicitarEdit() {
  const { id } = useParams<{ id: string }>()
  return <Navigate to={`/solicitacoes/${id}/editar`} replace />
}

function RedirectEstoqueReceber() {
  const { id } = useParams<{ id: string }>()
  return <Navigate to={`/entradas/receber/${id}`} replace />
}

function AppRoutes() {
  const { token } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={token ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="solicitacoes/nova" element={<PrivateRoute perfis={['docente','direcao','coordenacao']}><Solicitar /></PrivateRoute>} />
        <Route path="solicitacoes/:id/editar" element={<PrivateRoute perfis={['docente','direcao','coordenacao']}><Solicitar /></PrivateRoute>} />
        <Route path="solicitacoes/:id" element={<PrivateRoute perfis={['docente','direcao','coordenacao']}><SolicitarDetalhe /></PrivateRoute>} />
        <Route path="solicitacoes" element={<PrivateRoute perfis={['docente','direcao','coordenacao']}><Solicitacoes /></PrivateRoute>} />
        <Route path="solicitar" element={<Navigate to="/solicitacoes/nova" replace />} />
        <Route path="solicitar/:id" element={<RedirectSolicitarEdit />} />
        <Route path="movimentacao" element={<PrivateRoute perfis={['cozinha','docente','direcao','coordenacao','admin']}><Movimentacao /></PrivateRoute>} />
        <Route path="fornecedor/solicitacoes" element={<PrivateRoute perfis={['fornecedor']}><FornecedorSolicitacoes /></PrivateRoute>} />
        <Route path="fornecedor/solicitacoes/:id" element={<PrivateRoute perfis={['fornecedor']}><FornecedorSolicitacaoDetalhe /></PrivateRoute>} />
        <Route path="estoque" element={<PrivateRoute perfis={['cozinha','direcao','coordenacao']}><Estoque /></PrivateRoute>} />
        <Route path="entradas" element={<PrivateRoute perfis={['cozinha','direcao','coordenacao','admin']}><Entradas /></PrivateRoute>} />
        <Route path="entradas/receber/:id" element={<PrivateRoute perfis={['cozinha','direcao','coordenacao','admin']}><ReceberEnvio /></PrivateRoute>} />
        <Route path="estoque/receber/:id" element={<RedirectEstoqueReceber />} />
        <Route path="produtos" element={<PrivateRoute perfis={['direcao','coordenacao']}><Produtos /></PrivateRoute>} />
        <Route path="categorias" element={<PrivateRoute perfis={['direcao','coordenacao']}><Categorias /></PrivateRoute>} />
        <Route path="fornecedores" element={<PrivateRoute perfis={['direcao']}><Fornecedores /></PrivateRoute>} />
        <Route path="aquisicao" element={<PrivateRoute perfis={['direcao']}><Aquisicao /></PrivateRoute>} />
        <Route path="usuarios" element={<PrivateRoute perfis={['admin','direcao']}><Usuarios /></PrivateRoute>} />
        <Route path="relatorios" element={<PrivateRoute perfis={['direcao','coordenacao']}><Relatorios /></PrivateRoute>} />
        <Route path="configuracoes" element={<PrivateRoute perfis={['admin','direcao','coordenacao']}><Configuracoes /></PrivateRoute>} />
        <Route path="manutencao" element={<PrivateRoute perfis={['admin']}><Manutencao /></PrivateRoute>} />
        <Route path="conta" element={<MinhaConta />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}
