/**
 * Módulo useNotifications do frontend.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api'
import type { Notificacao } from '../types'

/** Intervalo entre verificações do badge (aba visível). */
const POLL_INTERVAL_MS = 120_000

export function useNotifications(enabled: boolean) {
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([])
  const [naoLidas, setNaoLidas] = useState(0)
  const abortRef = useRef<AbortController | null>(null)

  const abortInflight = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
  }, [])

  const carregarContagem = useCallback(async () => {
    if (!enabled) return
    abortInflight()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const r = await api.get('/notificacoes/nao-lidas/count', { signal: ctrl.signal })
      if (!ctrl.signal.aborted) setNaoLidas(r.data.count ?? 0)
    } catch {
      /* ignorar cancelamentos e falhas de rede */
    }
  }, [enabled, abortInflight])

  const carregarLista = useCallback(async () => {
    if (!enabled) return
    abortInflight()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const [rList, rCount] = await Promise.all([
        api.get('/notificacoes', { signal: ctrl.signal }),
        api.get('/notificacoes/nao-lidas/count', { signal: ctrl.signal }),
      ])
      if (ctrl.signal.aborted) return
      setNotificacoes(rList.data)
      setNaoLidas(rCount.data.count ?? 0)
    } catch {
      /* ignorar */
    }
  }, [enabled, abortInflight])

  const marcarTodasLidas = useCallback(async () => {
    if (!enabled) return
    try {
      await api.put('/notificacoes/marcar-todas-lidas')
      setNotificacoes(prev => prev.map(n => ({ ...n, lido: true })))
      setNaoLidas(0)
    } catch {
      /* ignorar */
    }
  }, [enabled])

  const apagarLidas = useCallback(async () => {
    if (!enabled) return
    try {
      await api.delete('/notificacoes/lidas')
      setNotificacoes(prev => prev.filter(n => !n.lido))
    } catch {
      /* ignorar */
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) {
      abortInflight()
      setNotificacoes([])
      setNaoLidas(0)
      return
    }

    let intervalId: ReturnType<typeof setInterval> | undefined

    const tick = () => {
      if (!document.hidden) void carregarContagem()
    }

    const start = () => {
      tick()
      if (!intervalId) intervalId = setInterval(tick, POLL_INTERVAL_MS)
    }

    const stop = () => {
      if (intervalId) {
        clearInterval(intervalId)
        intervalId = undefined
      }
      abortInflight()
    }

    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }

    if (!document.hidden) start()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, carregarContagem, abortInflight])

  return { notificacoes, naoLidas, setNaoLidas, setNotificacoes, carregarLista, carregarContagem, marcarTodasLidas, apagarLidas }
}
