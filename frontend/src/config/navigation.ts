/**
 * Configuração de navegação/menu e regras de visibilidade por perfil.
 */
import type { Perfil } from '../types'

export type NavIconKey =
  | 'dashboard'
  | 'solicitacoes'
  | 'pedidos'
  | 'movimentacao'
  | 'estoque'
  | 'produtos'
  | 'categorias'
  | 'fornecedores'
  | 'aquisicao'
  | 'usuarios'
  | 'relatorios'
  | 'configuracoes'
  | 'entradas'
  | 'manutencao'
  | 'conta'

export interface NavItemDef {
  to: string
  label: string
  shortLabel?: string
  iconKey: NavIconKey
  perfis: Perfil[]
}

const NAV_ITEMS: NavItemDef[] = [
  { to: '/dashboard', label: 'Dashboard', shortLabel: 'Início', iconKey: 'dashboard', perfis: [] },
  { to: '/solicitacoes', label: 'Solicitações', shortLabel: 'Solicit.', iconKey: 'solicitacoes', perfis: ['admin', 'docente', 'direcao', 'coordenacao'] },
  { to: '/solicitacoes?tab=pedidos', label: 'Pedidos', iconKey: 'pedidos', perfis: ['direcao', 'coordenacao'] },
  { to: '/fornecedor/solicitacoes', label: 'Pedidos', iconKey: 'pedidos', perfis: ['fornecedor'] },
  { to: '/movimentacao', label: 'Movimentação', shortLabel: 'Movim.', iconKey: 'movimentacao', perfis: ['cozinha', 'docente', 'direcao', 'coordenacao', 'admin'] },
  { to: '/entradas', label: 'Entradas', shortLabel: 'Entradas', iconKey: 'entradas', perfis: ['cozinha', 'direcao', 'coordenacao', 'admin'] },
  { to: '/estoque', label: 'Estoque', iconKey: 'estoque', perfis: ['cozinha', 'direcao', 'coordenacao'] },
  { to: '/produtos', label: 'Produtos', iconKey: 'produtos', perfis: ['admin', 'direcao'] },
  { to: '/categorias', label: 'Categorias', iconKey: 'categorias', perfis: ['admin', 'direcao'] },
  { to: '/fornecedores', label: 'Fornecedores', iconKey: 'fornecedores', perfis: ['admin'] },
  { to: '/aquisicao', label: 'Aquisição', iconKey: 'aquisicao', perfis: ['direcao'] },
  { to: '/usuarios', label: 'Usuários', iconKey: 'usuarios', perfis: ['admin'] },
  { to: '/relatorios', label: 'Relatórios', iconKey: 'relatorios', perfis: ['direcao', 'coordenacao'] },
  { to: '/configuracoes', label: 'Configurações', iconKey: 'configuracoes', perfis: ['admin'] },
  { to: '/manutencao', label: 'Manutenção', iconKey: 'manutencao', perfis: ['admin'] },
]

export const CONTA_NAV_ITEM: NavItemDef = {
  to: '/conta',
  label: 'Perfil',
  iconKey: 'conta',
  perfis: [],
}

const MAX_BOTTOM_NAV = 4

export function filterVisibleNavItems(
  perfil: Perfil | undefined,
  hasPermission: (perfis: Perfil[]) => boolean,
): NavItemDef[] {
  return NAV_ITEMS.filter(item => {
    if (item.to.startsWith('/fornecedor/')) return perfil === 'fornecedor'
    if (item.perfis.length === 0) return true
    return hasPermission(item.perfis)
  })
}

export function isNavItemActive(item: NavItemDef, pathname: string, search: string): boolean {
  if (item.to === '/conta') return pathname === '/conta'
  const params = new URLSearchParams(search)
  const tab = params.get('tab')
  const pedidosTabActive = pathname === '/solicitacoes'
    && (tab === 'pedidos' || tab === 'totais' || tab === 'cotacoes' || tab === 'precos')
  if (item.to === '/solicitacoes') {
    return pathname.startsWith('/solicitacoes') && !pedidosTabActive
  }
  if (item.to.includes('tab=pedidos')) {
    return pedidosTabActive
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

export function splitBottomNavItems(visible: NavItemDef[]): {
  primary: NavItemDef[]
  overflow: NavItemDef[]
  showMore: boolean
} {
  if (visible.length <= MAX_BOTTOM_NAV - 1) {
    return { primary: visible, overflow: [], showMore: false }
  }
  return {
    primary: visible.slice(0, MAX_BOTTOM_NAV - 2),
    overflow: visible.slice(MAX_BOTTOM_NAV - 2),
    showMore: true,
  }
}
