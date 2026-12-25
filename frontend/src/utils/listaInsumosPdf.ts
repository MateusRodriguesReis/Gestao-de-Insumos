/**
 * Geração de PDF de lista de insumos.
 */
import jsPDF from 'jspdf'
import autoTable, { type CellHookData } from 'jspdf-autotable'
import type { Consolidado, Estoque, ItemConsolidado, ItemFornecedor, ItemSolicitacao, Perfil, Solicitacao, SolicitacaoFornecedor, StatusEnvio, Usuario } from '../types'
import { formatDataPrevistaEntrega, itemPrecoTotal, totalPrecoEnvio } from './envioFlow'
import { formatMoedaDisplay } from './masks'
import { groupConsolidadoPorCategoria, groupEstoquePorCategoria, groupItensSolicitacaoPorCategoria } from './groupByCategoria'
import { contextoSolicitacao, referenciaDataSolicitacao, tituloSolicitacao } from './periodoLabel'
import { totaisConsolidadoPorUnidade, totaisPorUnidade } from './totaisPorUnidade'

const MARGIN = 14
const COLOR_TEXT = [28, 25, 23] as const
const COLOR_MUTED = [107, 114, 128] as const
const COLOR_LIGHT = [168, 162, 158] as const
const COLOR_LINE = [231, 229, 228] as const
const COLOR_HEAD_BG = [245, 245, 244] as const
const COLOR_HEAD_TEXT = [87, 83, 78] as const
const COLOR_OBS_BG = [255, 251, 235] as const
const COLOR_OBS_TEXT = [146, 64, 14] as const
const OBS_COL_WIDTH_MM = 38
const OBS_FONT_SIZE = 9

const STATUS_IMPRESSAO: StatusEnvio[] = ['aprovada', 'em_entrega', 'entregue']

const LABEL_PERFIL: Record<Perfil, string> = {
  admin: 'Administrador',
  direcao: 'Direção',
  coordenacao: 'Coordenação',
  docente: 'Docente',
  cozinha: 'Cozinha',
  fornecedor: 'Fornecedor',
}

export interface GeradorListaInsumos {
  nome: string
  perfil: Perfil | string
}

export function geradorFromUsuario(usuario: Usuario | null | undefined): GeradorListaInsumos | null {
  if (!usuario?.nome) return null
  return { nome: usuario.nome, perfil: usuario.perfil }
}

export function podeImprimirListaInsumos(status: StatusEnvio): boolean {
  return STATUS_IMPRESSAO.includes(status)
}

type CelulaPdf = string | {
  content: string
  colSpan?: number
  styles?: Record<string, unknown>
}

function formatMomentoImpressao(data: Date): string {
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function labelPerfil(perfil: string): string {
  return LABEL_PERFIL[perfil as Perfil] ?? perfil
}

function linhaGeradoPor(gerador: GeradorListaInsumos): string {
  return `Gerado por ${gerador.nome} — ${labelPerfil(gerador.perfil)}`
}

function partesMetadadosImpressao(impressoEm: Date, gerador?: GeradorListaInsumos | null): string[] {
  const partes = [`Impresso em ${formatMomentoImpressao(impressoEm)}`]
  if (gerador?.nome) partes.push(linhaGeradoPor(gerador))
  return partes
}

function labelStatusSolicitacao(status: string): string {
  const mapa: Record<string, string> = {
    rascunho: 'Rascunho',
    enviada: 'Enviada',
    em_analise: 'Em análise',
    aprovada: 'Aprovada',
    rejeitada: 'Rejeitada',
  }
  return mapa[status] ?? status
}

function labelStatusEnvio(status: StatusEnvio | string): string {
  const mapa: Record<string, string> = {
    enviada: 'Aguardando resposta',
    respondida: 'Respondida',
    aguardando_direcao: 'Em análise',
    aprovada: 'Em preparação',
    rejeitada: 'Rejeitada',
    em_entrega: 'Em entrega',
    entregue: 'Entregue',
  }
  return mapa[status] ?? status.replace(/_/g, ' ')
}

function setText(doc: jsPDF, color: readonly [number, number, number]): void {
  doc.setTextColor(color[0], color[1], color[2])
}

function setDraw(doc: jsPDF, color: readonly [number, number, number]): void {
  doc.setDrawColor(color[0], color[1], color[2])
}

function nomeProdutoItemSolicitacao(item: Solicitacao['itens'][number]): string {
  return item.produto?.nome ?? item.produto_nome ?? '—'
}

function apresentacaoItemSolicitacao(item: Solicitacao['itens'][number]): string {
  return item.produto?.apresentacao?.trim() || item.apresentacao?.trim() || '—'
}

function unidadeItemSolicitacao(item: Solicitacao['itens'][number]): string {
  return item.produto?.unidade_medida?.trim() || item.unidade_medida?.trim() || '—'
}

function formatQtdListaPdf(value: number): string {
  return Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

function lastAutoTableFinalY(doc: jsPDF, fallback: number): number {
  const t = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
  return t?.finalY ?? fallback
}

function desenharResumoTotaisSolicitacao(doc: jsPDF, startY: number, itens: ItemSolicitacao[]): number {
  const linhas = [
    `Solicitado: ${totaisPorUnidade(itens, 'quantidade_solicitada')}`,
    `Do estoque: ${totaisPorUnidade(itens, 'quantidade_estoque')}`,
    `A comprar: ${totaisPorUnidade(itens, 'quantidade_comprar')}`,
  ]
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  setText(doc, COLOR_MUTED)
  let y = startY
  for (const linha of linhas) {
    doc.text(linha, MARGIN, y)
    y += 4.5
  }
  return y
}

function desenharResumoTotaisConsolidado(doc: jsPDF, startY: number, itens: ItemConsolidado[]): number {
  const linhas = [
    `Total solicitado: ${totaisConsolidadoPorUnidade(itens, 'quantidade_total')}`,
    `Do estoque: ${totaisConsolidadoPorUnidade(itens, 'quantidade_estoque')}`,
    `A comprar: ${totaisConsolidadoPorUnidade(itens, 'quantidade_comprar')}`,
  ]
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  setText(doc, COLOR_MUTED)
  let y = startY
  for (const linha of linhas) {
    doc.text(linha, MARGIN, y)
    y += 4.5
  }
  return y
}

function textoCabeEmLargura(doc: jsPDF, texto: string, larguraMm: number, fontSize = OBS_FONT_SIZE): boolean {
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fontSize)
  return doc.getTextWidth(texto) <= larguraMm - 2
}

function estiloLinhaObsAbaixo(colSpan: number, conteudo: string): CelulaPdf[] {
  return [{
    content: conteudo,
    colSpan,
    styles: {
      fillColor: [...COLOR_OBS_BG],
      textColor: [...COLOR_OBS_TEXT],
      fontSize: 8,
      fontStyle: 'italic',
      cellPadding: { top: 1.5, bottom: 2.5, left: 6, right: 3 },
    },
  }]
}

function resolverObservacao(
  doc: jsPDF,
  texto?: string | null,
  larguraMm = OBS_COL_WIDTH_MM,
): { obsCol: string; obsAbaixo?: string } {
  const obs = texto?.trim()
  if (!obs) return { obsCol: '—' }
  if (textoCabeEmLargura(doc, obs, larguraMm)) return { obsCol: obs }
  return { obsCol: '—', obsAbaixo: `↳ Obs.: ${obs}` }
}

function adicionarLinhasComObservacao(
  body: CelulaPdf[][],
  doc: jsPDF,
  linha: string[],
  observacao?: string | null,
  colSpanObs = linha.length,
  larguraObs = OBS_COL_WIDTH_MM,
): void {
  const { obsCol, obsAbaixo } = resolverObservacao(doc, observacao, larguraObs)
  body.push([...linha.slice(0, -1), obsCol])
  if (obsAbaixo) body.push(estiloLinhaObsAbaixo(colSpanObs, obsAbaixo))
}

function adicionarLinhasItemSolicitacao(
  body: CelulaPdf[][],
  doc: jsPDF,
  item: ItemSolicitacao,
  incluirEstoque: boolean,
): void {
  const linha: string[] = [
    nomeProdutoItemSolicitacao(item),
    apresentacaoItemSolicitacao(item),
    formatQtdListaPdf(Number(item.quantidade_solicitada)),
    unidadeItemSolicitacao(item),
  ]
  if (incluirEstoque) {
    linha.push(
      formatQtdListaPdf(Number(item.quantidade_estoque ?? 0)),
      formatQtdListaPdf(Number(item.quantidade_comprar ?? 0)),
    )
  }
  linha.push('')
  const colSpan = incluirEstoque ? 7 : 5
  const obsCol = incluirEstoque ? 6 : 4
  adicionarLinhasComObservacao(body, doc, linha, item.observacao, colSpan, obsCol === 6 ? 26 : OBS_COL_WIDTH_MM)
}

function adicionarLinhasItemConsolidado(
  body: CelulaPdf[][],
  doc: jsPDF,
  item: ItemConsolidado,
): void {
  const obsDocentes = item.detalhe_docentes.filter(d => d.observacao?.trim())
  let obsCol = '—'
  const obsAbaixo: string[] = []

  if (obsDocentes.length === 1) {
    const texto = obsDocentes[0].observacao!.trim()
    if (textoCabeEmLargura(doc, texto, OBS_COL_WIDTH_MM)) {
      obsCol = texto
    } else {
      obsAbaixo.push(`↳ ${obsDocentes[0].docente_nome}: ${texto}`)
    }
  } else if (obsDocentes.length > 1) {
    for (const detalhe of obsDocentes) {
      obsAbaixo.push(`↳ ${detalhe.docente_nome}: ${detalhe.observacao!.trim()}`)
    }
  }

  body.push([
    item.produto_nome,
    item.apresentacao?.trim() || '—',
    formatQtdListaPdf(Number(item.quantidade_total)),
    formatQtdListaPdf(Number(item.quantidade_estoque ?? 0)),
    formatQtdListaPdf(Number(item.quantidade_comprar ?? 0)),
    item.unidade_medida?.trim() || '—',
    obsCol,
  ])

  for (const linha of obsAbaixo) {
    body.push(estiloLinhaObsAbaixo(7, linha))
  }
}

function adicionarLinhasItemCotacao(
  body: CelulaPdf[][],
  doc: jsPDF,
  item: ItemFornecedor,
): void {
  const qtd = Number(item.quantidade_entregavel ?? item.quantidade_solicitada ?? 0)
  const total = itemPrecoTotal(item)
  adicionarLinhasComObservacao(body, doc, [
    item.produto_nome ?? '—',
    item.apresentacao?.trim() || '—',
    qtd > 0 ? String(qtd) : '—',
    item.unidade_medida?.trim() || '—',
    item.preco_unitario != null ? formatMoedaDisplay(Number(item.preco_unitario)) : '—',
    total != null ? formatMoedaDisplay(total) : '—',
    '',
  ], item.observacao, 7, 30)
}

function adicionarLinhasItemFornecedor(
  body: CelulaPdf[][],
  doc: jsPDF,
  item: ItemFornecedor,
): void {
  const qtdSol = Number(item.quantidade_solicitada ?? 0)
  const un = item.unidade_medida?.trim() || '—'
  const entregavel = item.pode_entregar === false
    ? 'Não entrega'
    : `${Number(item.quantidade_entregavel ?? 0)} ${un}`
  const total = itemPrecoTotal(item)
  adicionarLinhasComObservacao(body, doc, [
    item.produto_nome ?? '—',
    item.apresentacao?.trim() || '—',
    `${qtdSol} ${un}`,
    entregavel,
    item.preco_unitario != null ? formatMoedaDisplay(Number(item.preco_unitario)) : '—',
    total != null ? formatMoedaDisplay(total) : '—',
    '',
  ], item.observacao, 7, 28)
}

function adicionarLinhasItemRecebimento(
  body: CelulaPdf[][],
  doc: jsPDF,
  item: ItemFornecedor,
): void {
  const un = item.unidade_medida?.trim() || '—'
  const pedido = Number(item.quantidade_entregavel ?? 0)
  const recebido = Number(item.quantidade_recebida ?? 0)
  adicionarLinhasComObservacao(body, doc, [
    item.produto_nome ?? '—',
    item.apresentacao?.trim() || '—',
    `${pedido} ${un}`,
    `${recebido} ${un}`,
    '',
  ], item.observacao, 5)
}

function labelStatusEstoque(status: string): string {
  const mapa: Record<string, string> = {
    normal: 'Normal',
    proximo_vencimento: 'Próx. vencimento',
    vencido: 'Vencido',
    baixado: 'Baixado',
    perdido: 'Perdido',
    chegada: 'Aguardando checagem',
    checado: 'Conferido',
  }
  return mapa[status] ?? status.replace(/_/g, ' ')
}

function adicionarLinhasItemEstoque(
  body: CelulaPdf[][],
  doc: jsPDF,
  item: Estoque,
): void {
  adicionarLinhasComObservacao(body, doc, [
    item.produto?.nome ?? '—',
    item.produto?.apresentacao?.trim() || '—',
    Number(item.quantidade_atual).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
    item.produto?.unidade_medida?.trim() || '—',
    new Date(item.data_entrada).toLocaleDateString('pt-BR'),
    new Date(item.data_validade).toLocaleDateString('pt-BR'),
    item.lote?.trim() || '—',
    labelStatusEstoque(item.status),
    '',
  ], item.observacao, 9, 22)
}

function subtituloRecebimento(env: SolicitacaoFornecedor, impressoEm: Date, gerador?: GeradorListaInsumos | null): string {
  const partes: string[] = [`Status: ${labelStatusEnvio(env.status)}`]
  if (env.fornecedor_nome) partes.push(`Fornecedor: ${env.fornecedor_nome}`)
  if (env.tipo_envio === 'consolidado' && env.periodo_nome) {
    partes.push(`Período: ${env.periodo_nome}`)
  } else if (env.docente_nome) {
    partes.push(`Docente: ${env.docente_nome}`)
  }
  if (env.data_prevista_entrega) {
    partes.push(`Entrega prevista: ${formatDataPrevistaEntrega(env.data_prevista_entrega)}`)
  }
  if (env.entregue_em) {
    partes.push(`Recebido em ${new Date(env.entregue_em).toLocaleString('pt-BR')}`)
  }
  const qtdItens = env.itens.filter(it => it.pode_entregar).length
  partes.push(`${qtdItens} ${qtdItens === 1 ? 'item' : 'itens'}`)
  partes.push(...partesMetadadosImpressao(impressoEm, gerador))
  return partes.join(' · ')
}

function subtituloEstoque(
  itens: Estoque[],
  impressoEm: Date,
  gerador?: GeradorListaInsumos | null,
  filtros?: { status?: string; origem?: string },
): string {
  const partes: string[] = [`${itens.length} ${itens.length === 1 ? 'lote' : 'lotes'}`]
  if (filtros?.status) partes.push(`Status: ${labelStatusEstoque(filtros.status)}`)
  if (filtros?.origem) {
    partes.push(filtros.origem === 'fornecedor' ? 'Origem: Fornecedor' : 'Origem: Aquisição direta')
  }
  partes.push(...partesMetadadosImpressao(impressoEm, gerador))
  return partes.join(' · ')
}

function nomeArquivoFornecedor(env: SolicitacaoFornecedor): string {
  const ref = (env.periodo_nome ?? `${env.mes ?? ''}_${env.ano ?? ''}`).replace(/[^\w.-]+/g, '_').slice(0, 40)
  return `pedido_fornecedor_${ref}_${new Date().toISOString().slice(0, 10)}.pdf`
}

function nomeArquivoRecebimento(env: SolicitacaoFornecedor): string {
  const forn = (env.fornecedor_nome ?? 'fornecedor').replace(/[^\w.-]+/g, '_').slice(0, 40)
  return `recebimento_${forn}_${new Date().toISOString().slice(0, 10)}.pdf`
}

function nomeArquivoEstoque(): string {
  return `estoque_${new Date().toISOString().slice(0, 10)}.pdf`
}

function desenharRodape(doc: jsPDF, impressoEm: Date, gerador?: GeradorListaInsumos | null): void {
  const pageCount = doc.getNumberOfPages()
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const textoEsquerda = gerador?.nome
    ? `${linhaGeradoPor(gerador)} · Impresso em ${formatMomentoImpressao(impressoEm)}`
    : `Impresso em ${formatMomentoImpressao(impressoEm)}`

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setText(doc, COLOR_LIGHT)
    const linhasEsquerda = doc.splitTextToSize(textoEsquerda, pageWidth - MARGIN * 2 - 28)
    doc.text(linhasEsquerda, MARGIN, pageHeight - 8)
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - MARGIN, pageHeight - 8, { align: 'right' })
  }
}

function subtituloSolicitacao(sol: Solicitacao, impressoEm: Date, gerador?: GeradorListaInsumos | null): string {
  const partes: string[] = [
    `Status: ${labelStatusSolicitacao(sol.status)}`,
    tituloSolicitacao(sol),
  ]
  const contexto = contextoSolicitacao(sol)
  if (contexto) partes.push(contexto)
  const referencia = referenciaDataSolicitacao(sol)
  if (referencia) partes.push(referencia)
  if (sol.docente?.nome) partes.push(`Solicitante: ${sol.docente.nome}`)
  partes.push(`Criada em ${new Date(sol.criado_em).toLocaleDateString('pt-BR')}`)
  partes.push(`${sol.itens.length} ${sol.itens.length === 1 ? 'item' : 'itens'}`)
  partes.push(...partesMetadadosImpressao(impressoEm, gerador))
  return partes.join(' · ')
}

function subtituloConsolidado(consolidado: Consolidado, impressoEm: Date, gerador?: GeradorListaInsumos | null): string {
  const partes: string[] = [
    `Período: ${consolidado.periodo.nome}`,
    `${consolidado.docentes_enviados}/${consolidado.docentes_total} docentes com solicitação aprovada`,
    `${consolidado.itens.length} produtos`,
    ...partesMetadadosImpressao(impressoEm, gerador),
  ]
  return partes.join(' · ')
}

function subtituloEnvio(env: SolicitacaoFornecedor, impressoEm: Date, gerador?: GeradorListaInsumos | null): string {
  const partes: string[] = [`Status: ${labelStatusEnvio(env.status)}`]
  if (env.fornecedor_nome) partes.push(env.fornecedor_nome)
  if (env.tipo_envio === 'consolidado' && env.periodo_nome) {
    partes.push(`Período: ${env.periodo_nome}`)
  } else if (env.docente_nome) {
    partes.push(`Docente: ${env.docente_nome}`)
  }
  if (env.mes && env.ano) partes.push(`${String(env.mes).padStart(2, '0')}/${env.ano}`)
  if (env.aprovado_em) {
    partes.push(`Cotação aprovada em ${new Date(env.aprovado_em).toLocaleDateString('pt-BR')}`)
  }
  partes.push(...partesMetadadosImpressao(impressoEm, gerador))
  return partes.join(' · ')
}

function nomeArquivo(env: SolicitacaoFornecedor): string {
  const forn = (env.fornecedor_nome ?? 'fornecedor').replace(/[^\w.-]+/g, '_').slice(0, 40)
  const data = new Date().toISOString().slice(0, 10)
  return `lista_insumos_${forn}_${data}.pdf`
}

function nomeArquivoConsolidado(periodoNome: string): string {
  const periodo = periodoNome.replace(/[^\w.-]+/g, '_').slice(0, 40)
  const data = new Date().toISOString().slice(0, 10)
  return `pedido_consolidado_${periodo}_${data}.pdf`
}

function tituloListaInsumosSolicitacao(sol: Solicitacao, minhaSolicitacao: boolean): string {
  if (minhaSolicitacao) return 'Lista de insumos — Minha solicitação'
  const nome = sol.docente?.nome?.trim()
  return nome ? `Lista de insumos — ${nome}` : 'Lista de insumos — Solicitação'
}

function nomeArquivoSolicitacao(sol: Solicitacao, minhaSolicitacao: boolean): string {
  const periodo = (sol.periodo?.nome ?? `${sol.mes}_${sol.ano}`).replace(/[^\w.-]+/g, '_').slice(0, 40)
  const data = new Date().toISOString().slice(0, 10)
  if (minhaSolicitacao) return `minha_solicitacao_${periodo}_${data}.pdf`
  const docente = (sol.docente?.nome ?? 'docente').replace(/[^\w.-]+/g, '_').slice(0, 40)
  return `solicitacao_${docente}_${periodo}_${data}.pdf`
}

function abrirPdfImpressao(
  doc: jsPDF,
  nomeFallback: string,
  impressoEm: Date,
  gerador?: GeradorListaInsumos | null,
): void {
  desenharRodape(doc, impressoEm, gerador)
  doc.autoPrint()
  const blobUrl = doc.output('bloburl')
  const janela = window.open(blobUrl, '_blank')
  if (!janela) {
    doc.save(nomeFallback)
  }
}

function desenharCabecalhoLista(doc: jsPDF, titulo: string, subtitulo: string): number {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  setText(doc, COLOR_TEXT)
  doc.text(titulo, MARGIN, 22)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  setText(doc, COLOR_MUTED)
  const linhas = doc.splitTextToSize(subtitulo, doc.internal.pageSize.getWidth() - MARGIN * 2)
  doc.text(linhas, MARGIN, 29)

  const linhaY = 33 + (linhas.length - 1) * 4
  setDraw(doc, COLOR_LINE)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, linhaY, doc.internal.pageSize.getWidth() - MARGIN, linhaY)
  return linhaY + 5
}

function estilosCabecalhoTabela() {
  return {
    fillColor: [...COLOR_HEAD_BG] as [number, number, number],
    textColor: [...COLOR_HEAD_TEXT] as [number, number, number],
    fontStyle: 'bold' as const,
    fontSize: 8,
  }
}

function estilosCorpoTabela() {
  return {
    fontSize: 9,
    textColor: [...COLOR_TEXT] as [number, number, number],
  }
}

function didParseCellObservacao(colunaObs: number) {
  return (data: CellHookData) => {
    if (data.section !== 'body' || data.column.index !== colunaObs) return
    const raw = data.cell.raw
    if (typeof raw === 'string' && raw !== '—') {
      data.cell.styles.textColor = [...COLOR_OBS_TEXT]
      data.cell.styles.fontStyle = 'italic'
    }
  }
}

function linhaCategoria(nome: string, colSpan: number): CelulaPdf[] {
  return [{
    content: nome,
    colSpan,
    styles: { fillColor: [...COLOR_HEAD_BG], fontStyle: 'bold', textColor: [...COLOR_HEAD_TEXT], fontSize: 8 },
  }]
}

export function exportarListaInsumosConsolidado(
  consolidado: Consolidado,
  gerador?: GeradorListaInsumos | null,
): void {
  const impressoEm = new Date()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const periodoNome = consolidado.periodo.nome
  const startY = desenharCabecalhoLista(
    doc,
    'Lista de insumos — Pedido consolidado',
    subtituloConsolidado(consolidado, impressoEm, gerador),
  )

  const body: CelulaPdf[][] = []
  const itensImpressao = consolidado.itens
  for (const grupo of groupConsolidadoPorCategoria(itensImpressao)) {
    body.push(linhaCategoria(grupo.nome, 7))
    for (const item of grupo.itens) {
      adicionarLinhasItemConsolidado(body, doc, item)
    }
  }

  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, bottom: 28 },
    head: [['Produto', 'Apresentação', 'Total solicitado', 'Do estoque', 'A comprar', 'Un.', 'Obs.']],
    body,
    headStyles: estilosCabecalhoTabela(),
    bodyStyles: estilosCorpoTabela(),
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 40 },
      1: { cellWidth: 24 },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'right', cellWidth: 18 },
      4: { halign: 'right', cellWidth: 18 },
      5: { cellWidth: 14 },
      6: { cellWidth: 26, fontSize: OBS_FONT_SIZE },
    },
    didParseCell: didParseCellObservacao(6),
  })

  if (itensImpressao.length > 0) {
    desenharResumoTotaisConsolidado(doc, lastAutoTableFinalY(doc, startY) + 6, itensImpressao)
  }

  abrirPdfImpressao(doc, nomeArquivoConsolidado(periodoNome), impressoEm, gerador)
}

export function exportarListaInsumosSolicitacao(
  sol: Solicitacao,
  gerador?: GeradorListaInsumos | null,
  minhaSolicitacao = true,
): void {
  const impressoEm = new Date()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const incluirEstoque = !minhaSolicitacao
  const numCols = incluirEstoque ? 7 : 5
  const obsColIndex = incluirEstoque ? 6 : 4
  const startY = desenharCabecalhoLista(
    doc,
    tituloListaInsumosSolicitacao(sol, minhaSolicitacao),
    subtituloSolicitacao(sol, impressoEm, gerador),
  )

  const body: CelulaPdf[][] = []
  const itensCatalogo = sol.itens.filter(i => !i.sugerido)
  const itensFora = sol.itens
    .filter(i => i.sugerido)
    .sort((a, b) => nomeProdutoItemSolicitacao(a).localeCompare(nomeProdutoItemSolicitacao(b), 'pt-BR'))
  const todosItens = [...itensCatalogo, ...itensFora]

  for (const grupo of groupItensSolicitacaoPorCategoria(itensCatalogo)) {
    body.push(linhaCategoria(grupo.nome, numCols))
    for (const item of grupo.itens) {
      adicionarLinhasItemSolicitacao(body, doc, item, incluirEstoque)
    }
  }

  if (itensFora.length > 0) {
    body.push(linhaCategoria('Itens fora do catálogo', numCols))
    for (const item of itensFora) {
      adicionarLinhasItemSolicitacao(body, doc, item, incluirEstoque)
    }
  }

  const head = incluirEstoque
    ? [['Produto', 'Apresentação', 'Qtd.', 'Un.', 'Do estoque', 'A comprar', 'Obs.']]
    : [['Produto', 'Apresentação', 'Qtd.', 'Un.', 'Obs.']]

  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, bottom: incluirEstoque ? 28 : 18 },
    head,
    body,
    headStyles: estilosCabecalhoTabela(),
    bodyStyles: estilosCorpoTabela(),
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: incluirEstoque
      ? {
          0: { cellWidth: 44 },
          1: { cellWidth: 28 },
          2: { halign: 'right', cellWidth: 16 },
          3: { cellWidth: 14 },
          4: { halign: 'right', cellWidth: 20 },
          5: { halign: 'right', cellWidth: 20 },
          6: { cellWidth: 26, fontSize: OBS_FONT_SIZE },
        }
      : {
          0: { cellWidth: 58 },
          1: { cellWidth: 34 },
          2: { halign: 'right', cellWidth: 20 },
          3: { cellWidth: 18 },
          4: { cellWidth: OBS_COL_WIDTH_MM, fontSize: OBS_FONT_SIZE },
        },
    didParseCell: didParseCellObservacao(obsColIndex),
  })

  if (incluirEstoque && todosItens.length > 0) {
    desenharResumoTotaisSolicitacao(doc, lastAutoTableFinalY(doc, startY) + 6, todosItens)
  }

  abrirPdfImpressao(doc, nomeArquivoSolicitacao(sol, minhaSolicitacao), impressoEm, gerador)
}

export function exportarListaInsumosCotacao(
  env: SolicitacaoFornecedor,
  gerador?: GeradorListaInsumos | null,
): void {
  const impressoEm = new Date()
  const itens = env.itens.filter(it => it.pode_entregar !== false)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const startY = desenharCabecalhoLista(
    doc,
    'Lista de insumos — Cotação',
    subtituloEnvio(env, impressoEm, gerador),
  )

  const body: CelulaPdf[][] = []
  for (const item of itens) {
    adicionarLinhasItemCotacao(body, doc, item)
  }

  const totalGeral = totalPrecoEnvio(env)

  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [['Produto', 'Apresentação', 'Qtd.', 'Un.', 'Preço un.', 'Total', 'Obs.']],
    body,
    headStyles: estilosCabecalhoTabela(),
    bodyStyles: estilosCorpoTabela(),
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 44 },
      1: { cellWidth: 26 },
      2: { halign: 'right', cellWidth: 16 },
      3: { cellWidth: 14 },
      4: { halign: 'right', cellWidth: 22 },
      5: { halign: 'right', cellWidth: 24 },
      6: { cellWidth: 30, fontSize: OBS_FONT_SIZE },
    },
    foot: totalGeral != null
      ? [[
          { content: 'Total do pedido', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatMoedaDisplay(totalGeral), styles: { halign: 'right', fontStyle: 'bold' } },
        ]]
      : undefined,
    footStyles: { fillColor: [...COLOR_HEAD_BG], textColor: [...COLOR_TEXT], fontSize: 9 },
    showFoot: 'lastPage',
    didParseCell: didParseCellObservacao(6),
  })

  abrirPdfImpressao(doc, nomeArquivo(env), impressoEm, gerador)
}

export function exportarListaInsumosFornecedor(
  env: SolicitacaoFornecedor,
  gerador?: GeradorListaInsumos | null,
): void {
  const impressoEm = new Date()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const startY = desenharCabecalhoLista(
    doc,
    'Lista de insumos — Meu pedido',
    subtituloEnvio(env, impressoEm, gerador),
  )

  const body: CelulaPdf[][] = []
  for (const item of env.itens) {
    adicionarLinhasItemFornecedor(body, doc, item)
  }

  const totalGeral = totalPrecoEnvio(env)

  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [['Produto', 'Apresentação', 'Qtd. solicitada', 'Qtd. entregável', 'Preço un.', 'Total', 'Obs.']],
    body,
    headStyles: estilosCabecalhoTabela(),
    bodyStyles: estilosCorpoTabela(),
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 40 },
      1: { cellWidth: 24 },
      2: { halign: 'right', cellWidth: 24 },
      3: { halign: 'right', cellWidth: 24 },
      4: { halign: 'right', cellWidth: 22 },
      5: { halign: 'right', cellWidth: 22 },
      6: { cellWidth: 28, fontSize: OBS_FONT_SIZE },
    },
    foot: totalGeral != null
      ? [[
          { content: 'Total do pedido', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatMoedaDisplay(totalGeral), styles: { halign: 'right', fontStyle: 'bold' } },
        ]]
      : undefined,
    footStyles: { fillColor: [...COLOR_HEAD_BG], textColor: [...COLOR_TEXT], fontSize: 9 },
    showFoot: 'lastPage',
    didParseCell: didParseCellObservacao(6),
  })

  abrirPdfImpressao(doc, nomeArquivoFornecedor(env), impressoEm, gerador)
}

export function exportarListaInsumosRecebimento(
  env: SolicitacaoFornecedor,
  gerador?: GeradorListaInsumos | null,
): void {
  const impressoEm = new Date()
  const itens = env.itens.filter(it => it.pode_entregar)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const startY = desenharCabecalhoLista(
    doc,
    'Lista de insumos — Recebimento',
    subtituloRecebimento(env, impressoEm, gerador),
  )

  const body: CelulaPdf[][] = []
  for (const item of itens) {
    adicionarLinhasItemRecebimento(body, doc, item)
  }

  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [['Produto', 'Apresentação', 'Pedido', 'Já recebido', 'Obs.']],
    body,
    headStyles: estilosCabecalhoTabela(),
    bodyStyles: estilosCorpoTabela(),
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 58 },
      1: { cellWidth: 34 },
      2: { halign: 'right', cellWidth: 28 },
      3: { halign: 'right', cellWidth: 28 },
      4: { cellWidth: OBS_COL_WIDTH_MM, fontSize: OBS_FONT_SIZE },
    },
    didParseCell: didParseCellObservacao(4),
  })

  abrirPdfImpressao(doc, nomeArquivoRecebimento(env), impressoEm, gerador)
}

export function exportarListaInsumosEstoque(
  itens: Estoque[],
  gerador?: GeradorListaInsumos | null,
  filtros?: { status?: string; origem?: string },
): void {
  const impressoEm = new Date()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const startY = desenharCabecalhoLista(
    doc,
    'Lista de insumos — Estoque',
    subtituloEstoque(itens, impressoEm, gerador, filtros),
  )

  const body: CelulaPdf[][] = []
  for (const grupo of groupEstoquePorCategoria(itens)) {
    body.push(linhaCategoria(grupo.nome, 9))
    for (const item of grupo.itens) {
      adicionarLinhasItemEstoque(body, doc, item)
    }
  }

  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [['Produto', 'Apresentação', 'Qtd.', 'Un.', 'Entrada', 'Validade', 'Lote', 'Status', 'Obs.']],
    body,
    headStyles: estilosCabecalhoTabela(),
    bodyStyles: estilosCorpoTabela(),
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 36 },
      1: { cellWidth: 20 },
      2: { halign: 'right', cellWidth: 14 },
      3: { cellWidth: 12 },
      4: { cellWidth: 18 },
      5: { cellWidth: 18 },
      6: { cellWidth: 16 },
      7: { cellWidth: 18 },
      8: { cellWidth: 22, fontSize: OBS_FONT_SIZE },
    },
    didParseCell: didParseCellObservacao(8),
  })

  abrirPdfImpressao(doc, nomeArquivoEstoque(), impressoEm, gerador)
}
