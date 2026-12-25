/**
 * Utilitário base para geração de relatórios em PDF.
 */
import jsPDF from 'jspdf'
import autoTable, { type UserOptions } from 'jspdf-autotable'

export type RelType = 'estoque' | 'consumo' | 'custo-total' | 'custo-docente' | 'custo-fornecedor'

export interface EstoqueRow {
  produto: string
  apresentacao: string
  categoria: string
  quantidade_atual: number
  unidade: string
  data_validade: string
  status: string
  origem_entrada: string
  origem_label: string
}

export interface ConsumoRow {
  docente: string
  produto: string
  quantidade: number
  unidade: string
}

export interface CustoTotalRow {
  data_inicio: string
  data_fim: string
  total_cotacoes: number
  total_aquisicoes: number
  total: number
}

export interface CustoDocenteItemRow {
  periodo: string
  produto: string
  quantidade: number
  unidade?: string
  preco_unitario?: number
  custo: number
  fornecedor?: string
}

export interface CustoDocenteRow {
  docente: string
  custo: number
  itens: CustoDocenteItemRow[]
}

export interface CustoFornecedorRow {
  fornecedor: string
  custo: number
}

export interface RelatorioMeta {
  mes?: string
  ano?: string
  dataInicio?: string
  dataFim?: string
  meses?: string[]
}

export interface RelatorioDados {
  estoque?: EstoqueRow[]
  consumo?: ConsumoRow[]
  custoTotal?: CustoTotalRow
  custoDocente?: CustoDocenteRow[]
  custoFornecedor?: CustoFornecedorRow[]
}

const MARGIN = 14
const COLOR_TEXT = [28, 25, 23] as const
const COLOR_MUTED = [107, 114, 128] as const
const COLOR_LIGHT = [168, 162, 158] as const
const COLOR_HEAD_BG = [245, 245, 244] as const
const COLOR_HEAD_TEXT = [87, 83, 78] as const
const COLOR_LINE = [231, 229, 228] as const
const COLOR_ZEBRA = [250, 250, 249] as const

function setText(doc: jsPDF, color: readonly [number, number, number]): void {
  doc.setTextColor(color[0], color[1], color[2])
}

function setDraw(doc: jsPDF, color: readonly [number, number, number]): void {
  doc.setDrawColor(color[0], color[1], color[2])
}

const STATUS_ESTOQUE: Record<string, string> = {
  normal: 'Normal',
  proximo_vencimento: 'Próx. venc.',
  vencido: 'Vencido',
  baixado: 'Baixado',
  perdido: 'Perdido',
  chegada: 'Aguardando checagem',
  checado: 'Conferido',
}

const ORIGEM_ENTRADA: Record<string, string> = {
  fornecedor: 'Fornecedor',
  aquisicao_direta: 'Aquisição direta',
}

export function fmtMoeda(v: number): string {
  return `R$ ${v.toFixed(2).replace('.', ',')}`
}

export function labelStatusEstoque(status: string): string {
  return STATUS_ESTOQUE[status] ?? status.replace(/_/g, ' ')
}

function labelOrigemEntrada(origem: string): string {
  return ORIGEM_ENTRADA[origem] ?? origem
}

export function sortEstoquePorCategoria<T extends { categoria: string; produto: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    a.categoria.localeCompare(b.categoria, 'pt-BR') ||
    a.produto.localeCompare(b.produto, 'pt-BR'),
  )
}

function criarDocumento(orientacao: 'portrait' | 'landscape' = 'portrait'): jsPDF {
  return new jsPDF({ orientation: orientacao, unit: 'mm', format: 'a4' })
}

function baseTableOptions(startY: number): Partial<UserOptions> {
  return {
    startY,
    margin: { left: MARGIN, right: MARGIN },
    showHead: 'everyPage',
    headStyles: {
      fillColor: [...COLOR_HEAD_BG],
      textColor: [...COLOR_HEAD_TEXT],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
    },
    bodyStyles: {
      fontSize: 9,
      textColor: [...COLOR_TEXT],
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
    },
    alternateRowStyles: {
      fillColor: [...COLOR_ZEBRA],
    },
    styles: {
      lineColor: [...COLOR_LINE],
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
  }
}

function desenharRodape(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages()
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    setText(doc, COLOR_LIGHT)
    doc.text('Gestão de Insumos — Requisições', MARGIN, pageHeight - 8)
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - MARGIN, pageHeight - 8, { align: 'right' })
  }
}

function desenharCabecalho(doc: jsPDF, titulo: string, subtitulo: string): number {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  setText(doc, COLOR_TEXT)
  doc.text(titulo, MARGIN, 22)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  setText(doc, COLOR_MUTED)
  doc.text(subtitulo, MARGIN, 29)

  setDraw(doc, COLOR_LINE)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, 33, doc.internal.pageSize.getWidth() - MARGIN, 33)

  return 38
}

function tituloRelatorio(tipo: RelType, meta: RelatorioMeta): string {
  const meses = meta.meses ?? []
  const mes = meta.mes ?? '1'
  const ano = meta.ano ?? String(new Date().getFullYear())

  const titulos: Record<RelType, string> = {
    estoque: 'Estoque atual',
    consumo: `Consumo por docente — ${meses[Number(mes) - 1] ?? mes}/${ano}`,
    'custo-total': 'Custo total',
    'custo-docente': 'Custo por docente',
    'custo-fornecedor': 'Custo por fornecedor',
  }
  return titulos[tipo]
}

function subtituloRelatorio(tipo: RelType, meta: RelatorioMeta): string {
  const date = new Date().toLocaleDateString('pt-BR')
  const { dataInicio, dataFim } = meta

  if (tipo === 'custo-total' || tipo === 'custo-docente' || tipo === 'custo-fornecedor') {
    return `Período: ${dataInicio} a ${dataFim}  ·  Gerado em ${date}`
  }
  return `Gerado em ${date}`
}

function buildEstoque(doc: jsPDF, dados: EstoqueRow[], startY: number): void {
  const ordenado = sortEstoquePorCategoria(dados)
  autoTable(doc, {
    ...baseTableOptions(startY),
    head: [['Produto', 'Apresentação', 'Categoria', 'Qtd', 'Un.', 'Validade', 'Status', 'Origem']],
    body: ordenado.map(r => [
      r.produto,
      r.apresentacao || '—',
      r.categoria,
      String(r.quantidade_atual),
      r.unidade,
      r.data_validade,
      labelStatusEstoque(r.status),
      `${labelOrigemEntrada(r.origem_entrada)} — ${r.origem_label}`,
    ]),
    columnStyles: {
      0: { cellWidth: 38 },
      1: { cellWidth: 28 },
      2: { cellWidth: 24 },
      3: { halign: 'right', cellWidth: 14 },
      4: { cellWidth: 12 },
      5: { cellWidth: 22 },
      6: { cellWidth: 26 },
      7: { cellWidth: 'auto' },
    },
  })
}

function buildConsumo(doc: jsPDF, dados: ConsumoRow[], startY: number): void {
  const grouped = dados.reduce<Record<string, ConsumoRow[]>>((acc, r) => {
    if (!acc[r.docente]) acc[r.docente] = []
    acc[r.docente].push(r)
    return acc
  }, {})

  let y = startY

  Object.entries(grouped).forEach(([docente, itens], index) => {
    if (index > 0) y += 6

    if (y > doc.internal.pageSize.getHeight() - 40) {
      doc.addPage()
      y = MARGIN + 10
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    setText(doc, COLOR_TEXT)
    doc.text(docente, MARGIN, y)
    y += 5

    autoTable(doc, {
      ...baseTableOptions(y),
      head: [['Produto', 'Quantidade', 'Un.']],
      body: itens.map(item => [item.produto, String(item.quantidade), item.unidade]),
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'right', cellWidth: 28 },
        2: { cellWidth: 18 },
      },
    })

    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20
  })
}

function buildCustoTotal(doc: jsPDF, dados: CustoTotalRow, startY: number): void {
  let y = startY + 4
  const pageWidth = doc.internal.pageSize.getWidth()
  const valueX = pageWidth - MARGIN

  const linhas: { label: string; valor: string; destaque?: boolean }[] = [
    { label: 'Cotações aprovadas', valor: fmtMoeda(dados.total_cotacoes) },
    { label: 'Aquisições diretas', valor: fmtMoeda(dados.total_aquisicoes) },
    { label: 'Total geral', valor: fmtMoeda(dados.total), destaque: true },
  ]

  linhas.forEach((linha, index) => {
    if (linha.destaque && index > 0) {
      y += 4
      setDraw(doc, COLOR_LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, y - 2, pageWidth - MARGIN, y - 2)
      y += 4
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(linha.destaque ? 11 : 10)
    setText(doc, linha.destaque ? COLOR_TEXT : COLOR_MUTED)
    doc.text(linha.label, MARGIN, y)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(linha.destaque ? 12 : 10)
    setText(doc, COLOR_TEXT)
    doc.text(linha.valor, valueX, y, { align: 'right' })

    y += linha.destaque ? 10 : 8
  })
}

function buildCustoDocente(doc: jsPDF, dados: CustoDocenteRow[], startY: number): void {
  let y = startY
  const pageWidth = doc.internal.pageSize.getWidth()
  const totalGeral = dados.reduce((sum, r) => sum + r.custo, 0)

  dados.forEach((row, index) => {
    if (index > 0) y += 8

    if (y > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage()
      y = MARGIN + 10
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    setText(doc, COLOR_TEXT)
    doc.text(row.docente, MARGIN, y)
    doc.text(fmtMoeda(row.custo), pageWidth - MARGIN, y, { align: 'right' })
    y += 5

    autoTable(doc, {
      ...baseTableOptions(y),
      head: [['Período', 'Produto', 'Qtd', 'Preço un.', 'Custo', 'Fornecedor']],
      body: row.itens.map(it => [
        it.periodo,
        it.produto,
        `${it.quantidade}${it.unidade ? ` ${it.unidade}` : ''}`,
        it.preco_unitario != null ? fmtMoeda(it.preco_unitario) : '—',
        fmtMoeda(it.custo),
        it.fornecedor ?? '—',
      ]),
      columnStyles: {
        0: { cellWidth: 28 },
        1: { cellWidth: 'auto' },
        2: { halign: 'right', cellWidth: 22 },
        3: { halign: 'right', cellWidth: 26 },
        4: { halign: 'right', cellWidth: 26 },
        5: { cellWidth: 32 },
      },
    })

    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20
  })

  y += 10
  if (y > doc.internal.pageSize.getHeight() - 30) {
    doc.addPage()
    y = MARGIN + 10
  }

  setDraw(doc, COLOR_LINE)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, y - 4, pageWidth - MARGIN, y - 4)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  setText(doc, COLOR_TEXT)
  doc.text('Total geral', MARGIN, y + 4)
  doc.text(fmtMoeda(totalGeral), pageWidth - MARGIN, y + 4, { align: 'right' })
}

function buildCustoFornecedor(doc: jsPDF, dados: CustoFornecedorRow[], startY: number): void {
  const total = dados.reduce((sum, r) => sum + r.custo, 0)
  const body = [
    ...dados.map(r => [r.fornecedor, fmtMoeda(r.custo)]),
    [{ content: 'Total geral', styles: { fontStyle: 'bold' as const } }, { content: fmtMoeda(total), styles: { fontStyle: 'bold' as const, halign: 'right' as const } }],
  ]

  autoTable(doc, {
    ...baseTableOptions(startY),
    head: [['Fornecedor', 'Custo']],
    body,
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 40 },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.row.index === body.length - 1) {
        data.cell.styles.fillColor = [...COLOR_HEAD_BG]
      }
    },
  })
}

export function exportarRelatorioPDF(tipo: RelType, dados: RelatorioDados, meta: RelatorioMeta = {}): void {
  const orientacao = tipo === 'estoque' || tipo === 'custo-docente' ? 'landscape' : 'portrait'
  const doc = criarDocumento(orientacao)
  const titulo = tituloRelatorio(tipo, meta)
  const subtitulo = subtituloRelatorio(tipo, meta)
  const startY = desenharCabecalho(doc, titulo, subtitulo)

  if (tipo === 'estoque' && dados.estoque) {
    buildEstoque(doc, dados.estoque, startY)
  } else if (tipo === 'consumo' && dados.consumo) {
    buildConsumo(doc, dados.consumo, startY)
  } else if (tipo === 'custo-total' && dados.custoTotal) {
    buildCustoTotal(doc, dados.custoTotal, startY)
  } else if (tipo === 'custo-docente' && dados.custoDocente) {
    buildCustoDocente(doc, dados.custoDocente, startY)
  } else if (tipo === 'custo-fornecedor' && dados.custoFornecedor) {
    buildCustoFornecedor(doc, dados.custoFornecedor, startY)
  }

  desenharRodape(doc)

  const date = new Date().toISOString().split('T')[0]
  doc.save(`relatorio_${tipo}_${date}.pdf`)
}
