/**
 * Marca/ícone visual do sistema usado em login e sidebar.
 */
import { ChefHat } from 'lucide-react'

interface LogoMarkProps {
  size?: number
  className?: string
  /** Mantido por compatibilidade; o ícone é o mesmo em todos os fundos */
  tone?: 'onDark' | 'onLight'
}

/** Ícone do sistema — caixa azul em gradiente + chapéu de chef (mesmo do login) */
export default function LogoMark({ size = 44, className = '' }: LogoMarkProps) {
  const iconSize = Math.max(16, Math.round(size * 0.46))
  const radius = Math.max(8, Math.round(size * 0.22))

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-[#1e5aa8] to-[#3a7bd5] text-white shadow-[0_4px_14px_rgba(30,90,168,0.28)] ${className}`}
      style={{ width: size, height: size, borderRadius: radius }}
      role="img"
      aria-label="Gestão de Insumos"
    >
      <ChefHat size={iconSize} strokeWidth={2} />
    </div>
  )
}
