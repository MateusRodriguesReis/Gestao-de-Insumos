/**
 * Cliente HTTP (Axios) e funções de acesso à API, organizadas por domínio.
 */
import axios, { type AxiosError } from 'axios'

// Usa proxy do Vite em dev (/api → localhost:8000)
const api = axios.create({ baseURL: '/api' })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      const url = String(err.config?.url ?? '')
      const isLogin = url.includes('/auth/login')
      if (!isLogin) {
        localStorage.removeItem('token')
        localStorage.removeItem('usuario')
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  },
)

export default api

// ── Mensagens de erro para o usuário ─────────────────────────────────────────

const PYDANTIC_MSG_PT: Record<string, string> = {
  'Field required': 'Campo obrigatório.',
  'Input should be a valid integer': 'Informe um número inteiro válido.',
  'Input should be a valid number': 'Informe um número válido.',
  'Input should be a valid decimal': 'Informe um valor numérico válido.',
  'Input should be a valid date': 'Informe uma data válida.',
  'Input should be a valid datetime': 'Informe data e hora válidas.',
  'String should have at least 1 character': 'Preencha este campo.',
  'value is not a valid email address': 'E-mail inválido.',
  'JSON decode error': 'Dados enviados em formato inválido.',
}

function translateValidationMsg(msg: string): string {
  const exact = PYDANTIC_MSG_PT[msg]
  if (exact) return exact
  if (msg.includes('String should have at least')) {
    return 'Texto muito curto — verifique o preenchimento.'
  }
  if (msg.includes('greater than or equal to')) {
    return 'Valor abaixo do mínimo permitido.'
  }
  if (msg.includes('less than or equal to')) {
    return 'Valor acima do máximo permitido.'
  }
  if (msg.includes('ensure this value')) {
    return 'Valor fora do permitido.'
  }
  return msg
}

function formatFieldLoc(loc: unknown): string | null {
  if (!Array.isArray(loc)) return null
  const parts = loc.filter(p => p !== 'body' && p !== 'query' && p !== 'path')
  if (parts.length === 0) return null
  return parts.map(p => String(p)).join('.')
}

function formatApiDetail(detail: unknown): string | null {
  if (detail == null) return null
  if (typeof detail === 'string') {
    const t = detail.trim()
    return t || null
  }
  if (Array.isArray(detail)) {
    const lines = detail.map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object') {
        const row = item as { msg?: string; loc?: unknown[] }
        const msg = row.msg ? translateValidationMsg(row.msg) : ''
        const field = formatFieldLoc(row.loc)
        if (field && msg) return `${field}: ${msg}`
        return msg || field || null
      }
      return String(item)
    }).filter(Boolean) as string[]
    return lines.length > 0 ? lines.join(' ') : null
  }
  if (typeof detail === 'object') {
    const obj = detail as Record<string, unknown>
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim()
  }
  return null
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function messageForNetworkError(err: AxiosError): string {
  if (isOffline()) {
    return 'Sem conexão com a internet. Verifique o Wi‑Fi ou os dados móveis e tente enviar de novo.'
  }

  const code = err.code
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
    return 'A operação demorou demais e foi cancelada. Sua conexão pode estar lenta — tente novamente.'
  }
  if (code === 'ERR_NETWORK' || err.message === 'Network Error') {
    return 'Não foi possível contactar o servidor. Verifique sua internet ou se o sistema está em manutenção e tente de novo.'
  }
  if (code === 'ERR_CANCELED') {
    return 'A requisição foi cancelada antes de concluir.'
  }

  const raw = err.message?.trim()
  if (raw && raw !== 'Network Error') {
    return `Falha de comunicação com o servidor (${raw}). Verifique a conexão e tente novamente.`
  }

  return 'Não foi possível contactar o servidor. Verifique sua internet e tente novamente.'
}

function responseData(err: AxiosError): Record<string, unknown> | null {
  const data = err.response?.data
  if (data && typeof data === 'object') return data as Record<string, unknown>
  return null
}

function messageForHttpStatus(status: number, err: AxiosError): string | null {
  const body = responseData(err)
  const fromBody =
    formatApiDetail(body?.detail) ??
    formatApiDetail(body?.message)

  if (fromBody) {
    if (status === 404 && fromBody === 'Not Found') {
      return 'Funcionalidade não encontrada no servidor. A aplicação pode estar desatualizada — atualize a página ou avise o suporte.'
    }
    return fromBody
  }

  switch (status) {
    case 400:
      return 'Não foi possível processar o que você enviou. Revise os campos e tente novamente.'
    case 401:
      return 'Sessão expirada ou login incorreto. Entre novamente com e-mail e senha.'
    case 403:
      return 'Você não tem permissão para fazer esta ação com seu perfil de usuário.'
    case 404:
      return 'Registro não encontrado. Pode ter sido removido ou o link está incorreto.'
    case 408:
      return 'O servidor demorou para responder. Tente novamente em alguns instantes.'
    case 409:
      return 'Conflito com dados já existentes. Atualize a página e verifique se a ação já foi feita.'
    case 422:
      return 'Alguns campos estão incorretos ou incompletos. Corrija e envie de novo.'
    case 429:
      return 'Muitas tentativas em pouco tempo. Aguarde um momento e tente novamente.'
    case 500:
      return 'Erro interno no servidor. O que você enviou pode não ter sido salvo — tente de novo; se continuar, avise o suporte.'
    case 502:
      return 'O sistema está temporariamente indisponível (servidor em reinício). Aguarde cerca de um minuto e tente novamente.'
    case 503:
      return 'Serviço em manutenção ou sobrecarregado. Tente novamente em alguns minutos.'
    case 504:
      return 'O servidor não respondeu a tempo. Verifique sua conexão e tente de novo.'
    default:
      if (status >= 500) {
        return `Erro no servidor (código ${status}). Tente novamente; se persistir, informe o suporte com este código.`
      }
      if (status >= 400) {
        return `Não foi possível concluir a operação (código ${status}). Atualize a página e tente de novo.`
      }
      return null
  }
}

function messageForUnexpected(err: unknown): string {
  if (err instanceof Error && err.message.trim()) {
    const m = err.message.trim()
    if (/network|failed to fetch|load failed/i.test(m)) {
      return 'Falha de rede ao comunicar com o servidor. Verifique a internet e tente novamente.'
    }
    return `Erro inesperado: ${m}. Se não souber o que causou, atualize a página e tente de novo.`
  }
  return 'Ocorreu um erro inesperado. Atualize a página e tente novamente; se continuar, avise o suporte.'
}

/**
 * Mensagem legível para exibir em Alert, notify, etc.
 */
export const getErrorMessage = (err: unknown): string => {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return messageForNetworkError(err)
    }

    const status = err.response.status
    const mapped = messageForHttpStatus(status, err)
    if (mapped) return mapped

    const code = err.code ? ` (${err.code})` : ''
    return `Falha na comunicação com o servidor${code}. Tente novamente ou avise o suporte se o problema continuar.`
  }

  return messageForUnexpected(err)
}
