/**
 * Página: Manutencao.
 */
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Database, ShieldAlert } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { Button, Card, Alert, LoadingSpinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'

interface GrupoManutencao {
  id: string
  label: string
  descricao: string
  registros: number
}

interface StatusManutencao {
  grupos: GrupoManutencao[]
  preservados: string[]
}

interface ResultadoManutencao {
  grupos_executados: string[]
  grupos_adicionados: string[]
  removidos: Record<string, number>
}

const CONFIRMACAO = 'RESETAR'

export default function Manutencao() {
  const { usuario } = useAuth()
  const [status, setStatus] = useState<StatusManutencao | null>(null)
  const [loading, setLoading] = useState(true)
  const [executando, setExecutando] = useState(false)
  const [error, setError] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [confirmacao, setConfirmacao] = useState('')

  const carregar = useCallback(() => {
    setLoading(true)
    setError('')
    api.get<StatusManutencao>('/manutencao/status')
      .then(r => setStatus(r.data))
      .catch(e => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { carregar() }, [carregar])

  if (usuario?.perfil !== 'admin') {
    return <Alert type="error" message="Acesso restrito ao administrador." />
  }
  if (usuario.email === 'admin@admin.com') {
    return <Alert type="error" message="A manutenção destrutiva não está disponível para o administrador demo." />
  }

  function toggleGrupo(id: string) {
    setSelecionados(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setSucesso('')
  }

  function selecionarComFluxo() {
    setSelecionados(new Set([
      'envios_fornecedor',
      'pedidos',
      'solicitacoes',
      'movimentacoes',
      'estoque',
      'notificacoes',
    ]))
    setSucesso('')
  }

  async function executar() {
    if (selecionados.size === 0) {
      setError('Selecione ao menos um grupo de dados para limpar.')
      return
    }
    if (confirmacao.trim().toUpperCase() !== CONFIRMACAO) {
      setError(`Digite ${CONFIRMACAO} para confirmar.`)
      return
    }

    setExecutando(true)
    setError('')
    setSucesso('')
    try {
      const r = await api.post<ResultadoManutencao>('/manutencao/executar', {
        grupos: Array.from(selecionados),
        confirmacao: confirmacao.trim(),
      })
      const total = Object.values(r.data.removidos).reduce((a, b) => a + b, 0)
      const extras = r.data.grupos_adicionados.length > 0
        ? ` Dependências incluídas automaticamente: ${r.data.grupos_adicionados.join(', ')}.`
        : ''
      setSucesso(`Limpeza concluída — ${total} registro(s) removido(s).${extras}`)
      setConfirmacao('')
      setSelecionados(new Set())
      carregar()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setExecutando(false)
    }
  }

  const totalSelecionado = status
    ? status.grupos.filter(g => selecionados.has(g.id)).reduce((s, g) => s + g.registros, 0)
    : 0

  return (
    <div className="max-w-3xl mx-auto w-full flex flex-col gap-5">
      <Card className="border-amber-200 bg-amber-50/60">
        <div className="flex gap-3 px-4 py-4 sm:px-6">
          <ShieldAlert size={22} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-900">Área de manutenção (somente testes)</p>
            <p className="text-sm text-amber-800 mt-1 leading-relaxed">
              Remove dados operacionais para reiniciar fluxos de solicitação, pedidos e estoque.
              Não apaga usuários, produtos, categorias, fornecedores nem períodos de configuração.
            </p>
          </div>
        </div>
      </Card>

      {error && <Alert type="error" message={error} />}
      {sucesso && <Alert type="success" message={sucesso} />}

      {loading ? (
        <Card><LoadingSpinner /></Card>
      ) : status && (
        <>
          <Card>
            <div className="px-4 sm:px-6 py-4 border-b border-stone-100 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Database size={18} className="text-stone-500" />
                <h2 className="text-sm font-semibold text-stone-800">Dados que podem ser limpos</h2>
              </div>
              <Button variant="secondary" onClick={selecionarComFluxo}>
                Selecionar fluxo completo
              </Button>
            </div>

            <div className="divide-y divide-stone-50">
              {status.grupos.map(grupo => (
                <label
                  key={grupo.id}
                  className="flex items-start gap-3 px-4 sm:px-6 py-4 cursor-pointer hover:bg-stone-50/80 transition-colors"
                >
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                    checked={selecionados.has(grupo.id)}
                    onChange={() => toggleGrupo(grupo.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-sm font-medium text-stone-900">{grupo.label}</p>
                      <span className="text-xs font-semibold tabular-nums text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                        {grupo.registros} registro{grupo.registros === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">{grupo.descricao}</p>
                  </div>
                </label>
              ))}
            </div>
          </Card>

          <Card>
            <div className="px-4 sm:px-6 py-4 border-b border-stone-100">
              <h2 className="text-sm font-semibold text-stone-800">Sempre preservado</h2>
            </div>
            <ul className="px-4 sm:px-6 py-4 text-sm text-stone-600 space-y-1.5 list-disc list-inside">
              {status.preservados.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Card>

          <Card className="border-red-200">
            <div className="px-4 sm:px-6 py-4 flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-900">Confirmar limpeza</p>
                  <p className="text-sm text-red-800 mt-1">
                    {selecionados.size === 0
                      ? 'Selecione os grupos acima.'
                      : `${selecionados.size} grupo(s) selecionado(s) — cerca de ${totalSelecionado} registro(s) serão apagados.`}
                    {' '}Digite <strong>{CONFIRMACAO}</strong> para executar.
                  </p>
                </div>
              </div>

              <input
                type="text"
                value={confirmacao}
                onChange={e => setConfirmacao(e.target.value)}
                placeholder={CONFIRMACAO}
                className="w-full max-w-xs px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                autoComplete="off"
              />

              <Button
                variant="danger"
                onClick={executar}
                loading={executando}
                disabled={selecionados.size === 0 || confirmacao.trim().toUpperCase() !== CONFIRMACAO}
                className="self-start"
              >
                Limpar dados selecionados
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
