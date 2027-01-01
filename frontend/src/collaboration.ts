import { useEffect, useState } from 'react'
import { api, cache } from './api'

export type SyncStatus = 'connecting' | 'live' | 'retrying' | 'paused'
type Revision = { dataRevision: string; inboxRevision: string }
export const isNotification = (q: {queryKey: readonly unknown[]}) => String(q.queryKey[0]).startsWith('/notifications')
const collaborative = (q: {queryKey: readonly unknown[]}) =>
  /^\/(workspaces|projects|tasks|dashboard|invitations|time)(\/|\?|$)/.test(String(q.queryKey[0]))

// One cancellable request per visible authenticated tab. No credentials in URLs.
export function useCollaboration(userId?: number) {
  const [status, setStatus] = useState<SyncStatus>('connecting')
  useEffect(() => {
    if (!userId) return
    let stopped = false, controller: AbortController | undefined, timer: ReturnType<typeof setTimeout> | undefined
    let revision: Revision | undefined, delay = 1000, generation = 0
    function schedule(ms: number, generationAtStart: number) {
      if (!stopped && generation === generationAtStart && !document.hidden)
        timer = setTimeout(() => void watch(generationAtStart), ms)
    }
    async function watch(run: number) {
      if (stopped || run !== generation || document.hidden) return
      controller = new AbortController()
      const started = Date.now()
      try {
        const params = new URLSearchParams()
        if (revision) { params.set('data', revision.dataRevision); params.set('inbox',revision.inboxRevision) }
        const next = await api<Revision>('/collaboration/watch?' + params, 'GET', undefined, controller.signal)
        if (stopped || generation !== run) return
        if (!next || !/^[a-f0-9]{32}$/.test(next.dataRevision) || !/^[a-f0-9]{32}$/.test(next.inboxRevision))
          throw Error('Invalid synchronization response')
        const dataChanged = !revision || revision.dataRevision !== next.dataRevision
        const inboxChanged = !revision || revision.inboxRevision !== next.inboxRevision || dataChanged
        revision = next
        // Refetch only collaboration queries. React Query marks inactive data stale.
        // Cancel stale GET refetches when appropriate; mutations and local drafts are unaffected.
        if (dataChanged) void cache.invalidateQueries({predicate: collaborative})
        if (inboxChanged) void cache.invalidateQueries({predicate: isNotification})
        setStatus('live')
        delay = 1000
        schedule(Math.max(250,750-(Date.now()-started)),run)
      } catch {
        if (stopped || generation !== run || document.hidden || controller?.signal.aborted) return
        setStatus('retrying')
        schedule(delay,run)
        delay = Math.min(delay*2,30000)
      }
    }
    function restart() {
      generation++
      controller?.abort()
      clearTimeout(timer)
      if (document.hidden) { setStatus('paused'); return }
      delay=1000
      setStatus('connecting')
      void watch(generation)
    }
    document.addEventListener('visibilitychange',restart)
    window.addEventListener('online',restart)
    restart()
    return () => {
      stopped=true
      generation++
      controller?.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',restart)
      window.removeEventListener('online',restart)
    }
  }, [userId])
  return status
}
