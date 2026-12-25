/**
 * Mapeamento de ícones usados na navegação.
 */
import {
  LayoutDashboard, ClipboardList, ShoppingCart, Package, Tag,
  Warehouse, Truck, ShoppingBag, Users, BarChart3, Settings,
  ArrowLeftRight, UserCircle, MoreHorizontal, Wrench, PackageCheck,
} from 'lucide-react'
import type { NavIconKey } from '../../config/navigation'

export function NavIcon({ iconKey, size = 18 }: { iconKey: NavIconKey; size?: number }) {
  const props = { size, strokeWidth: 2 }
  switch (iconKey) {
    case 'dashboard': return <LayoutDashboard {...props} />
    case 'solicitacoes': return <ClipboardList {...props} />
    case 'pedidos': return <ShoppingCart {...props} />
    case 'movimentacao': return <ArrowLeftRight {...props} />
    case 'entradas': return <PackageCheck {...props} />
    case 'estoque': return <Warehouse {...props} />
    case 'produtos': return <Package {...props} />
    case 'categorias': return <Tag {...props} />
    case 'fornecedores': return <Truck {...props} />
    case 'aquisicao': return <ShoppingBag {...props} />
    case 'usuarios': return <Users {...props} />
    case 'relatorios': return <BarChart3 {...props} />
    case 'configuracoes': return <Settings {...props} />
    case 'manutencao': return <Wrench {...props} />
    case 'conta': return <UserCircle {...props} />
    default: return <MoreHorizontal {...props} />
  }
}
