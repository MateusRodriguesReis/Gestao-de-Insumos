/**
 * Helpers de perfil/roles no frontend.
 */
import type { Perfil } from '../types'

export function isPerfilSolicitante(perfil?: Perfil | null): boolean {
  return perfil === 'docente' || perfil === 'coordenacao'
}
