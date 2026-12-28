/**
 * Componente de UI: index.
 */
import { ReactNode, ButtonHTMLAttributes } from 'react'
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { semantic } from '../../utils/semanticColors'

type BtnVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant; loading?: boolean; icon?: ReactNode; children: ReactNode
}
const btnStyles: Record<BtnVariant, string> = {
  primary:   'bg-gradient-to-br from-[#1a4480] to-[#3a7bd5] hover:brightness-105 text-white shadow-[0_2px_8px_rgba(26,68,128,0.22)]',
  secondary: 'bg-white hover:bg-[#eef4fc] text-[#1a2b45] border border-[#d1dde9] shadow-sm',
  danger:    'bg-red-600 hover:bg-red-700 text-white shadow-sm',
  ghost:     'text-[#4a6080] hover:bg-[#eef4fc]',
}
export function Button({ variant='primary', loading, icon, children, className='', disabled, ...rest }: ButtonProps) {
  return (
    <button {...rest} disabled={disabled||loading} className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${btnStyles[variant]} ${className}`}>
      {loading ? <Loader2 size={15} className="animate-spin"/> : icon}{children}
    </button>
  )
}

type BadgeVariant = 'default'|'success'|'warning'|'danger'|'info'|'purple'|'teal'
const badgeStyles: Record<BadgeVariant,string> = {
  default: semantic.neutral.badge,
  success: semantic.success.badge,
  warning: semantic.warning.badge,
  danger: semantic.danger.badge,
  info: semantic.info.badge,
  purple: semantic.purple.badge,
  teal: semantic.teal.badge,
}
export function Badge({ variant='default', children }: { variant?: BadgeVariant; children: ReactNode }) {
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeStyles[variant]}`}>{children}</span>
}
export function StatusSolicitacaoBadge({ status }: { status: string }) {
  const m: Record<string,{label:string;variant:BadgeVariant}> = {
    rascunho:{label:'Rascunho',variant:'default'}, enviada:{label:'Enviada',variant:'info'},
    em_analise:{label:'Em análise',variant:'warning'}, aprovada:{label:'Aprovada',variant:'success'}, rejeitada:{label:'Rejeitada',variant:'danger'},
  }
  const s = m[status]??{label:status,variant:'default' as BadgeVariant}
  return <Badge variant={s.variant}>{s.label}</Badge>
}
export function StatusEstoqueBadge({ status }: { status: string }) {
  const m: Record<string,{label:string;variant:BadgeVariant}> = {
    normal:{label:'Normal',variant:'success'}, proximo_vencimento:{label:'Próx. venc.',variant:'warning'},
    vencido:{label:'Vencido',variant:'danger'}, baixado:{label:'Baixado',variant:'default'}, perdido:{label:'Perdido',variant:'danger'},
    chegada:{label:'Aguardando checagem',variant:'warning'}, checado:{label:'Conferido',variant:'success'},
  }
  const s = m[status]??{label:status,variant:'default' as BadgeVariant}
  return <Badge variant={s.variant}>{s.label}</Badge>
}
export function StatusEnvioBadge({ status }: { status: string }) {
  const m: Record<string,{label:string;variant:BadgeVariant}> = {
    enviada:{label:'Aguardando resposta',variant:'warning'},
    respondida:{label:'Respondida',variant:'info'},
    aguardando_direcao:{label:'Em análise',variant:'warning'},
    aprovada:{label:'Em preparação',variant:'success'},
    rejeitada:{label:'Rejeitada',variant:'danger'},
    em_entrega:{label:'Em entrega',variant:'info'},
    entregue:{label:'Entregue',variant:'success'},
  }
  const s = m[status]??{label:status.replace(/_/g,' '),variant:'default' as BadgeVariant}
  return <Badge variant={s.variant}>{s.label}</Badge>
}
export function OrigemEntradaBadge({ origem }: { origem: string }) {
  const m: Record<string, { label: string; variant: BadgeVariant }> = {
    fornecedor: { label: 'Fornecedor', variant: 'info' },
    aquisicao_direta: { label: 'Aquisição direta', variant: 'purple' },
  }
  const s = m[origem] ?? { label: origem, variant: 'default' as BadgeVariant }
  return <Badge variant={s.variant}>{s.label}</Badge>
}
export function Card({ children, className='' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white border border-[#d1dde9] rounded-xl shadow-[0_1px_3px_rgba(10,22,40,0.06)] ${className}`}>
      {children}
    </div>
  )
}
export function CardHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 sm:px-6 py-4 border-b border-[#e8f0f8]">
      <h2 className="text-base font-semibold text-[#0d2247] leading-snug">{title}</h2>
      {actions && <div className="flex flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto [&>*]:w-full sm:[&>*]:w-auto">{actions}</div>}
    </div>
  )
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: string; error?: string }
export function Input({ label, error, className='', ...rest }: InputProps) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-sm font-medium text-stone-700">{label}</label>}
      <input {...rest} className={`w-full px-3 py-2 text-sm border rounded-lg outline-none transition-colors bg-white border-stone-300 placeholder-stone-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-stone-50 ${error?'border-red-400':''} ${className}`}/>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { label?: string; error?: string; children: ReactNode }
export function Select({ label, error, children, className='', ...rest }: SelectProps) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-sm font-medium text-stone-700">{label}</label>}
      <select {...rest} className={`w-full px-3 py-2 text-sm border rounded-lg outline-none bg-white border-stone-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 ${error?'border-red-400':''} ${className}`}>{children}</select>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
export function Textarea({ label, error, className='', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-sm font-medium text-stone-700">{label}</label>}
      <textarea {...rest} rows={3} className={`w-full px-3 py-2 text-sm border rounded-lg outline-none resize-none bg-white border-stone-300 placeholder-stone-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 ${error?'border-red-400':''} ${className}`}/>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}

interface ModalProps { open: boolean; onClose: ()=>void; title: string; children: ReactNode; footer?: ReactNode; size?: 'sm'|'md'|'lg'|'xl' }
const modalSizes = { sm:'max-w-md', md:'max-w-xl', lg:'max-w-2xl', xl:'max-w-4xl' }
export function Modal({ open, onClose, title, children, footer, size='md' }: ModalProps) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose}/>
      <div className={`relative w-full ${modalSizes[size]} bg-white rounded-2xl shadow-xl flex flex-col max-h-[90vh]`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100">
          <h3 className="text-base font-semibold text-stone-900">{title}</h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 transition-colors">
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" strokeLinecap="round"/></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-6 py-4 border-t border-stone-100 bg-stone-50 rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ message='Nenhum item encontrado', action }: { message?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-4 py-8 sm:py-12 text-stone-400">
      <svg width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" className="mb-3 opacity-40 shrink-0"><path d="M20 13V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7m16 0v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6m16 0H4" strokeLinecap="round" strokeLinejoin="round"/></svg>
      <p className="text-sm text-stone-500 leading-relaxed max-w-xs">{message}</p>
      {action && <div className="mt-4 w-full max-w-xs">{action}</div>}
    </div>
  )
}
export function LoadingSpinner() {
  return <div className="flex items-center justify-center py-8 sm:py-12"><Loader2 size={32} className="animate-spin text-brand-600"/></div>
}
export function TableScrollHint() {
  return (
    <p className="px-4 py-2 text-xs text-stone-400 border-b border-stone-100 xl:hidden">
      Role horizontalmente para ver todas as colunas.
    </p>
  )
}
export function Alert({ type, message }: { type: 'error'|'success'|'warning'; message: string }) {
  const s = {
    error: `${semantic.danger.bg} ${semantic.danger.border} ${semantic.danger.text}`,
    success: `${semantic.success.bg} ${semantic.success.border} ${semantic.success.text}`,
    warning: `${semantic.warning.bg} ${semantic.warning.border} ${semantic.warning.text}`,
  }
  return <div className={`px-4 py-3 rounded-lg border text-sm ${s[type]}`}>{message}</div>
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'primary' | 'danger'
  icon?: ReactNode
  onConfirm: () => void
  onClose: () => void
}
interface AlertDialogProps {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  variant?: 'info' | 'success' | 'warning' | 'error'
  icon?: ReactNode
  onClose: () => void
}
export function AlertDialog({
  open, title, description, confirmLabel = 'OK',
  variant = 'info', icon, onClose,
}: AlertDialogProps) {
  if (!open) return null
  const styles = {
    info:    { iconBg: 'bg-brand-100',    iconColor: 'text-brand-600',    btn: 'bg-brand-600 hover:bg-brand-700 text-white' },
    success: { iconBg: 'bg-emerald-100',  iconColor: 'text-emerald-600',  btn: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
    warning: { iconBg: 'bg-amber-100',    iconColor: 'text-amber-600',    btn: 'bg-amber-600 hover:bg-amber-700 text-white' },
    error:   { iconBg: 'bg-red-100',      iconColor: 'text-red-600',      btn: 'bg-red-600 hover:bg-red-700 text-white' },
  }[variant]
  const defaultIcon = variant === 'error'
    ? <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01" strokeLinecap="round"/></svg>
    : variant === 'warning'
      ? <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" strokeLinecap="round" strokeLinejoin="round"/></svg>
      : variant === 'success'
        ? <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" strokeLinecap="round" strokeLinejoin="round"/></svg>
        : <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01" strokeLinecap="round"/></svg>
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose}/>
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl p-6 flex flex-col gap-4">
        <div className="flex gap-4">
          <div className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center ${styles.iconBg} ${styles.iconColor}`}>
            {icon ?? defaultIcon}
          </div>
          <div className="flex flex-col gap-1 pt-0.5">
            <p className="text-base font-semibold text-stone-900">{title}</p>
            {description && <p className="text-sm text-stone-500 leading-relaxed">{description}</p>}
          </div>
        </div>
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors shadow-sm ${styles.btn}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open, title, description, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar',
  variant = 'primary', icon, onConfirm, onClose,
}: ConfirmDialogProps) {
  if (!open) return null
  const confirmStyle = variant === 'danger'
    ? 'bg-red-600 hover:bg-red-700 text-white'
    : 'bg-brand-600 hover:bg-brand-700 text-white'
  const iconBg = variant === 'danger' ? 'bg-red-100' : 'bg-brand-100'
  const iconColor = variant === 'danger' ? 'text-red-600' : 'text-brand-600'
  const defaultIcon = variant === 'danger'
    ? <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" strokeLinecap="round" strokeLinejoin="round"/></svg>
    : <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01" strokeLinecap="round"/></svg>
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose}/>
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl p-6 flex flex-col gap-4">
        <div className="flex gap-4">
          <div className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center ${iconBg} ${iconColor}`}>
            {icon ?? defaultIcon}
          </div>
          <div className="flex flex-col gap-1 pt-0.5">
            <p className="text-base font-semibold text-stone-900">{title}</p>
            {description && <p className="text-sm text-stone-500 leading-relaxed">{description}</p>}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            onClick={() => { onConfirm(); onClose() }}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors shadow-sm ${confirmStyle}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

interface TabsProps { tabs: {key:string;label:string}[]; active: string; onChange: (key:string)=>void }
export function Tabs({ tabs, active, onChange }: TabsProps) {
  return (
    <div className="flex gap-1 bg-stone-100 p-1 rounded-xl">
      {tabs.map(t => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            active === t.key ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
          }`}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

interface PaginationProps {
  total: number
  pagina: number
  porPagina: number
  onPagina: (p: number) => void
  onPorPagina?: (n: number) => void
  opcoesPorPagina?: number[]
}
export function Pagination({ total, pagina, porPagina, onPagina, onPorPagina, opcoesPorPagina = [10, 20, 30] }: PaginationProps) {
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const delta = 2
  const range: number[] = []
  for (let i = Math.max(1, paginaAtual - delta); i <= Math.min(totalPaginas, paginaAtual + delta); i++) {
    range.push(i)
  }
  return (
    <div className="px-4 sm:px-6 py-3 border-t border-stone-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-sm text-stone-500">
      {onPorPagina && (
        <div className="flex flex-wrap items-center gap-2 leading-relaxed">
          <span>Exibir</span>
          <select
            value={porPagina}
            onChange={e => { onPorPagina(Number(e.target.value)); onPagina(1) }}
            className="px-2 py-1 border border-stone-300 rounded-lg bg-white text-stone-700 text-sm focus:outline-none focus:border-brand-500"
          >
            {opcoesPorPagina.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <span>por página — <strong className="text-stone-700">{total}</strong> resultado{total !== 1 ? 's' : ''}</span>
        </div>
      )}
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPagina(Math.max(1, paginaAtual - 1))}
          disabled={paginaAtual === 1}
          className="p-1.5 rounded-lg hover:bg-stone-100 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ChevronLeft size={16}/>
        </button>
        {range[0] > 1 && (
          <>
            <button onClick={() => onPagina(1)} className="w-8 h-8 rounded-lg text-xs font-medium hover:bg-stone-100">1</button>
            {range[0] > 2 && <span className="px-1 text-stone-300">…</span>}
          </>
        )}
        {range.map(p => (
          <button key={p} onClick={() => onPagina(p)}
            className={`w-8 h-8 rounded-lg text-xs font-medium transition-colors ${p === paginaAtual ? 'bg-brand-600 text-white' : 'hover:bg-stone-100'}`}>
            {p}
          </button>
        ))}
        {range[range.length - 1] < totalPaginas && (
          <>
            {range[range.length - 1] < totalPaginas - 1 && <span className="px-1 text-stone-300">…</span>}
            <button onClick={() => onPagina(totalPaginas)} className="w-8 h-8 rounded-lg text-xs font-medium hover:bg-stone-100">{totalPaginas}</button>
          </>
        )}
        <button
          onClick={() => onPagina(Math.min(totalPaginas, paginaAtual + 1))}
          disabled={paginaAtual === totalPaginas}
          className="p-1.5 rounded-lg hover:bg-stone-100 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ChevronRight size={16}/>
        </button>
      </div>
    </div>
  )
}

export function FormActionsBar({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <Card>
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        {hint && <p className="text-sm text-stone-500 sm:max-w-md">{hint}</p>}
        <div className={`flex flex-col gap-2 sm:flex-row sm:justify-end sm:shrink-0 ${hint ? '' : 'sm:ml-auto w-full sm:w-auto'}`}>
          {children}
        </div>
      </div>
    </Card>
  )
}

