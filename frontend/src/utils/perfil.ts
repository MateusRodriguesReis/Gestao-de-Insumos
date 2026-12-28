/**
 * Helpers de perfil/roles no frontend.
 */
import type { Perfil } from '../types'

const PERFIL_LABEL: Record<Perfil, string> = {
  admin: 'Administrador',
  docente: 'Docente',
  direcao: 'Direção',
  coordenacao: 'Coordenação',
  cozinha: 'Cozinha',
  fornecedor: 'Fornecedor',
}

export function isPerfilSolicitante(perfil?: Perfil | null): boolean {
  return perfil === 'docente' || perfil === 'coordenacao'
}

export function labelPerfil(perfil?: Perfil | null): string {
  return perfil ? PERFIL_LABEL[perfil] : '—'
}
