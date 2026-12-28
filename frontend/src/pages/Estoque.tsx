/**
 * Página: Estoque.
 */
import { useEffect, useState, useMemo, Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Plus, CheckCircle, Trash2, AlertTriangle, Clock, Package, Printer } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { Estoque, Produto, Fornecedor } from '../types'
import { Button, Card, CardHeader, Input, Select, Textarea, Modal, EmptyState, LoadingSpinner, Alert, StatusEstoqueBadge, OrigemEntradaBadge, ConfirmDialog, TableScrollHint } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { semantic } from '../utils/semanticColors'
import { groupEstoquePorCategoria } from '../utils/groupByCategoria'
import { exportarListaInsumosEstoque, geradorFromUsuario } from '../utils/listaInsumosPdf'

function formatarDataIso(valor?: string | null): string {
  if (!valor) return '—'
  const partes = valor.slice(0, 10).split('-')
  if (partes.length !== 3) return valor
  return `${partes[2]}/${partes[1]}/${partes[0]}`
}

export default function EstoquePage() {
  const { canWrite, usuario } = useAuth()
  const geradorPdf = geradorFromUsuario(usuario)
  const [itens, setItens] = useState<Estoque[]>([])
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFiltro, setStatusFiltro] = useState('')
  const [origemFiltro, setOrigemFiltro] = useState('')
  const [modalEntrada, setModalEntrada] = useState(false)
  const [modalMov, setModalMov] = useState(false)
  const [estoqueSelId, setEstoqueSelId] = useState('')
  const [checando, setChecando] = useState<Estoque | null>(null)
  const [qtdChecagem, setQtdChecagem] = useState('')
  const [savingChecagem, setSavingChecagem] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [descartarItem, setDescartarItem] = useState<Estoque | null>(null)
  const [descartarTodos, setDescartarTodos] = useState(false)
  const [formEntrada, setFormEntrada] = useState({ produto_id:'', fornecedor_id:'', quantidade_recebida:'', data_entrada:'', data_validade:'', lote:'', observacao:'' })
  const [formMov, setFormMov] = useState({ tipo:'saida', quantidade:'', motivo:'' })

  function loadEstoque() {
    setLoading(true)
    api.get('/estoque', { params: { status: statusFiltro || undefined } })
      .then(r => setItens(r.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }
  useEffect(() => { loadEstoque() }, [statusFiltro])
  useEffect(() => {
    Promise.all([
      api.get('/produtos'),
      api.get('/fornecedores'),
    ]).then(([p,f]) => { setProdutos(p.data); setFornecedores(f.data) }).catch(() => {})
  }, [])

  async function salvarEntrada() {
    if (!formEntrada.produto_id || !formEntrada.quantidade_recebida || !formEntrada.data_entrada || !formEntrada.data_validade)
      return setError('Produto, quantidade e datas são obrigatórios')
    setSaving(true); setError('')
    try {
      await api.post('/estoque', { ...formEntrada, quantidade_recebida: Number(formEntrada.quantidade_recebida), fornecedor_id: formEntrada.fornecedor_id || undefined })
      setModalEntrada(false); loadEstoque()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  async function salvarMovimentacao() {
    if (!formMov.quantidade || Number(formMov.quantidade) <= 0) return setError('Quantidade inválida')
    setSaving(true); setError('')
    try {
      await api.post('/estoque/movimentacoes', { estoque_id: estoqueSelId, tipo: formMov.tipo, quantidade: Number(formMov.quantidade), motivo: formMov.motivo || undefined })
      setModalMov(false); loadEstoque()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  async function confirmarChecagem() {
    if (!checando) return
    const qtd = parseFloat(qtdChecagem)
    if (isNaN(qtd) || qtd < 0) return setError('Quantidade inválida')
    setSavingChecagem(true); setError('')
    try {
      await api.put(`/estoque/${checando.id}/checar`, { quantidade_atual: qtd })
      setChecando(null)
      await loadEstoque()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSavingChecagem(false) }
  }

  async function descartarVencido(item: Estoque) {
    setError('')
    try {
      await api.post(`/estoque/${item.id}/descartar`)
      setDescartarItem(null)
      await loadEstoque()
    } catch (e) { setError(getErrorMessage(e)) }
  }

  async function descartarTodosVencidos() {
    setError('')
    try {
      for (const item of vencidos) {
        await api.post(`/estoque/${item.id}/descartar`)
      }
      setDescartarTodos(false)
      await loadEstoque()
    } catch (e) { setError(getErrorMessage(e)) }
  }

  const today = new Date().toISOString().split('T')[0]
  const vencidos = itens.filter(e => e.status === 'vencido')
  const proximos = itens.filter(e => e.status === 'proximo_vencimento')
  const aguardandoChecagem = itens.filter(e => e.status === 'chegada')
  const itensFiltrados = origemFiltro ? itens.filter(e => e.origem_entrada === origemFiltro) : itens
  const estoquePorCategoria = useMemo(
    () => groupEstoquePorCategoria(itensFiltrados),
    [itensFiltrados],
  )
  const colCount = canWrite ? 8 : 7

  return (
    <div className="flex flex-col gap-5">
      {canWrite && (
        <p className="text-sm text-stone-500">
          Recebimentos de fornecedor em{' '}
          <Link to="/entradas" className="font-medium text-brand-600 hover:text-brand-800">
            Entradas (Recebimentos)
          </Link>
          .
        </p>
      )}
      {(vencidos.length > 0 || proximos.length > 0) && (
        <div className="flex flex-col gap-2">
          {vencidos.length > 0 && (
            <div className={`${semantic.danger.bg} border ${semantic.danger.border} rounded-xl px-4 py-3 text-sm ${semantic.danger.text} flex flex-wrap items-center justify-between gap-3`}>
              <span className="flex items-start gap-2">
                <AlertTriangle size={16} className={`${semantic.danger.icon} shrink-0 mt-0.5`}/>
                <span>
                  <strong>{vencidos.length}</strong> {vencidos.length === 1 ? 'lote vencido' : 'lotes vencidos'} no estoque — providenciar descarte
                </span>
              </span>
              {canWrite && (
                <Button
                  variant="secondary"
                  className="text-xs"
                  icon={<Trash2 size={14}/>}
                  onClick={() => setDescartarTodos(true)}
                >
                  Descartar todos
                </Button>
              )}
            </div>
          )}
          {proximos.length > 0 && (
            <div className={`${semantic.warning.bg} border ${semantic.warning.border} rounded-xl px-4 py-3 text-sm ${semantic.warning.text}`}>
              <span className="flex items-start gap-2">
                <Clock size={16} className={`${semantic.warning.icon} shrink-0 mt-0.5`}/>
                <span>
                  <strong>{proximos.length}</strong> {proximos.length === 1 ? 'lote próximo' : 'lotes próximos'} do vencimento — usar com prioridade
                </span>
              </span>
            </div>
          )}
        </div>
      )}

      {aguardandoChecagem.length > 0 && (
        <div className={`${semantic.warning.bg} border ${semantic.warning.border} rounded-xl px-4 py-3 text-sm ${semantic.warning.textStrong}`}>
          <span className="flex items-start gap-2">
            <Package size={16} className={`${semantic.warning.icon} shrink-0 mt-0.5`}/>
            <span>
              <strong>{aguardandoChecagem.length}</strong> {aguardandoChecagem.length === 1 ? 'item aguardando' : 'itens aguardando'} conferência — filtre por &quot;Aguardando checagem&quot;
            </span>
          </span>
        </div>
      )}

      <Card>
        <CardHeader
          title={`Estoque (${itensFiltrados.length} lotes)`}
          actions={(
            <div className="flex flex-wrap items-center gap-2">
              {itensFiltrados.length > 0 && (
                <Button
                  variant="secondary"
                  icon={<Printer size={16}/>}
                  onClick={() => exportarListaInsumosEstoque(
                    itensFiltrados,
                    geradorPdf,
                    { status: statusFiltro || undefined, origem: origemFiltro || undefined },
                  )}
                >
                  Imprimir
                </Button>
              )}
              {canWrite && (
                <Button icon={<Plus size={16}/>} onClick={() => { setFormEntrada({produto_id:'',fornecedor_id:'',quantidade_recebida:'',data_entrada:today,data_validade:'',lote:'',observacao:''}); setError(''); setModalEntrada(true) }}>Entrada de mercadoria</Button>
              )}
            </div>
          )}
        />
        <div className="px-6 py-3 border-b border-stone-100 flex flex-wrap gap-3">
          <Select value={statusFiltro} onChange={e => setStatusFiltro(e.target.value)} className="w-48">
            <option value="">Todos os status</option>
            <option value="chegada">Aguardando checagem</option>
            <option value="checado">Checado</option>
            <option value="normal">Normal</option>
            <option value="proximo_vencimento">Próx. vencimento</option>
            <option value="vencido">Vencido</option>
          </Select>
          <Select value={origemFiltro} onChange={e => setOrigemFiltro(e.target.value)} className="w-48">
            <option value="">Todas as origens</option>
            <option value="fornecedor">Fornecedor</option>
            <option value="aquisicao_direta">Aquisição direta</option>
          </Select>
        </div>
        {loading ? <LoadingSpinner/> : itensFiltrados.length === 0 ? <EmptyState/> : (
          <>
          <TableScrollHint />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                    <tr className="border-b border-stone-100 text-left bg-stone-50">
                  {['Produto','Origem','Quantidade atual','Entrada','Validade','Lote','Status', ...(canWrite ? [''] : [])].map((h,i) => (
                    <th key={i} className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {estoquePorCategoria.map(grupo => (
                  <Fragment key={grupo.id}>
                    <tr className="bg-stone-50">
                      <td colSpan={colCount} className="px-4 py-2 text-xs font-semibold text-stone-600 uppercase tracking-wide">
                        {grupo.nome}
                      </td>
                    </tr>
                    {grupo.itens.map(e => (
                  <tr key={e.id} className={`hover:bg-stone-50 ${e.status === 'vencido' ? semantic.danger.row : e.status === 'proximo_vencimento' ? semantic.warning.row : e.status === 'chegada' ? 'bg-amber-50/30' : ''}`}>
                    <td className="px-4 py-1 font-medium text-stone-900">
                      {e.produto?.nome}<br/>
                      <span className="text-xs text-stone-400">{e.produto?.apresentacao} · {e.produto?.categoria?.nome}</span>
                    </td>
                    <td className="px-4 py-1">
                      <OrigemEntradaBadge origem={e.origem_entrada}/>
                      {e.origem_label && (
                        <span className="block text-xs text-stone-400 mt-0.5">{e.origem_label}</span>
                      )}
                    </td>
                    <td className="px-4 py-1 font-semibold text-stone-800">{Number(e.quantidade_atual)} {e.produto?.unidade_medida}</td>
                    <td className="px-4 py-1 text-stone-500 whitespace-nowrap">{formatarDataIso(e.data_entrada)}</td>
                    <td className="px-4 py-1 text-stone-500 whitespace-nowrap">{formatarDataIso(e.data_validade)}</td>
                    <td className="px-4 py-1 text-stone-400">{e.lote || '—'}</td>
                    <td className="px-4 py-1"><StatusEstoqueBadge status={e.status}/></td>
                    {canWrite && (
                      <td className="px-4 py-1">
                        <div className="flex flex-wrap gap-1 justify-end">
                          {e.status === 'chegada' && (
                            <Button
                              variant="secondary"
                              className="text-xs py-1"
                              icon={<CheckCircle size={14}/>}
                              onClick={() => { setChecando(e); setQtdChecagem(String(Number(e.quantidade_recebida))); setError('') }}
                            >
                              Conferir
                            </Button>
                          )}
                          {e.status === 'vencido' && (
                            <Button
                              variant="secondary"
                              className="text-xs py-1"
                              icon={<Trash2 size={14}/>}
                              onClick={() => setDescartarItem(e)}
                            >
                              Descartar
                            </Button>
                          )}
                          {!['baixado','perdido','vencido','chegada'].includes(e.status) && (
                            <Button variant="ghost" className="text-xs py-1" onClick={() => { setEstoqueSelId(e.id); setFormMov({tipo:'saida',quantidade:'',motivo:''}); setError(''); setModalMov(true) }}>
                              Registrar baixa
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>

      {/* Modal entrada */}
      <Modal open={modalEntrada} onClose={() => setModalEntrada(false)} title="Entrada de mercadoria" size="md"
        footer={<><Button variant="secondary" onClick={() => setModalEntrada(false)}>Cancelar</Button><Button onClick={salvarEntrada} loading={saving}>Registrar entrada</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert type="error" message={error}/>}
          <Select label="Produto *" value={formEntrada.produto_id} onChange={e => setFormEntrada({...formEntrada,produto_id:e.target.value})}>
            <option value="">Selecione o produto</option>
            {produtos.map(p => <option key={p.id} value={p.id}>{p.nome}{p.apresentacao ? ` (${p.apresentacao})` : ''}</option>)}
          </Select>
          <Select label="Fornecedor" value={formEntrada.fornecedor_id} onChange={e => setFormEntrada({...formEntrada,fornecedor_id:e.target.value})}>
            <option value="">Sem fornecedor (aquisição direta)</option>
            {fornecedores.map(f => <option key={f.id} value={f.id}>{f.razao_social}</option>)}
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantidade recebida *" type="number" min="0.001" step="0.001" value={formEntrada.quantidade_recebida} onChange={e => setFormEntrada({...formEntrada,quantidade_recebida:e.target.value})}/>
            <Input label="Lote" value={formEntrada.lote} onChange={e => setFormEntrada({...formEntrada,lote:e.target.value})} placeholder="Opcional"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Data de entrada *" type="date" value={formEntrada.data_entrada} onChange={e => setFormEntrada({...formEntrada,data_entrada:e.target.value})}/>
            <Input label="Data de validade *" type="date" value={formEntrada.data_validade} onChange={e => setFormEntrada({...formEntrada,data_validade:e.target.value})}/>
          </div>
          <Textarea label="Observação" value={formEntrada.observacao} onChange={e => setFormEntrada({...formEntrada,observacao:e.target.value})}/>
        </div>
      </Modal>

      {/* Modal movimentação */}
      <Modal open={modalMov} onClose={() => setModalMov(false)} title="Registrar movimentação" size="sm"
        footer={<><Button variant="secondary" onClick={() => setModalMov(false)}>Cancelar</Button><Button onClick={salvarMovimentacao} loading={saving}>Registrar</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert type="error" message={error}/>}
          <Select label="Tipo" value={formMov.tipo} onChange={e => setFormMov({...formMov,tipo:e.target.value})}>
            <option value="saida">Saída (consumo)</option>
            <option value="perda">Perda / descarte</option>
            <option value="ajuste">Ajuste de inventário</option>
          </Select>
          <Input label="Quantidade *" type="number" min="0.001" step="0.001" value={formMov.quantidade} onChange={e => setFormMov({...formMov,quantidade:e.target.value})}/>
          <Textarea label="Motivo / observação" value={formMov.motivo} onChange={e => setFormMov({...formMov,motivo:e.target.value})} placeholder="Ex: aula de pizzas — prof. Ana"/>
        </div>
      </Modal>

      {/* Modal checagem */}
      <Modal
        open={!!checando}
        onClose={() => setChecando(null)}
        title="Conferir estoque"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setChecando(null)}>Cancelar</Button>
            <Button onClick={confirmarChecagem} loading={savingChecagem}>Confirmar checagem</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error && <Alert type="error" message={error}/>}
          {checando && (
            <>
              <p className="text-sm text-stone-600">
                <strong>{checando.produto?.nome}</strong> — recebido: {Number(checando.quantidade_recebida)} {checando.produto?.unidade_medida}
              </p>
              <Input
                label="Quantidade conferida *"
                type="text"
                inputMode="decimal"
                value={qtdChecagem}
                onChange={e => setQtdChecagem(e.target.value)}
              />
            </>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!descartarItem}
        title="Descartar item vencido"
        description={descartarItem
          ? `Descartar ${descartarItem.produto?.nome ?? 'este item'} (${Number(descartarItem.quantidade_atual)} ${descartarItem.produto?.unidade_medida ?? ''})? O lote será registrado como perda.`
          : ''}
        confirmLabel="Descartar"
        variant="danger"
        onConfirm={() => descartarItem && descartarVencido(descartarItem)}
        onClose={() => setDescartarItem(null)}
      />

      <ConfirmDialog
        open={descartarTodos}
        title="Descartar todos os vencidos"
        description={`Descartar ${vencidos.length} ${vencidos.length === 1 ? 'lote vencido' : 'lotes vencidos'}? Todos serão registrados como perda.`}
        confirmLabel="Descartar todos"
        variant="danger"
        onConfirm={descartarTodosVencidos}
        onClose={() => setDescartarTodos(false)}
      />
    </div>
  )
}
