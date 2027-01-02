import { flushSync } from 'react-dom'

let running = false
let fallbackTimer: number | undefined

/** The state and theme attribute change together before the new snapshot. */
export function transitionTheme(next: boolean, setTheme: (value: boolean) => void) {
  const root = document.documentElement
  const commit = () => flushSync(() => {
    root.dataset.theme = next ? 'dark' : 'light'
    setTheme(next)
  })
  if (running) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || document.visibilityState !== 'visible') {
    commit()
    return
  }
  const fallback = () => {
    window.clearTimeout(fallbackTimer)
    root.dataset.tfThemeMotion = 'fallback'
    commit()
    fallbackTimer = window.setTimeout(() => {
      if (root.dataset.tfThemeMotion === 'fallback') delete root.dataset.tfThemeMotion
    }, 420)
  }
  if (typeof document.startViewTransition !== 'function') {
    fallback()
    return
  }

  running = true
  window.clearTimeout(fallbackTimer)
  root.dataset.tfThemeMotion = 'native'
  try {
    const transition = document.startViewTransition(commit)
    // An unsupported or skipped snapshot must not produce an unhandled rejection.
    void transition.ready.catch(() => {})
    void transition.updateCallbackDone.catch(() => {})
    void transition.finished.catch(() => {}).finally(() => {
      running = false
      delete root.dataset.tfThemeMotion
    })
  } catch {
    running = false
    fallback()
  }
}
