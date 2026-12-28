/**
 * Dashboard com resumo/indicadores por perfil.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ClipboardList, AlertTriangle, ShoppingCart,
  Package, Clock, CheckCircle2, ArrowRight, PackageCheck,
  Calendar, ChevronRight, ArrowLeftRight, Plus, Users, Settings, DollarSign,
} from 'lucide-react'
import api from '../services/api'
import type { DashboardStats, Solicitacao, Periodo, SolicitacaoFornecedor } from '../types'
import { LoadingSpinner, Card, StatusSolicitacaoBadge, StatusEnvioBadge } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { semantic, moduleActionClasses, type SemanticKey } from '../utils/semanticColors'
import { tituloSolicitacao, contextoSolicitacao } from '../utils/periodoLabel'

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const MESES_LOWER = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']

interface StatCard { label: string; value: number; valueSuffix?: string; icon: React.ReactNode; tone: SemanticKey; to?: string }
interface QuickAction { to: string; label: string; shortLabel?: string; icon: React.ReactNode; tone: SemanticKey; state?: object }

function saudacao(): string {
  const hora = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(new Date())
  const h = Number(hora)
  if (h < 5) return 'Boa madrugada'
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

function formatMesAno(date: Date): string {
  const mes = MESES_LOWER[date.getMonth()]
  return `${mes.charAt(0).toUpperCase() + mes.slice(1)} de ${date.getFullYear()}`
}

function DashboardShell({ children }: { children: ReactNode }) {
  return <div className="max-w-5xl mx-auto w-full flex flex-col gap-4 sm:gap-5">{children}</div>
}

function DashboardWelcome({ nome }: { nome?: string }) {
  const now = new Date()
  const primeiroNome = nome?.split(' ')[0] ?? 'usuário'
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1a4480] via-[#2563a8] to-[#3a7bd5] px-5 py-5 sm:px-6 sm:py-6 text-white shadow-[0_8px_28px_rgba(26,68,128,0.22)]">
      <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-6 right-8 h-24 w-24 rounded-full bg-white/5" aria-hidden />
      <div className="relative">
        <p className="text-sm font-medium text-white/75">{formatMesAno(now)}</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
          {saudacao()}, {primeiroNome}
        </h2>
      </div>
    </div>
  )
}

function SectionCard({
  title,
  action,
  children,
  noPadding,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  noPadding?: boolean
}) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-4 py-3.5 sm:px-6 sm:py-4">
        <h3 className="text-sm font-semibold text-stone-800">{title}</h3>
        {action}
      </div>
      <div className={noPadding ? '' : 'p-0'}>{children}</div>
    </Card>
  )
}

function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-0.5 text-xs font-medium text-brand-600 hover:text-brand-700 whitespace-nowrap">
      {children} <ChevronRight size={14}/>
    </Link>
  )
}

function StatCardContent({ card }: { card: StatCard }) {
  const s = semantic[card.tone]
  return (
    <div className="flex items-center gap-3 sm:block">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl sm:mb-3 sm:h-10 sm:w-10 sm:rounded-xl ${s.bg} ${s.icon}`}>
        {card.icon}
      </div>
      <div className="min-w-0 flex-1 sm:flex-none">
        <p className="text-xl font-bold tabular-nums text-stone-900 sm:text-2xl">
          {card.value}
          {card.valueSuffix && (
            <span className="ml-1.5 text-sm font-semibold text-stone-500 sm:text-base">{card.valueSuffix}</span>
          )}
        </p>
        <p className="mt-0.5 line-clamp-2 text-[0.6875rem] leading-snug text-stone-500 sm:text-xs">{card.label}</p>
      </div>
    </div>
  )
}

function StatGrid({ cards }: { cards: StatCard[] }) {
  const lastAlone = cards.length % 2 === 1
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
      {cards.map((card, i) => {
        const spanLast = lastAlone && i === cards.length - 1
        const wrapperClass = [
          card.to ? 'transition-shadow hover:shadow-md' : '',
          spanLast ? 'col-span-2 lg:col-span-1' : '',
        ].filter(Boolean).join(' ')
        const inner = <StatCardContent card={card}/>
        return (
          <Card key={i} className={wrapperClass}>
            {card.to ? (
              <Link to={card.to} className="block p-4 sm:p-5">{inner}</Link>
            ) : (
              <div className="p-4 sm:p-5">{inner}</div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function QuickActionLink({ action, compact }: { action: QuickAction; compact?: boolean }) {
  const label = compact && action.shortLabel ? action.shortLabel : action.label
  return (
    <Link
      to={action.to}
      state={action.state}
      className="flex min-h-[5.25rem] flex-col items-center justify-center gap-2 rounded-xl border border-stone-100 bg-stone-50/80 p-2.5 text-center transition-colors hover:bg-stone-50 active:bg-stone-100 sm:min-h-0 sm:p-4"
    >
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${moduleActionClasses(action.tone)}`}>
        {action.icon}
      </div>
      <span className={`font-medium leading-snug text-stone-700 ${compact ? 'text-[0.625rem]' : 'text-xs'}`}>
        {label}
      </span>
    </Link>
  )
}

function QuickActions({ actions }: { actions: QuickAction[] }) {
  const mobileCols =
    actions.length === 1 ? 'grid-cols-1' :
    actions.length === 2 ? 'grid-cols-2' :
    actions.length === 3 ? 'grid-cols-3' :
    'grid-cols-2'

  const desktopCols =
    actions.length <= 2 ? 'md:grid-cols-2' :
    actions.length === 3 ? 'md:grid-cols-3' :
    'md:grid-cols-3 lg:grid-cols-4'

  const compact = actions.length >= 3

  return (
    <>
      <div className={`grid ${mobileCols} gap-2.5 p-4 md:hidden`}>
        {actions.map(action => (
          <QuickActionLink key={action.to + action.label} action={action} compact={compact}/>
        ))}
      </div>
      <div className={`hidden gap-3 p-4 md:grid ${desktopCols}`}>
        {actions.map(action => (
          <QuickActionLink key={action.to + action.label} action={action}/>
        ))}
      </div>
    </>
  )
}

function ListRow({
  to,
  title,
  subtitle,
  trailing,
}: {
  to?: string
  title: string
  subtitle?: string
  trailing: ReactNode
}) {
  const inner = (
    <>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-stone-800 leading-snug">{title}</p>
        {subtitle && <p className="mt-0.5 text-xs text-stone-500 leading-relaxed line-clamp-2">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 max-w-[42%] sm:max-w-none">
        {trailing}
        {to && <ChevronRight size={16} className="text-stone-300 shrink-0"/>}
      </div>
    </>
  )

  const className = 'flex items-center gap-3 px-4 py-3.5 transition-colors sm:px-6'
  if (to) {
    return (
      <Link to={to} className={`${className} hover:bg-stone-50 active:bg-stone-100`}>
        {inner}
      </Link>
    )
  }
  return <div className={className}>{inner}</div>
}

function PeriodOpenBanner({ periodos }: { periodos: Periodo[] }) {
  const periodoNome = periodos[0]?.nome ?? ''
  return (
    <Card className="overflow-hidden border-brand-200/80 bg-gradient-to-br from-brand-50 via-white to-blue-50/80 shadow-sm">
      <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-5 sm:py-5">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-100">
            <Calendar size={20} className="text-brand-600"/>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-brand-900 leading-snug">
              {periodos.length > 1
                ? `${periodos.length} períodos abertos para solicitação`
                : `Período aberto — ${periodoNome}`}
            </p>
            <p className="mt-1 text-sm text-brand-700/90 leading-relaxed">
              Preencha e envie sua solicitação enquanto o período estiver ativo.
            </p>
          </div>
        </div>
        <Link
          to="/solicitacoes/nova"
          state={{ nova: true }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 active:bg-brand-800 sm:w-auto sm:shrink-0"
        >
          Nova solicitação <ArrowRight size={16}/>
        </Link>
      </div>
    </Card>
  )
}

function EstoqueAlertBanner({
  tone,
  title,
  message,
  to = '/estoque',
  linkLabel = 'Ver estoque',
}: {
  tone: 'warning' | 'danger' | 'info'
  title: string
  message: ReactNode
  to?: string
  linkLabel?: string
}) {
  const s = semantic[tone]
  return (
    <Card className={`${s.border} ${s.bg}`}>
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <AlertTriangle size={20} className={`${s.icon} mt-0.5 shrink-0`}/>
          <div className="min-w-0">
            <p className={`text-sm font-semibold ${s.textStrong}`}>{title}</p>
            <p className={`mt-1 text-sm leading-relaxed ${s.text}`}>{message}</p>
          </div>
        </div>
        <Link
          to={to}
          className={`inline-flex shrink-0 items-center gap-1 self-start rounded-lg px-3 py-2 text-xs font-semibold ${s.text} hover:opacity-80 bg-white/60 sm:bg-transparent sm:p-0`}
        >
          {linkLabel} <ArrowRight size={14}/>
        </Link>
      </div>
    </Card>
  )
}

function solicitacaoEmAndamento(solicitacoes: Solicitacao[], periodos: Periodo[]): Solicitacao | null {
  const periodoIds = new Set(periodos.map(p => p.id))
  const emAberto = solicitacoes.find(
    s => s.periodo_id && periodoIds.has(s.periodo_id) && (s.status === 'rascunho' || s.status === 'enviada'),
  )
  return emAberto ?? solicitacoes[0] ?? null
}

export default function Dashboard() {
  const { usuario, hasPermission } = useAuth()
  const isDocente = usuario?.perfil === 'docente'
  const isCoordenacao = usuario?.perfil === 'coordenacao'
  const isFornecedor = usuario?.perfil === 'fornecedor'
  const isCozinha = usuario?.perfil === 'cozinha'
  const canSolicitacoes = hasPermission(['docente', 'direcao', 'coordenacao'])
  const canPedidos = hasPermission(['direcao', 'coordenacao'])
  const canEstoque = hasPermission(['cozinha', 'direcao', 'coordenacao'])
  const [stats,     setStats]     = useState<DashboardStats | null>(null)
  const [periodos,  setPeriodos]  = useState<Periodo[]>([])
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([])
  const [envios,    setEnvios]    = useState<SolicitacaoFornecedor[]>([])
  const [recebimentosPendentes, setRecebimentosPendentes] = useState(0)
  const [loading,   setLoading]   = useState(true)

  useEffect(() => {
    if (isFornecedor) {
      api.get('/fornecedor/solicitacoes')
        .then(r => setEnvios(r.data))
        .finally(() => setLoading(false))
    } else if (isDocente) {
      Promise.all([
        api.get('/periodos/abertos'),
        api.get('/solicitacoes'),
      ]).then(([rPer, rSol]) => {
        setPeriodos(rPer.data)
        setSolicitacoes(rSol.data)
      }).finally(() => setLoading(false))
    } else if (isCozinha) {
      Promise.all([
        api.get('/dashboard/stats'),
        api.get('/estoque/recebimentos', { params: { fase: 'pendentes' } }),
      ]).then(([rStats, rRec]) => {
        setStats(rStats.data)
        setRecebimentosPendentes(rRec.data?.length ?? 0)
      }).finally(() => setLoading(false))
    } else {
      api.get('/dashboard/stats')
        .then(r => setStats(r.data))
        .finally(() => setLoading(false))
    }
  }, [isDocente, isFornecedor, isCozinha])

  if (loading) return <LoadingSpinner />

  // ── FORNECEDOR ──────────────────────────────────────────────────────────────
  if (isFornecedor) {
    const pendentes = envios.filter(e => e.status !== 'respondida').length
    return (
      <DashboardShell>
        <DashboardWelcome nome={usuario?.nome}/>

        <StatGrid cards={[
          { label: 'Pedidos recebidos', value: envios.length, icon: <ClipboardList size={20}/>, tone: 'info' },
          { label: 'Aguardando resposta', value: pendentes, icon: <Clock size={20}/>, tone: 'warning' },
        ]}/>

        <SectionCard
          title="Pedidos recentes"
          action={<SectionLink to="/fornecedor/solicitacoes">Ver todas</SectionLink>}
        >
          {envios.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-stone-400 sm:px-6">Nenhum pedido enviado para você ainda.</p>
          ) : (
            <div className="divide-y divide-stone-50">
              {envios.slice(0, 5).map(e => (
                <ListRow
                  key={e.id}
                  to={`/fornecedor/solicitacoes/${e.id}`}
                  title={e.periodo_nome ?? (e.mes ? `${MESES[e.mes - 1]} ${e.ano}` : 'Pedido')}
                  subtitle={`${e.total_itens ?? 0} itens`}
                  trailing={<StatusEnvioBadge status={e.status}/>}
                />
              ))}
            </div>
          )}
        </SectionCard>
      </DashboardShell>
    )
  }

  // ── DOCENTE ─────────────────────────────────────────────────────────────────
  if (isDocente) {
    const algumAberto = periodos.length > 0
    const minhaSol = solicitacaoEmAndamento(solicitacoes, periodos)
    const totalItens = minhaSol?.itens?.length ?? 0
    const aprovadas = solicitacoes.filter(s => s.status === 'aprovada').length

    const quickActions: QuickAction[] = [
      { to: '/solicitacoes/nova', label: 'Nova solicitação', shortLabel: 'Nova', icon: <Plus size={18}/>, tone: 'info', state: { nova: true } },
      { to: '/solicitacoes', label: 'Minhas solicitações', shortLabel: 'Solicitações', icon: <ClipboardList size={18}/>, tone: 'success' },
      { to: '/movimentacao', label: 'Movimentação', shortLabel: 'Movim.', icon: <ArrowLeftRight size={18}/>, tone: 'purple' },
    ]

    return (
      <DashboardShell>
        <DashboardWelcome nome={usuario?.nome}/>

        {algumAberto ? (
          <PeriodOpenBanner periodos={periodos}/>
        ) : (
          <Card>
            <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100">
                <Clock size={16} className="text-stone-400"/>
              </div>
              <p className="text-sm text-stone-500 leading-relaxed">
                Nenhum período de solicitação aberto no momento.
              </p>
            </div>
          </Card>
        )}

        <StatGrid cards={[
          { label: 'Total de solicitações', value: solicitacoes.length, icon: <ClipboardList size={20}/>, tone: 'info', to: '/solicitacoes' },
          {
            label: minhaSol ? tituloSolicitacao(minhaSol) : 'Nenhuma em andamento',
            value: totalItens,
            valueSuffix: totalItens === 1 ? 'item' : 'itens',
            icon: <CheckCircle2 size={20}/>,
            tone: 'success',
            to: minhaSol ? `/solicitacoes/${minhaSol.id}` : '/solicitacoes',
          },
          { label: 'Aprovadas', value: aprovadas, icon: <ArrowLeftRight size={20}/>, tone: 'purple' },
        ]}/>

        {solicitacoes.length > 0 && (
          <SectionCard
            title="Minhas solicitações recentes"
            action={<SectionLink to="/solicitacoes">Ver todas</SectionLink>}
          >
            <div className="divide-y divide-stone-50">
              {solicitacoes.slice(0, 5).map(s => (
                <ListRow
                  key={s.id}
                  to={`/solicitacoes/${s.id}`}
                  title={tituloSolicitacao(s)}
                  subtitle={[
                    contextoSolicitacao(s),
                    `${s.itens?.length ?? 0} ${(s.itens?.length ?? 0) === 1 ? 'item' : 'itens'}`,
                  ].filter(Boolean).join(' · ')}
                  trailing={<StatusSolicitacaoBadge status={s.status}/>}
                />
              ))}
            </div>
          </SectionCard>
        )}

        <SectionCard title="Ações rápidas" noPadding>
          <QuickActions actions={quickActions}/>
        </SectionCard>
      </DashboardShell>
    )
  }

  // ── COZINHA ───────────────────────────────────────────────────────────────────
  if (isCozinha) {
    const cards: StatCard[] = [
      { label: 'Aguardando recebimento', value: recebimentosPendentes, icon: <PackageCheck size={20}/>, tone: 'info', to: '/entradas' },
      ...(stats ? [
        { label: 'Próximos do vencimento', value: stats.itens_proximos_vencimento, icon: <AlertTriangle size={20}/>, tone: 'warning' as const, to: '/estoque' },
        { label: 'Itens vencidos', value: stats.itens_vencidos, icon: <AlertTriangle size={20}/>, tone: 'danger' as const, to: '/estoque' },
      ] satisfies StatCard[] : []),
    ]

    const quickActions: QuickAction[] = [
      { to: '/entradas', label: 'Entradas (Recebimentos)', icon: <PackageCheck size={18}/>, tone: 'info' },
      { to: '/estoque', label: 'Estoque', icon: <Package size={18}/>, tone: 'success' },
      { to: '/movimentacao', label: 'Movimentação', icon: <ArrowLeftRight size={18}/>, tone: 'purple' },
    ]

    return (
      <DashboardShell>
        <DashboardWelcome nome={usuario?.nome}/>

        {recebimentosPendentes > 0 && (
          <EstoqueAlertBanner
            tone="info"
            title="Recebimentos pendentes"
            message={<><span className="font-semibold">{recebimentosPendentes}</span> {recebimentosPendentes === 1 ? 'pedido aguardando' : 'pedidos aguardando'} conferência na cozinha</>}
            to="/entradas"
            linkLabel="Ver entradas"
          />
        )}

        {stats && stats.itens_vencidos > 0 && (
          <EstoqueAlertBanner
            tone="danger"
            title="Ação necessária no estoque"
            message={<><span className="font-semibold">{stats.itens_vencidos}</span> {stats.itens_vencidos === 1 ? 'item vencido' : 'itens vencidos'} — providenciar descarte</>}
          />
        )}
        {stats && stats.itens_proximos_vencimento > 0 && (
          <EstoqueAlertBanner
            tone="warning"
            title="Atenção no estoque"
            message={<><span className="font-semibold">{stats.itens_proximos_vencimento}</span> {stats.itens_proximos_vencimento === 1 ? 'item próximo do vencimento' : 'itens próximos do vencimento'} — usar com prioridade</>}
          />
        )}

        <StatGrid cards={cards}/>

        <SectionCard title="Ações rápidas" noPadding>
          <QuickActions actions={quickActions}/>
        </SectionCard>
      </DashboardShell>
    )
  }

  // ── ADMIN / COORD / DIRECAO ─────────────────────────────────────────────────
  const cards: StatCard[] = stats ? [
    ...(canSolicitacoes ? [
      { label: 'Solicitações do mês', value: stats.total_solicitacoes_mes, icon: <ClipboardList size={20}/>, tone: 'info' as const, to: '/solicitacoes' },
      { label: 'Pendentes de aprovação', value: stats.solicitacoes_pendentes, icon: <Clock size={20}/>, tone: 'teal' as const, to: '/solicitacoes' },
    ] : [
      { label: 'Solicitações do mês', value: stats.total_solicitacoes_mes, icon: <ClipboardList size={20}/>, tone: 'info' as const },
      { label: 'Pendentes de aprovação', value: stats.solicitacoes_pendentes, icon: <Clock size={20}/>, tone: 'teal' as const },
    ]),
    ...(canEstoque ? [
      { label: 'Próximos do vencimento', value: stats.itens_proximos_vencimento, icon: <AlertTriangle size={20}/>, tone: 'warning' as const, to: '/estoque' },
      { label: 'Itens vencidos', value: stats.itens_vencidos, icon: <AlertTriangle size={20}/>, tone: 'danger' as const, to: '/estoque' },
    ] : [
      { label: 'Próximos do vencimento', value: stats.itens_proximos_vencimento, icon: <AlertTriangle size={20}/>, tone: 'warning' as const },
      { label: 'Itens vencidos', value: stats.itens_vencidos, icon: <AlertTriangle size={20}/>, tone: 'danger' as const },
    ]),
    ...(canPedidos
      ? [
          { label: 'Pedidos abertos', value: stats.pedidos_abertos, icon: <ShoppingCart size={20}/>, tone: 'purple' as const, to: '/solicitacoes?tab=pedidos' },
          { label: 'Cotações pendentes', value: stats.cotacoes_pendentes ?? 0, icon: <DollarSign size={20}/>, tone: 'teal' as const, to: '/solicitacoes?tab=cotacoes' },
        ]
      : [{ label: 'Pedidos abertos', value: stats.pedidos_abertos, icon: <ShoppingCart size={20}/>, tone: 'purple' as const }]),
    ...(canEstoque && hasPermission(['direcao', 'coordenacao', 'admin'])
      ? [{ label: 'Aguardando recebimento', value: stats.recebimentos_pendentes ?? 0, icon: <PackageCheck size={20}/>, tone: 'info' as const, to: '/entradas' }]
      : []),
    ...(hasPermission(['direcao', 'coordenacao'])
      ? [{ label: 'Produtos ativos', value: stats.total_produtos_ativos, icon: <Package size={20}/>, tone: 'success' as const, to: '/produtos' }]
      : [{ label: 'Produtos ativos', value: stats.total_produtos_ativos, icon: <Package size={20}/>, tone: 'success' as const }]),
  ] : []

  const quickActions: QuickAction[] = [
    ...(usuario?.perfil === 'admin'
      ? [{ to: '/solicitacoes/nova', label: 'Nova solicitação', shortLabel: 'Nova', icon: <Plus size={18}/>, tone: 'info' as const, state: { nova: true } }]
      : []),
    ...(isCoordenacao ? [
      { to: '/solicitacoes/nova', label: 'Nova solicitação', shortLabel: 'Nova', icon: <Plus size={18}/>, tone: 'info' as const, state: { nova: true } },
      { to: '/solicitacoes?visao=minhas', label: 'Minhas solicitações', shortLabel: 'Minhas', icon: <ClipboardList size={18}/>, tone: 'success' as const },
      { to: '/movimentacao?visao=minhas', label: 'Minha movimentação', shortLabel: 'Movim.', icon: <ArrowLeftRight size={18}/>, tone: 'purple' as const },
    ] : []),
    ...(canSolicitacoes && !isCoordenacao ? [{ to: '/solicitacoes', label: 'Solicitações', icon: <ClipboardList size={18}/>, tone: 'info' as const }] : []),
    ...(isCoordenacao ? [{ to: '/solicitacoes', label: 'Solicitações dos docentes', shortLabel: 'Docentes', icon: <Users size={18}/>, tone: 'info' as const }] : []),
    ...(canPedidos ? [
      { to: '/solicitacoes?tab=pedidos', label: 'Pedidos', icon: <ShoppingCart size={18}/>, tone: 'purple' as const },
      { to: '/solicitacoes?tab=cotacoes', label: 'Cotações', icon: <DollarSign size={18}/>, tone: 'teal' as const },
    ] : []),
    ...(canEstoque ? [
      { to: '/estoque', label: 'Estoque', icon: <Package size={18}/>, tone: 'success' as const },
      ...(hasPermission(['direcao', 'coordenacao', 'admin'])
        ? [{ to: '/entradas', label: 'Entradas', icon: <PackageCheck size={18}/>, tone: 'info' as const }]
        : []),
    ] : []),
    ...(hasPermission(['direcao']) ? [{ to: '/aquisicao', label: 'Aquisição', icon: <ShoppingCart size={18}/>, tone: 'purple' as const }] : []),
    ...(hasPermission(['direcao', 'coordenacao']) ? [{ to: '/relatorios', label: 'Relatórios', icon: <CheckCircle2 size={18}/>, tone: 'info' as const }] : []),
    ...(hasPermission(['admin']) ? [{ to: '/usuarios', label: 'Usuários', icon: <Users size={18}/>, tone: 'info' as const }] : []),
    ...(hasPermission(['admin']) ? [{ to: '/configuracoes', label: 'Configurações', icon: <Settings size={18}/>, tone: 'success' as const }] : []),
  ]

  return (
    <DashboardShell>
      <DashboardWelcome nome={usuario?.nome}/>

      {stats && (stats.cotacoes_pendentes ?? 0) > 0 && canPedidos && (
        <EstoqueAlertBanner
          tone="info"
          title="Cotações aguardando aprovação"
          message={<><span className="font-semibold">{stats.cotacoes_pendentes}</span> {(stats.cotacoes_pendentes ?? 0) === 1 ? 'cotação aguardando' : 'cotações aguardando'} {hasPermission(['direcao']) ? 'sua aprovação' : 'aprovação da direção'}</>}
          to="/solicitacoes?tab=cotacoes"
          linkLabel="Ver cotações"
        />
      )}
      {stats && (stats.recebimentos_pendentes ?? 0) > 0 && hasPermission(['direcao', 'coordenacao', 'admin']) && (
        <EstoqueAlertBanner
          tone="info"
          title="Recebimentos em andamento"
          message={<><span className="font-semibold">{stats.recebimentos_pendentes}</span> {(stats.recebimentos_pendentes ?? 0) === 1 ? 'pedido aguardando' : 'pedidos aguardando'} conferência na cozinha</>}
          to="/entradas"
          linkLabel="Acompanhar entradas"
        />
      )}

      {stats && stats.itens_vencidos > 0 && (
        <EstoqueAlertBanner
          tone="danger"
          title="Ação necessária no estoque"
          message={<><span className="font-semibold">{stats.itens_vencidos}</span> {stats.itens_vencidos === 1 ? 'item vencido' : 'itens vencidos'} — providenciar descarte</>}
        />
      )}
      {stats && stats.itens_proximos_vencimento > 0 && (
        <EstoqueAlertBanner
          tone="warning"
          title="Atenção no estoque"
          message={<><span className="font-semibold">{stats.itens_proximos_vencimento}</span> {stats.itens_proximos_vencimento === 1 ? 'item próximo do vencimento' : 'itens próximos do vencimento'} — usar com prioridade</>}
        />
      )}

      <StatGrid cards={cards}/>

      {quickActions.length > 0 && (
        <SectionCard title="Ações rápidas" noPadding>
          <QuickActions actions={quickActions}/>
        </SectionCard>
      )}
    </DashboardShell>
  )
}
