import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** Measure at most once per frame; interpolate the lens on its own paint layer. */
export function SidebarGlass({ children, route }: { children: ReactNode; route: string }) {
  const rail = useRef<HTMLDivElement>(null)
  const lens = useRef<HTMLSpanElement>(null)
  const hovered = useRef<HTMLElement | null>(null)
  const focused = useRef<HTMLElement | null>(null)
  const frame = useRef(0)

  function anchor(target: EventTarget | null) {
    return target instanceof Element
      ? target.closest<HTMLElement>('nav a, .profile a')
      : null
  }
  function position() {
    const host = rail.current
    const glass = lens.current
    if (!host || !glass) return
    const link = [hovered.current, focused.current].find(a => a && host.contains(a))
      || host.querySelector<HTMLElement>('nav a.active, .profile a.active')
    const icon = link?.querySelector('svg, .projectIcon, .avatar')
    if (!link || !icon || !icon.getClientRects().length) {
      glass.dataset.visible = 'false'
      return
    }
    const frame = host.getBoundingClientRect()
    const rect = icon.getBoundingClientRect()
    const x = `${rect.left - frame.left + host.scrollLeft + rect.width / 2}px`
    const y = `${rect.top - frame.top + host.scrollTop + rect.height / 2}px`
    if (glass.style.getPropertyValue('--lens-x') !== x) glass.style.setProperty('--lens-x', x)
    if (glass.style.getPropertyValue('--lens-y') !== y) glass.style.setProperty('--lens-y', y)
    glass.dataset.visible = 'true'
    glass.dataset.target = link.getAttribute('aria-label') || ''
    glass.dataset.engaged = String(Boolean(hovered.current || focused.current))
  }
  function schedule() {
    if (frame.current) return
    frame.current=requestAnimationFrame(() => { frame.current=0;position() })
  }

  useLayoutEffect(() => {
    hovered.current = null
    focused.current = null
    position()
    const host = rail.current
    if (!host) return
    const observer = new ResizeObserver(schedule)
    observer.observe(host)
    // The icon's vertical location can change when workspaces or projects load.
    const changes = new MutationObserver(schedule)
    changes.observe(host, { childList: true, subtree: true })
    return () => {
      observer.disconnect();changes.disconnect()
      cancelAnimationFrame(frame.current);frame.current=0
    }
  }, [route])

  return (
    <div
      className="sideScroll"
      ref={rail}
      onPointerOver={e => {
        if (e.pointerType === 'touch') return
        const next = anchor(e.target)
        if (next !== hovered.current) { hovered.current = next; schedule() }
      }}
      onPointerLeave={() => { hovered.current = null; schedule() }}
      onFocusCapture={e => { focused.current = anchor(e.target); schedule() }}
      onBlurCapture={e => { focused.current = anchor(e.relatedTarget); schedule() }}
    >
      <span ref={lens} className="sideLens" data-visible="false" aria-hidden="true" />
      {children}
    </div>
  )
}
