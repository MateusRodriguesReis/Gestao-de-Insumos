/** Mantém só dígitos. */
function onlyDigits(value: string): string {
  return value.replace(/\D/g, '')
}

/** 00.000.000/0001-00 */
export function formatCnpj(value: string): string {
  const d = onlyDigits(value).slice(0, 14)
  if (!d) return ''
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

/** (00) 0000-0000 ou (00) 00000-0000 */
export function formatTelefone(value: string): string {
  const d = onlyDigits(value).slice(0, 11)
  if (!d) return ''
  if (d.length <= 2) return `(${d}`
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

const MOEDA_OPTS: Intl.NumberFormatOptions = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}

/** Formata número para exibição em input (1.234,56). */
export function formatMoedaFromNumber(value: number): string {
  return value.toLocaleString('pt-BR', MOEDA_OPTS)
}

/**
 * Máscara estilo app bancário: dígitos preenchem centavos da direita para a esquerda.
 * Ex.: "1" → "0,01" · "1234" → "12,34" · "123456" → "1.234,56"
 */
export function formatMoedaInput(value: string): string {
  const digits = onlyDigits(value).slice(0, 11)
  if (!digits) return ''
  const num = parseInt(digits, 10) / 100
  return num.toLocaleString('pt-BR', MOEDA_OPTS)
}

/** Converte valor mascarado (1.234,56) para número (1234.56). */
export function parseMoedaInput(value: string): number | null {
  const digits = onlyDigits(value)
  if (!digits) return null
  return parseInt(digits, 10) / 100
}

/**
 * Interpreta quantidade digitada com ponto ou vírgula (ex.: 1,5 · 1.5 · 1.234,56).
 * Retorna null se vazio ou inválido.
 */
export function parseDecimalInput(value: string): number | null {
  const s = value.trim()
  if (!s) return null

  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')

  let normalized: string
  if (lastComma >= 0 && lastDot >= 0) {
    normalized = lastComma > lastDot
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    normalized = s.replace(',', '.')
  } else {
    normalized = s
  }

  const n = parseFloat(normalized)
  return Number.isFinite(n) ? n : null
}

/** Formata quantidade para exibição em input (pt-BR, até 3 casas decimais). */
export function formatDecimalQuantity(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })
}

/** Exibe valor monetário com prefixo R$. */
export function formatMoedaDisplay(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
