/** Tokens de cor semântica — urgência e categorias visuais. */

export type SemanticKey = 'info' | 'warning' | 'danger' | 'success' | 'neutral' | 'purple' | 'teal'

export const semantic = {
  info: {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    textStrong: 'text-blue-800',
    icon: 'text-blue-600',
    border: 'border-blue-200',
    badge: 'bg-blue-100 text-blue-700',
    row: 'bg-blue-50/40',
  },
  warning: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    textStrong: 'text-amber-800',
    icon: 'text-amber-600',
    border: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-700',
    row: 'bg-amber-50/40',
  },
  danger: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    textStrong: 'text-red-800',
    icon: 'text-red-600',
    border: 'border-red-200',
    badge: 'bg-red-100 text-red-700',
    row: 'bg-red-50/40',
  },
  success: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    textStrong: 'text-emerald-800',
    icon: 'text-emerald-600',
    border: 'border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-700',
    row: 'bg-emerald-50/40',
  },
  neutral: {
    bg: 'bg-stone-100',
    text: 'text-stone-700',
    textStrong: 'text-stone-800',
    icon: 'text-stone-600',
    border: 'border-stone-200',
    badge: 'bg-stone-100 text-stone-700',
    row: 'bg-stone-50/40',
  },
  purple: {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    textStrong: 'text-purple-800',
    icon: 'text-purple-600',
    border: 'border-purple-200',
    badge: 'bg-purple-100 text-purple-700',
    row: 'bg-purple-50/40',
  },
  teal: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    textStrong: 'text-teal-800',
    icon: 'text-teal-600',
    border: 'border-teal-200',
    badge: 'bg-teal-100 text-teal-700',
    row: 'bg-teal-50/40',
  },
} as const

/** Classes combinadas para atalhos de módulo (ícone + fundo). */
export function moduleActionClasses(key: SemanticKey): string {
  const s = semantic[key]
  return `${s.icon} ${s.bg}`
}
