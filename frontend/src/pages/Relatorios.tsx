/**
 * Página: Relatorios.
 */
import { useState } from 'react'
import { Download, FileText, Search, ChevronDown, ChevronRight } from 'lucide-react'
import api from '../services/api'
import { Button, Card, CardHeader, Select, Input, EmptyState, LoadingSpinner, StatusEstoqueBadge, OrigemEntradaBadge } from '../components/ui'
import {
  exportarRelatorioPDF,
  sortEstoquePorCategoria,
  type RelType,
  type EstoqueRow,
  type ConsumoRow,
  type CustoTotalRow,
  type CustoDocenteRow,
  type CustoFornecedorRow,
} from '../utils/pdfReport'

export default function Relatorios() {
  const [tipo, setTipo] = useState<RelType>('estoque')
  const [loading, setLoading] = useState(false)
  const [dadosEstoque, setDadosEstoque] = useState<EstoqueRow[] | null>(null)
  const [dadosConsumo, setDadosConsumo] = useState<ConsumoRow[] | null>(null)
  const [dadosCustoTotal, setDadosCustoTotal] = useState<CustoTotalRow | null>(null)
  const [dadosCustoDocente, setDadosCustoDocente] = useState<CustoDocenteRow[] | null>(null)
  const [dadosCustoFornecedor, setDadosCustoFornecedor] = useState<CustoFornecedorRow[] | null>(null)
  const [docenteExpandido, setDocenteExpandido] = useState<string | null>(null)
  const now = new Date()
  const [mes, setMes] = useState(String(now.getMonth() + 1))
  const [ano] = useState(String(now.getFullYear()))
  const [dataInicio, setDataInicio] = useState(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0])
  const [dataFim, setDataFim] = useState(now.toISOString().split('T')[0])
  const [buscaEstoque, setBuscaEstoque] = useState('')

  function limparDados() {
    setDadosEstoque(null)
    setDadosConsumo(null)
    setDadosCustoTotal(null)
    setDadosCustoDocente(null)
    setDadosCustoFornecedor(null)
    setDocenteExpandido(null)
  }

  async function gerar() {
    setLoading(true)
    limparDados()
    try {
      if (tipo === 'estoque') {
        const r = await api.get('/relatorios/estoque-atual')
        setDadosEstoque(r.data)
      }       else if (tipo === 'consumo') {
        const r = await api.get('/relatorios/consumo-docente', { params: { mes, ano } })
        setDadosConsumo(r.data)
      } else if (tipo === 'custo-total') {
        const r = await api.get('/relatorios/custo-total', { params: { data_inicio: dataInicio, data_fim: dataFim } })
        setDadosCustoTotal(r.data)
      } else if (tipo === 'custo-docente') {
        const r = await api.get('/relatorios/custo-docente', { params: { data_inicio: dataInicio, data_fim: dataFim } })
        setDadosCustoDocente(r.data)
      } else if (tipo === 'custo-fornecedor') {
        const r = await api.get('/relatorios/custo-fornecedor', { params: { data_inicio: dataInicio, data_fim: dataFim } })
        setDadosCustoFornecedor(r.data)
      }
    } finally { setLoading(false) }
  }

  function fmtMoeda(v: number) {
    return `R$ ${v.toFixed(2).replace('.', ',')}`
  }

  const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  const usaPeriodo = ['custo-total', 'custo-docente', 'custo-fornecedor'].includes(tipo)

  const estoqueFiltrado = dadosEstoque
    ? sortEstoquePorCategoria(
        dadosEstoque.filter(r =>
          r.produto.toLowerCase().includes(buscaEstoque.toLowerCase()) ||
          r.categoria.toLowerCase().includes(buscaEstoque.toLowerCase()) ||
          r.origem_label.toLowerCase().includes(buscaEstoque.toLowerCase()),
        ),
      )
    : undefined

  function exportarCSV() {
    let csv = ''
    const date = new Date().toISOString().split('T')[0]
    if (tipo === 'estoque' && estoqueFiltrado) {
      csv = 'Produto,Apresentação,Categoria,Qtd Atual,Unidade,Validade,Status,Origem,Detalhe origem\n'
      csv += estoqueFiltrado.map(r => `"${r.produto}","${r.apresentacao}","${r.categoria}",${r.quantidade_atual},"${r.unidade}","${r.data_validade}","${r.status}","${r.origem_entrada}","${r.origem_label}"`).join('\n')
    } else if (tipo === 'consumo' && dadosConsumo) {
      csv = 'Docente,Produto,Quantidade,Unidade\n'
      csv += dadosConsumo.map(r => `"${r.docente}","${r.produto}",${r.quantidade},"${r.unidade}"`).join('\n')
    } else if (tipo === 'custo-total' && dadosCustoTotal) {
      csv = 'Período,Cotações,Aquisições,Total\n'
      csv += `"${dadosCustoTotal.data_inicio} a ${dadosCustoTotal.data_fim}",${dadosCustoTotal.total_cotacoes},${dadosCustoTotal.total_aquisicoes},${dadosCustoTotal.total}`
    } else if (tipo === 'custo-docente' && dadosCustoDocente) {
      csv = 'Docente,Periodo,Produto,Quantidade,Unidade,Preco unitario,Custo,Fornecedor\n'
      csv += dadosCustoDocente.flatMap(r =>
        r.itens.map(it =>
          `"${r.docente}","${it.periodo}","${it.produto}",${it.quantidade},"${it.unidade ?? ''}",${it.preco_unitario ?? ''},${it.custo},"${it.fornecedor ?? ''}"`
        )
      ).join('\n')
    } else if (tipo === 'custo-fornecedor' && dadosCustoFornecedor) {
      csv = 'Fornecedor,Custo\n'
      csv += dadosCustoFornecedor.map(r => `"${r.fornecedor}",${r.custo}`).join('\n')
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `relatorio_${tipo}_${date}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function exportarPDF() {
    exportarRelatorioPDF(
      tipo,
      {
        estoque: estoqueFiltrado ?? undefined,
        consumo: dadosConsumo ?? undefined,
        custoTotal: dadosCustoTotal ?? undefined,
        custoDocente: dadosCustoDocente ?? undefined,
        custoFornecedor: dadosCustoFornecedor ?? undefined,
      },
      { mes, ano, dataInicio, dataFim, meses },
    )
  }

  const hasData =
    (dadosEstoque !== null && dadosEstoque.length > 0) ||
    (dadosConsumo !== null && dadosConsumo.length > 0) ||
    dadosCustoTotal !== null ||
    (dadosCustoDocente !== null && dadosCustoDocente.length > 0) ||
    (dadosCustoFornecedor !== null && dadosCustoFornecedor.length > 0)

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-stone-700 mb-4">Configurar relatório</h2>
          <div className="flex flex-wrap items-end gap-3">
            <Select
              label="Tipo de relatório"
              value={tipo}
              onChange={e => { setTipo(e.target.value as RelType); limparDados() }}
              className="w-56"
            >
              <option value="estoque">Estoque atual</option>
              <option value="consumo">Consumo por docente</option>
              <option value="custo-total">Custo total</option>
              <option value="custo-docente">Custo por docente</option>
              <option value="custo-fornecedor">Custo por fornecedor</option>
            </Select>

            {tipo === 'consumo' && (
              <Select label="Mês" value={mes} onChange={e => setMes(e.target.value)} className="w-32">
                {meses.map((m, i) => <option key={i+1} value={String(i+1)}>{m} {ano}</option>)}
              </Select>
            )}

            {usaPeriodo && (
              <>
                <Input label="Data início" type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} className="w-40"/>
                <Input label="Data fim" type="date" value={dataFim} onChange={e => setDataFim(e.target.value)} className="w-40"/>
              </>
            )}

            <Button onClick={gerar} loading={loading} className="self-end">
              Gerar relatório
            </Button>

            {hasData && (
              <>
                <Button variant="secondary" icon={<Download size={15}/>} onClick={exportarCSV} className="self-end">
                  Exportar CSV
                </Button>
                <Button variant="secondary" icon={<FileText size={15}/>} onClick={exportarPDF} className="self-end">
                  Exportar PDF
                </Button>
              </>
            )}
          </div>
        </div>
      </Card>

      {loading && <LoadingSpinner />}

      {!loading && dadosEstoque !== null && (
        <Card>
          <CardHeader
            title={`Estoque atual (${estoqueFiltrado?.length ?? 0} itens)`}
            actions={
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400"/>
                <input
                  value={buscaEstoque}
                  onChange={e => setBuscaEstoque(e.target.value)}
                  placeholder="Filtrar..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-brand-500 w-60"
                />
              </div>
            }
          />
          {!estoqueFiltrado || estoqueFiltrado.length === 0 ? (
            <EmptyState message="Nenhum item encontrado" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-100 text-left bg-stone-50">
                    {['Produto','Apresentação','Categoria','Qtd atual','Unidade','Validade','Status','Origem'].map((h,i) => (
                      <th key={i} className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {estoqueFiltrado.map((r, i) => (
                    <tr key={i} className={`hover:bg-stone-50 ${r.status === 'vencido' ? 'bg-red-50/50' : r.status === 'proximo_vencimento' ? 'bg-blue-50/50' : ''}`}>
                      <td className="px-4 py-1 font-medium text-stone-900">{r.produto}</td>
                      <td className="px-4 py-1 text-stone-500">{r.apresentacao || '—'}</td>
                      <td className="px-4 py-1 text-stone-500">{r.categoria}</td>
                      <td className="px-4 py-1 font-semibold text-stone-800">{r.quantidade_atual}</td>
                      <td className="px-4 py-1 text-stone-500">{r.unidade}</td>
                      <td className="px-4 py-1 text-stone-500 whitespace-nowrap">{r.data_validade}</td>
                      <td className="px-4 py-1"><StatusEstoqueBadge status={r.status} /></td>
                      <td className="px-4 py-1">
                        <OrigemEntradaBadge origem={r.origem_entrada}/>
                        <span className="block text-xs text-stone-400 mt-0.5">{r.origem_label}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {!loading && dadosConsumo !== null && (
        <Card>
          <CardHeader title={`Consumo por docente — ${meses[Number(mes)-1]}/${ano} (${dadosConsumo.length} itens)`} />
          {dadosConsumo.length === 0 ? (
            <EmptyState message="Nenhuma solicitação aprovada no período" />
          ) : (
            (() => {
              const grouped = dadosConsumo.reduce<Record<string, ConsumoRow[]>>((acc, r) => {
                if (!acc[r.docente]) acc[r.docente] = []
                acc[r.docente].push(r)
                return acc
              }, {})
              return (
                <div className="divide-y divide-stone-100">
                  {Object.entries(grouped).map(([docente, itens]) => (
                    <div key={docente}>
                      <div className="px-6 py-3 bg-stone-50">
                        <p className="text-sm font-semibold text-stone-700">{docente}</p>
                      </div>
                      <table className="w-full text-sm">
                        <tbody className="divide-y divide-stone-50">
                          {itens.map((item, i) => (
                            <tr key={i} className="hover:bg-stone-50">
                              <td className="px-4 py-1 text-stone-800 pl-8">{item.produto}</td>
                              <td className="px-4 py-1 text-stone-600 font-medium">{item.quantidade} {item.unidade}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )
            })()
          )}
        </Card>
      )}

      {!loading && dadosCustoTotal !== null && (
        <Card>
          <CardHeader title={`Custo total — ${dadosCustoTotal.data_inicio} a ${dadosCustoTotal.data_fim}`} />
          <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-100">
              <p className="text-xs text-stone-500 uppercase tracking-wide">Cotações</p>
              <p className="text-xl font-bold text-stone-900 mt-1">{fmtMoeda(dadosCustoTotal.total_cotacoes)}</p>
            </div>
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-100">
              <p className="text-xs text-stone-500 uppercase tracking-wide">Aquisições diretas</p>
              <p className="text-xl font-bold text-stone-900 mt-1">{fmtMoeda(dadosCustoTotal.total_aquisicoes)}</p>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
              <p className="text-xs text-emerald-600 uppercase tracking-wide">Total geral</p>
              <p className="text-xl font-bold text-emerald-800 mt-1">{fmtMoeda(dadosCustoTotal.total)}</p>
            </div>
          </div>
        </Card>
      )}

      {!loading && dadosCustoDocente !== null && (
        <Card>
          <CardHeader title={`Custo por docente — ${dataInicio} a ${dataFim} (${dadosCustoDocente.length})`} />
          {dadosCustoDocente.length === 0 ? (
            <EmptyState message="Nenhum custo no período" />
          ) : (
            <div className="divide-y divide-stone-100">
              {dadosCustoDocente.map(r => {
                const aberto = docenteExpandido === r.docente
                return (
                  <div key={r.docente}>
                    <button
                      type="button"
                      onClick={() => setDocenteExpandido(aberto ? null : r.docente)}
                      className="w-full flex items-center justify-between px-6 py-3 bg-stone-50 hover:bg-stone-100 text-left"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-stone-700">
                        {aberto ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
                        {r.docente}
                        <span className="text-xs font-normal text-stone-400">({r.itens.length} itens)</span>
                      </span>
                      <span className="text-sm font-bold text-emerald-700">{fmtMoeda(r.custo)}</span>
                    </button>
                    {aberto && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-stone-100 text-left bg-white">
                              {['Período','Produto','Quantidade','Preço unitário','Custo','Fornecedor'].map((h, i) => (
                                <th key={i} className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-50">
                            {r.itens.map((it, i) => (
                              <tr key={i} className="hover:bg-stone-50">
                                <td className="px-4 py-1 text-stone-500">{it.periodo}</td>
                                <td className="px-4 py-1 text-stone-800">{it.produto}</td>
                                <td className="px-4 py-1 text-stone-600">{it.quantidade} {it.unidade ?? ''}</td>
                                <td className="px-4 py-1 text-stone-500">{it.preco_unitario != null ? fmtMoeda(it.preco_unitario) : '—'}</td>
                                <td className="px-4 py-1 font-medium text-emerald-700">{fmtMoeda(it.custo)}</td>
                                <td className="px-4 py-1 text-stone-500">{it.fornecedor ?? '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                  )
              })}
            </div>
          )}
        </Card>
      )}

      {!loading && dadosCustoFornecedor !== null && (
        <Card>
          <CardHeader title={`Custo por fornecedor — ${dataInicio} a ${dataFim} (${dadosCustoFornecedor.length})`} />
          {dadosCustoFornecedor.length === 0 ? (
            <EmptyState message="Nenhum custo no período" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-100 text-left bg-stone-50">
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Fornecedor</th>
                    <th className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide text-right">Custo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {dadosCustoFornecedor.map((r, i) => (
                    <tr key={i} className="hover:bg-stone-50">
                      <td className="px-4 py-1 font-medium text-stone-900">{r.fornecedor}</td>
                      <td className="px-4 py-1 text-right font-semibold text-emerald-700">{fmtMoeda(r.custo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
