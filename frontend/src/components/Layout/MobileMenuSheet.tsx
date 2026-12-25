/**
 * Menu mobile (sheet) com links de navegação.
 */
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  filterVisibleNavItems,
  isNavItemActive,
  splitBottomNavItems,
} from '../../config/navigation'
import { NavIcon } from './navIcons'

interface MobileMenuSheetProps {
  open: boolean
  onClose: () => void
}

export default function MobileMenuSheet({ open, onClose }: MobileMenuSheetProps) {
  const { usuario, hasPermission, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const visible = filterVisibleNavItems(usuario?.perfil, hasPermission)
  const { overflow } = splitBottomNavItems(visible)

  if (!open) return null

  function handleLogout() {
    logout()
    navigate('/login')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <button
        type="button"
        className="absolute inset-0 bg-[rgba(7,22,48,0.45)] backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Fechar menu"
      />
      <div className="app-mobile-menu-sheet" role="dialog" aria-modal="true" aria-label="Mais opções">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#e8f0f8]">
          <p className="text-sm font-semibold text-[#0d2247]">Mais opções</p>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#4a6080] hover:bg-[#eef4fc]"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>
        <nav className="p-2 flex flex-col gap-0.5 max-h-[50vh] overflow-y-auto">
          {overflow.map(item => {
            const active = isNavItemActive(item, location.pathname, location.search)
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={`app-mobile-menu-link${active ? ' active' : ''}`}
              >
                <NavIcon iconKey={item.iconKey} size={18} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
        <div className="p-3 border-t border-[#e8f0f8]">
          <button type="button" onClick={handleLogout} className="app-mobile-menu-logout">
            <LogOut size={16} />
            Sair do sistema
          </button>
        </div>
      </div>
    </div>
  )
}
