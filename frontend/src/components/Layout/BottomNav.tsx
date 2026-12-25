/**
 * Navegação inferior para telas mobile.
 */
import { NavLink, useLocation } from 'react-router-dom'
import { MoreHorizontal } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  CONTA_NAV_ITEM,
  filterVisibleNavItems,
  isNavItemActive,
  splitBottomNavItems,
  type NavItemDef,
} from '../../config/navigation'
import { NavIcon } from './navIcons'

interface BottomNavProps {
  onOpenMore: () => void
}

function BottomNavLink({ item, active }: { item: NavItemDef; active: boolean }) {
  return (
    <NavLink
      to={item.to}
      className={`app-bottom-nav-link${active ? ' active' : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      <NavIcon iconKey={item.iconKey} size={22} />
      <span className="app-bottom-nav-label">{item.shortLabel || item.label}</span>
    </NavLink>
  )
}

export default function BottomNav({ onOpenMore }: BottomNavProps) {
  const { usuario, hasPermission } = useAuth()
  const location = useLocation()
  const visible = filterVisibleNavItems(usuario?.perfil, hasPermission)
  const { primary, overflow, showMore } = splitBottomNavItems(visible)
  const moreActive = overflow.some(item => isNavItemActive(item, location.pathname, location.search))

  return (
    <nav className="app-bottom-nav md:hidden" aria-label="Navegação principal">
      {primary.map(item => (
        <BottomNavLink
          key={item.to}
          item={item}
          active={isNavItemActive(item, location.pathname, location.search)}
        />
      ))}
      {showMore && (
        <button
          type="button"
          onClick={onOpenMore}
          className={`app-bottom-nav-link${moreActive ? ' active' : ''}`}
          aria-label="Mais opções"
        >
          <MoreHorizontal size={22} strokeWidth={2} />
          <span className="app-bottom-nav-label">Mais</span>
        </button>
      )}
      <BottomNavLink
        item={CONTA_NAV_ITEM}
        active={isNavItemActive(CONTA_NAV_ITEM, location.pathname, location.search)}
      />
    </nav>
  )
}
