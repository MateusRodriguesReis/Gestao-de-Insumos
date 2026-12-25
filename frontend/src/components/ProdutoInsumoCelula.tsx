/**
 * Componente: ProdutoInsumoCelula.
 */
export interface ProdutoInsumoCelulaProps {
  nome: string
  apresentacao?: string | null
  unidade?: string | null
  destacado?: boolean
  /** Em telas ≥ sm o subtítulo some (há colunas dedicadas). */
  subtituloSoMobile?: boolean
  /** Inclui unidade na linha secundária (colunas Un./Apres. ocultas no mobile). */
  incluirUnidadeNoSubtitulo?: boolean
}

function textoCompleto(nome: string, apresentacao?: string | null, unidade?: string | null) {
  const apres = apresentacao?.trim()
  const un = unidade?.trim()
  return [nome, apres, un].filter(Boolean).join(' · ')
}

export function ProdutoInsumoCelula({
  nome,
  apresentacao,
  unidade,
  destacado = false,
  subtituloSoMobile = true,
  incluirUnidadeNoSubtitulo = false,
}: ProdutoInsumoCelulaProps) {
  const apres = apresentacao?.trim()
  const un = unidade?.trim()
  const partesLinha: string[] = [apres || '—']
  if (incluirUnidadeNoSubtitulo && un) partesLinha.push(un)
  const linhaSecundaria = partesLinha.join(' · ')
  const tooltip = textoCompleto(nome, apres, incluirUnidadeNoSubtitulo ? un : un ?? undefined)

  const nomeClass = destacado
    ? 'text-emerald-800 font-medium'
    : 'font-medium text-stone-800'

  const linhaClass = subtituloSoMobile
    ? 'sm:hidden text-xs text-stone-500 leading-snug mt-0.5 line-clamp-2 break-words'
    : 'text-xs text-stone-500 leading-snug mt-0.5 line-clamp-2 break-words'

  return (
    <div className="min-w-0" title={tooltip}>
      <p className={`text-sm leading-snug break-words ${nomeClass}`}>{nome}</p>
      <p className={linhaClass} title={linhaSecundaria}>
        {linhaSecundaria}
      </p>
    </div>
  )
}