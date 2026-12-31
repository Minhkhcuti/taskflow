import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, Command, Search, type LucideIcon } from 'lucide-react'
import { Modal } from './ui'

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim()
}

export type Destination = {
  id: string
  title: string
  detail?: string
  group: string
  icon: LucideIcon
  run: () => void
}

export function CommandPalette({ entries, close }: { entries: Destination[]; close: () => void }) {
  const [value, setValue] = useState('')
  const [selected, setSelected] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const rows = useRef<(HTMLButtonElement | null)[]>([])
  const needle = normalizeSearch(value)
  const terms = needle.split(/\s+/).filter(Boolean)
  // Match the actual destination name first. Prefix matching also accepts
  // partial Vietnamese words without accidentally matching "an" inside "sang".
  const ranked = entries.map(entry => {
    const title = normalizeSearch(entry.title)
    const detail = normalizeSearch(entry.detail || '')
    const words = (title + ' ' + detail).split(/[^a-z0-9]+/).filter(Boolean)
    const rank = !needle ? 0 : title === needle ? 0 : title.includes(needle) ? 1 :
      terms.every(term => words.some(word => word.startsWith(term))) ? 2 : -1
    return { entry, rank }
  })
  const results = ranked.filter(x=>x.rank>=0).sort((a,b)=>a.rank-b.rank).map(x=>x.entry)
  const index = Math.min(selected, Math.max(0, results.length - 1))
  const activate = (entry: Destination) => { close(); entry.run() }
  useEffect(() => { const frame=requestAnimationFrame(()=>input.current?.focus()); return ()=>cancelAnimationFrame(frame) }, [])
  useEffect(() => { rows.current[index]?.scrollIntoView({ block: 'nearest' }) }, [index, value])
  return (
    <Modal title="Tìm nhanh" close={close}>
      <div className="commandPalette">
        <div className="commandInput">
          <Search size={20} />
          <input ref={input} autoFocus type="search" role="combobox" aria-label="Tìm nhanh" aria-autocomplete="list"
            aria-expanded="true" aria-controls="tf-command-results"
            aria-activedescendant={results[index] ? 'tf-command-' + index : undefined}
            placeholder="Tìm trang, dự án, không gian hoặc hành động…"
            value={value} onChange={event => { setValue(event.target.value); setSelected(0) }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                if (results.length) setSelected((index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
              }
              if (event.key === 'Enter') event.preventDefault()
            }}
            onKeyUp={event => {
              // Open on release so the same key cannot activate a button in the next native dialog.
              if (event.key==='Enter' && !event.nativeEvent.isComposing && results[index]) {
                event.preventDefault()
                activate(results[index])
              }
            }} />
        </div>
        <div className="commandResults" id="tf-command-results" role="listbox" aria-label="Kết quả tìm kiếm">
          {results.map((entry, i) => (
            <div key={entry.id} role="presentation">
              {(i === 0 || results[i - 1].group !== entry.group) && <div className="commandGroup">{entry.group}</div>}
              <button type="button" role="option" id={'tf-command-' + i} aria-selected={i === index}
                ref={el => { rows.current[i] = el }} tabIndex={-1} onMouseMove={() => setSelected(i)}
                onClick={() => activate(entry)} className="commandResult">
                <entry.icon />
                <span className="grow crop">{entry.title}{entry.detail && <small>{entry.detail}</small>}</span>
                {index === i ? <ArrowRight size={15} /> : <ChevronRight size={15} />}
              </button>
            </div>
          ))}
          {!results.length && <p className="commandEmpty">Không tìm thấy kết quả phù hợp.</p>}
        </div>
        <div className="commandFooter"><span><kbd>↑</kbd> <kbd>↓</kbd> Di chuyển</span><span><kbd>Enter</kbd> Mở</span><span><kbd>Esc</kbd> Đóng</span><Command size={15}/></div>
      </div>
    </Modal>
  )
}
