/**
 * Layout principal autenticado (sidebar, topbar, conteúdo e navegação mobile).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronLeft, ChevronRight, LogOut } from 'lucide-react'
import Sidebar from './Sidebar'
import BottomNav from './BottomNav'
import MobileMenuSheet from './MobileMenuSheet'
import type { Notificacao } from '../../types'

import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../hooks/useNotifications'
import api from '../../services/api'

const SIDEBAR_COLLAPSED_KEY = 'gestao-insumos-sidebar-collapsed'

const titles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/solicitacoes': 'Solicitações',
  '/solicitacoes/nova': 'Nova solicitação',
  '/movimentacao': 'Movimentação',
  '/estoque': 'Estoque',
  '/entradas': 'Entradas (Recebimentos)',
  '/produtos': 'Produtos',
  '/categorias': 'Categorias',
  '/fornecedores': 'Fornecedores',
  '/aquisicao': 'Aquisição',
  '/usuarios': 'Usuários',
  '/relatorios': 'Relatórios',
  '/configuracoes': 'Configurações',
  '/manutencao': 'Manutenção',
  '/conta': 'Minha conta',
  '/fornecedor/solicitacoes': 'Pedidos',
}

function pageTitle(pathname: string, search: string): string {
  if (pathname === '/solicitacoes') {
    if (search.includes('tab=pedidos') || search.includes('tab=totais')) return 'Pedidos'
    if (search.includes('tab=cotacoes') || search.includes('tab=precos')) return 'Cotações de pedidos'
    return 'Solicitações'
  }
  if (pathname.endsWith('/editar')) return 'Editar solicitação'
  if (titles[pathname]) return titles[pathname]
  if (pathname.startsWith('/fornecedor/solicitacoes/')) return 'Detalhe do pedido'
  if (pathname.startsWith('/entradas/receber/')) return 'Conferir recebimento'
  if (pathname.startsWith('/solicitacoes/')) return 'Detalhe da solicitação'
  return 'Sistema'
}

export default function Layout() {
  const { usuario, token, logout, hasPermission } = useAuth()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true',
  )
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { notificacoes, naoLidas, setNaoLidas, setNotificacoes, carregarLista, marcarTodasLidas, apagarLidas } = useNotifications(!!token)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [apagandoLidas, setApagandoLidas] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const title = pageTitle(location.pathname, location.search)

  const notificacoesNaoLidas = useMemo(() => notificacoes.filter(n => !n.lido), [notificacoes])
  const notificacoesLidas = useMemo(() => notificacoes.filter(n => n.lido), [notificacoes])

  function navegarNotificacao(n: Notificacao) {
    if (!n.referencia_tipo || !n.referencia_id) return
    setDropdownOpen(false)
    if (n.referencia_tipo === 'solicitacao') {
      if (n.tipo === 'movimentacao_solicitada' && hasPermission(['cozinha', 'admin', 'direcao', 'coordenacao'])) {
        navigate('/movimentacao')
      } else if (n.tipo === 'movimentacao_separada' && (usuario?.perfil === 'docente' || usuario?.perfil === 'coordenacao')) {
        navigate(`/movimentacao?solicitacao=${n.referencia_id}${usuario?.perfil === 'coordenacao' ? '&visao=minhas' : ''}`)
      } else {
        navigate(`/solicitacoes/${n.referencia_id}`)
      }
    }
    else if (n.referencia_tipo === 'solicitacao_fornecedor') {
      if (usuario?.perfil === 'fornecedor') navigate(`/fornecedor/solicitacoes/${n.referencia_id}`)
      else if (n.tipo === 'cotacao_recebida') navigate('/solicitacoes?tab=cotacoes')
      else if (n.tipo === 'pedido_em_entrega' || n.tipo === 'estoque_chegada') {
        if (usuario?.perfil === 'cozinha' || usuario?.perfil === 'admin') {
          navigate(`/entradas/receber/${n.referencia_id}`)
        } else if (hasPermission(['direcao', 'coordenacao'])) {
          navigate('/entradas')
        } else {
          navigate('/solicitacoes?tab=pedidos')
        }
      } else if (n.tipo === 'pedido_entregue') {
        if (hasPermission(['cozinha', 'direcao', 'coordenacao', 'admin'])) {
          navigate('/entradas?fase=historico')
        } else {
          navigate('/solicitacoes?tab=pedidos')
        }
      } else if (n.tipo === 'cotacao_aprovada' || n.tipo === 'cotacao_rejeitada') {
        navigate('/solicitacoes?tab=cotacoes')
      } else {
        navigate('/solicitacoes?tab=cotacoes')
      }
    }
    else if (n.referencia_tipo === 'pedido') navigate('/solicitacoes?tab=pedidos')
    else if (n.referencia_tipo === 'estoque') navigate('/estoque')
  }

  function renderItemNotificacao(n: Notificacao) {
    return (
      <li key={n.id}>
        <button
          onClick={() => {
            marcarLida(n)
            navegarNotificacao(n)
          }}
          className={`w-full text-left px-4 py-3 hover:bg-[#eef4fc] transition-colors ${!n.lido ? 'bg-[rgba(58,123,213,0.06)]' : ''}`}
        >
          <p className={`text-sm ${!n.lido ? 'font-semibold text-[#0d2247]' : 'text-[#1a2b45]'}`}>{n.titulo}</p>
          {n.mensagem && <p className="text-xs text-[#4a6080] mt-0.5 line-clamp-2">{n.mensagem}</p>}
          <p className="text-[10px] text-[#98aec5] mt-1">{new Date(n.criado_em).toLocaleString('pt-BR')}</p>
        </button>
      </li>
    )
  }

  async function handleApagarLidas() {
    if (notificacoesLidas.length === 0) return
    setApagandoLidas(true)
    try {
      await apagarLidas()
    } finally {
      setApagandoLidas(false)
    }
  }

  function toggleSidebarCollapsed() {
    setSidebarCollapsed(prev => {
      const next = !prev
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next))
      return next
    })
  }

  async function marcarLida(n: Notificacao) {
    if (n.lido) return
    try {
      await api.put(`/notificacoes/${n.id}/lida`)
      setNotificacoes(prev => prev.map(x => x.id === n.id ? { ...x, lido: true } : x))
      setNaoLidas(prev => Math.max(0, prev - 1))
    } catch {
      /* ignore */
    }
  }

  function handleLogout() {
    logout()
    navigate('/login')
  }

  useEffect(() => {
    setDropdownOpen(false)
    setMobileMenuOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    if (dropdownOpen) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [dropdownOpen])

  return (
    <div className="app-shell flex h-screen overflow-hidden">
      <div className="app-sidebar-wrap hidden md:block">
        <Sidebar collapsed={sidebarCollapsed} />
        <button
          type="button"
          className="app-sidebar-toggle"
          onClick={toggleSidebarCollapsed}
          aria-label={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {sidebarCollapsed ? <ChevronRight size={14} strokeWidth={2.5} /> : <ChevronLeft size={14} strokeWidth={2.5} />}
        </button>
      </div>

      <MobileMenuSheet open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <header className="app-header flex items-center justify-between px-4 md:px-8 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <h1 className="app-page-heading truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-0.5">
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => {
                  setDropdownOpen(o => {
                    const abrindo = !o
                    if (abrindo) void carregarLista()
                    return abrindo
                  })
                }}
                className="relative p-2 rounded-lg text-[#4a6080] hover:text-[#1a4480] hover:bg-[#eef4fc] transition-colors"
                aria-label="Notificações"
              >
                <Bell size={18} />
                {naoLidas > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-[#1a4480] text-white text-[10px] font-bold">
                    {naoLidas > 99 ? '99+' : naoLidas}
                  </span>
                )}
              </button>
              {dropdownOpen && (
                <div className="absolute right-0 mt-1 w-[min(20rem,calc(100vw-2rem))] max-h-96 overflow-y-auto bg-white border border-[#d1dde9] rounded-xl shadow-[0_8px_30px_rgba(10,22,40,0.12)] z-50">
                  <div className="px-4 py-3 border-b border-[#e8f0f8] flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#1a2b45]">Notificações</p>
                    {notificacoesNaoLidas.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void marcarTodasLidas()}
                        className="text-xs font-medium text-[#1a4480] hover:text-[#0d2247] whitespace-nowrap"
                      >
                        Marcar todas lidas
                      </button>
                    )}
                  </div>
                  {notificacoes.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-[#98aec5] text-center">Nenhuma notificação</p>
                  ) : (
                    <div>
                      {notificacoesNaoLidas.length > 0 && (
                        <section>
                          <div className="px-4 py-2 bg-[#f4f8fc] border-b border-[#e8f0f8]">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1a4480]">
                              Não lidas ({notificacoesNaoLidas.length})
                            </p>
                          </div>
                          <ul className="divide-y divide-[#e8f0f8]">
                            {notificacoesNaoLidas.map(renderItemNotificacao)}
                          </ul>
                        </section>
                      )}
                      {notificacoesLidas.length > 0 && (
                        <section>
                          <div className="px-4 py-2 bg-stone-50 border-y border-[#e8f0f8] flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                              Lidas ({notificacoesLidas.length})
                            </p>
                            <button
                              type="button"
                              onClick={() => void handleApagarLidas()}
                              disabled={apagandoLidas}
                              className="text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              {apagandoLidas ? 'Apagando…' : 'Apagar lidas'}
                            </button>
                          </div>
                          <ul className="divide-y divide-[#e8f0f8]">
                            {notificacoesLidas.map(renderItemNotificacao)}
                          </ul>
                        </section>
                      )}
                      {notificacoesNaoLidas.length === 0 && notificacoesLidas.length === 0 && (
                        <p className="px-4 py-6 text-sm text-[#98aec5] text-center">Nenhuma notificação</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="md:hidden p-2 rounded-lg text-[#4a6080] hover:text-red-600 hover:bg-red-50 transition-colors"
              aria-label="Sair do sistema"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <main className="app-main flex flex-col flex-1 overflow-y-auto px-4 md:px-8 py-4 md:py-6">
          <Outlet />
          <div className="app-mobile-nav-spacer md:hidden" aria-hidden="true" />
        </main>

        <BottomNav onOpenMore={() => setMobileMenuOpen(true)} />
      </div>
    </div>
  )
}
