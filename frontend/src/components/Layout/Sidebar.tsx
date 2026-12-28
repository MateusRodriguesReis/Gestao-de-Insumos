/**
 * Menu lateral com navegação por perfil e ação de logout.
 */
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import LogoMark from '../LogoMark'
import {
  filterVisibleNavItems,
  isNavItemActive,
} from '../../config/navigation'
import { NavIcon } from './navIcons'
import { labelPerfil } from '../../utils/perfil'

interface SidebarProps {
  collapsed?: boolean
  onClose?: () => void
}

export default function Sidebar({ collapsed = false, onClose }: SidebarProps) {
  const { usuario, hasPermission, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const visible = filterVisibleNavItems(usuario?.perfil, hasPermission)
    .filter(item => !(item.to === '/manutencao' && usuario?.email === 'admin@admin.com'))

  function handleLogout() {
    logout()
    navigate('/login')
    onClose?.()
  }

  return (
    <aside className={`app-sidebar flex flex-col h-full${collapsed ? ' is-collapsed' : ''}`}>
      <div className="app-sidebar-brand">
        {collapsed ? (
          <div className="app-sidebar-brand-collapsed">
            <LogoMark size={40} tone="onDark" className="app-sidebar-brand-logo" />
          </div>
        ) : (
          <div className="app-sidebar-brand-row">
            <LogoMark size={40} tone="onDark" className="app-sidebar-brand-logo" />
            <div className="app-sidebar-brand-copy">
              <p className="app-sidebar-brand-title">
                <span className="app-sidebar-brand-primary">Gestão</span>
                <span className="app-sidebar-brand-sep"> de </span>
                <span className="app-sidebar-brand-accent">Insumos</span>
              </p>
              <p className="app-sidebar-brand-sub">Cozinha escolar</p>
            </div>
          </div>
        )}
      </div>

      <div className="app-sidebar-nav-wrap">
        <nav className="app-sidebar-nav">
          {visible.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              title={collapsed ? item.label : undefined}
              className={() => {
                const active = isNavItemActive(item, location.pathname, location.search)
                return `app-sidebar-nav-link${active ? ' active' : ''}`
              }}
            >
              <NavIcon iconKey={item.iconKey} size={18} />
              <span className="app-sidebar-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="app-sidebar-bottom">
        <div className="app-sidebar-footer-row">
          <NavLink
            to="/conta"
            onClick={onClose}
            title={collapsed ? usuario?.nome : undefined}
            className={({ isActive }) =>
              `app-sidebar-bottom-link app-sidebar-profile${isActive ? ' active' : ''}`
            }
          >
            <div className="app-sidebar-profile-avatar">
              {usuario?.nome?.[0]?.toUpperCase()}
            </div>
            {!collapsed && (
              <div className="app-sidebar-profile-copy">
                <p className="app-sidebar-profile-name">{usuario?.nome}</p>
                <p className="app-sidebar-profile-meta">{labelPerfil(usuario?.perfil)}</p>
              </div>
            )}
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="app-sidebar-logout-icon"
            title="Sair do sistema"
            aria-label="Sair do sistema"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  )
}
