import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Command, Search, FolderKanban, Layers3, ListChecks, Paperclip, MessageSquare, LoaderCircle, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { Modal } from './ui'
import { api, errorText } from './api'
import { states, priorities, type Space } from './model'
import './search.css'

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim().replace(/\s+/g, ' ')
}

export type Destination = {
  id: string
  title: string
  detail?: string
  group: string
  icon: LucideIcon
  run: () => void
  excerpt?: string | null
  status?: string
  priority?: string
}

const types = { ALL: 'Tất cả', TASK: 'Công việc', PROJECT: 'Dự án', WORKSPACE: 'Không gian', FILE: 'Tệp', COMMENT: 'Bình luận' } as const
type Kind = Exclude<keyof typeof types, 'ALL'>
type Hit = { type: Kind; id: number; workspaceId: number; projectId: number | null; taskId: number | null;
  title: string; excerpt: string | null; workspaceName: string; projectName: string | null; status: string; priority: string | null }
type SearchPage = { items: Hit[]; page: number; hasMore: boolean }
const icons = { TASK: ListChecks, PROJECT: FolderKanban, WORKSPACE: Layers3, FILE: Paperclip, COMMENT: MessageSquare }

function hitDestination(hit: Hit, open: (path: string) => void): Destination {
  const base = '/w/' + hit.workspaceId
  const path = hit.projectId ? base + '/p/' + hit.projectId : base
  return {
    id: hit.type === 'PROJECT' ? 'project-' + hit.id : hit.type === 'WORKSPACE' ? 'space-' + hit.id : hit.type + '-' + hit.id,
    title: hit.title, detail: [hit.workspaceName, hit.projectName].filter((v,i,a) => v && a.indexOf(v)===i).join(' · '),
    group: types[hit.type], icon: icons[hit.type], excerpt: hit.excerpt,
    status: hit.type === 'TASK' ? states[hit.status as keyof typeof states] : undefined,
    priority: hit.type === 'TASK' && hit.priority ? priorities[hit.priority as keyof typeof priorities] : undefined,
    run: () => open(path + (hit.taskId ? '?task=' + hit.taskId : hit.status === 'ARCHIVED' && hit.type === 'PROJECT' ? '?view=list' : '')),
  }
}

export function CommandPalette({ entries, spaces, open, close }: { entries: Destination[]; spaces: Space[]; open: (path: string) => void; close: () => void }) {
  const [value, setValue] = useState('')
  const [selected, setSelected] = useState(0)
  const [type, setType] = useState<keyof typeof types>('ALL')
  const [scope, setScope] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [mine, setMine] = useState(false)
  const [filters, showFilters] = useState(false)
  const [page, setPage] = useState(0)
  const [attempt, retry] = useState(0)
  const [remote, setRemote] = useState<{ key: string; result?: SearchPage; error?: string }>()
  const input = useRef<HTMLInputElement>(null)
  const rows = useRef<(HTMLButtonElement | null)[]>([])
  const needle = normalizeSearch(value)
  const terms = needle.split(/\s+/).filter(Boolean)
  const canSearch = needle.length >= 2
  const params = new URLSearchParams({q:value.trim(),type,page:String(page),size:'20'})
  if(scope) params.set('workspaceId',scope)
  if(type==='TASK') {
    if(status) params.set('status',status)
    if(priority) params.set('priority',priority)
    if(mine) params.set('mine','true')
  }
  const request = canSearch ? '/search?' + params.toString() : ''
  const key = request + '#' + attempt
  // No persistent or React Query cache for possibly sensitive search results.
  useEffect(() => {
    if(!request) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api<SearchPage>(request,'GET',undefined,controller.signal).then(result => {
        if(!controller.signal.aborted) setRemote({key,result})
      }).catch(error => {
        if(!controller.signal.aborted) setRemote({key,error:errorText(error)})
      })
    },250)
    return () => { window.clearTimeout(timer); controller.abort() }
  },[request,key])
  const response = remote?.key === key && canSearch ? remote : undefined
  const pending = canSearch && !response
  const remoteEntries = response?.result?.items.map(hit=>hitDestination(hit,open)) || []
  const localEntries = type==='ALL' && !scope && page===0 ? entries.map(entry => {
    const title = normalizeSearch(entry.title)
    const detail = normalizeSearch(entry.detail || '')
    const words = (title + ' ' + detail).split(/[^a-z0-9]+/).filter(Boolean)
    const rank = !needle ? 0 : title === needle ? 0 : title.includes(needle) ? 1 :
      terms.every(term => words.some(word => word.startsWith(term))) ? 2 : -1
    return { entry, rank }
  }).filter(x=>x.rank>=0).sort((a,b)=>a.rank-b.rank).map(x=>x.entry) : []
  // Navigation/actions stay instant; once server responds, it owns entity results.
  const results = [...localEntries.filter(e=> !canSearch || (!e.id.startsWith('project-') && !e.id.startsWith('space-'))), ...remoteEntries]
  const index = Math.min(selected, Math.max(0, results.length - 1))
  const activate = (entry: Destination) => { close(); entry.run() }
  const resetPage = () => { setPage(0); setSelected(0); retry(n=>n+1) }
  const reset = () => { setScope(''); setType('ALL'); setStatus(''); setPriority(''); setMine(false); resetPage() }
  const filterCount = Number(!!scope)+Number(!!status && type==='TASK')+Number(!!priority && type==='TASK')+Number(mine && type==='TASK')
  useEffect(() => { const frame=requestAnimationFrame(()=>input.current?.focus()); return ()=>cancelAnimationFrame(frame) }, [])
  useEffect(() => { rows.current[index]?.scrollIntoView({ block: 'nearest' }) }, [index, value, page])
  return (
    <Modal title="Tìm nhanh" close={close} wide>
      <div className="commandPalette tf-search">
        <div className="commandInput">
          <Search size={23} />
          <input ref={input} autoFocus type="search" role="combobox" aria-label="Tìm nhanh" aria-autocomplete="list"
            aria-expanded="true" aria-controls="tf-command-results"
            aria-activedescendant={results[index] ? 'tf-command-' + index : undefined}
            placeholder="Tìm công việc, dự án, tệp hoặc hành động…"
            maxLength={120} value={value} onChange={event => { setValue(event.target.value); resetPage() }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return
              // Native search inputs otherwise consume Escape to clear the text.
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                if (results.length) setSelected((index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
              }
              if(event.key==='Enter') event.preventDefault()
            }}
            onKeyUp={event => {
              if (event.key==='Enter' && !event.nativeEvent.isComposing && results[index]) {
                event.preventDefault(); activate(results[index])
              }
            }} />
          {value && <button type="button" className="icon mini" aria-label="Xóa từ khóa" onClick={()=>{setValue('');resetPage();input.current?.focus()}}><X size={17}/></button>}
        </div>
        <div className="tf-search-toolbar">
          <div className="tf-search-types" role="group" aria-label="Loại kết quả">
            {Object.entries(types).map(([k,label])=><button type="button" key={k} aria-pressed={type===k} onClick={()=>{setType(k as keyof typeof types);resetPage(); if(k==='TASK')showFilters(true)}}>{label}</button>)}
          </div>
          <button type="button" className="soft tf-search-filter-toggle" aria-expanded={filters} onClick={()=>showFilters(!filters)}><SlidersHorizontal size={15}/> Bộ lọc{filterCount>0 && ' ('+filterCount+')'}</button>
        </div>
        {filters && <div className="tf-search-filters">
          <label>Không gian<select aria-label="Phạm vi tìm kiếm" value={scope} onChange={e=>{setScope(e.target.value);resetPage()}}><option value="">Mọi không gian</option>{spaces.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {type==='TASK' && <>
            <label>Trạng thái<select aria-label="Trạng thái" value={status} onChange={e=>{setStatus(e.target.value);resetPage()}}><option value="">Tất cả</option>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
            <label>Ưu tiên<select aria-label="Ưu tiên" value={priority} onChange={e=>{setPriority(e.target.value);resetPage()}}><option value="">Tất cả</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
            <label className="tf-search-check"><input type="checkbox" aria-label="Việc được giao cho tôi" checked={mine} onChange={e=>{setMine(e.target.checked);resetPage()}}/> Việc được giao cho tôi</label>
          </>}
          <button type="button" className="link" onClick={reset}>Đặt lại</button>
        </div>}
        <div className="tf-search-summary" role="status">
          {!canSearch ? 'Nhập ít nhất 2 ký tự để tìm dữ liệu.' : pending ? <><LoaderCircle size={14} className="spin"/> Đang tìm kiếm…</> : response?.result ? `${response.result.items.length} kết quả dữ liệu · Trang ${page+1}` : 'Không thể tải kết quả dữ liệu'}
        </div>
        {response?.error && <div className="tf-search-error" role="alert">{response.error} <button className="link" type="button" onClick={()=>retry(n=>n+1)}>Thử lại</button></div>}
        <div className="commandResults" id="tf-command-results" role="listbox" aria-label="Kết quả tìm kiếm" aria-busy={pending}>
          {results.map((entry, i) => (
            <div key={entry.id} role="presentation">
              {(i === 0 || results[i - 1].group !== entry.group) && <div className="commandGroup">{entry.group}</div>}
              <button type="button" role="option" id={'tf-command-' + i} aria-selected={i === index}
                ref={el => { rows.current[i] = el }} tabIndex={-1} onMouseMove={() => setSelected(i)}
                onClick={() => activate(entry)} className="commandResult">
                <span className="tf-search-icon"><entry.icon size={18}/></span>
                <span className="grow crop">{entry.title}{entry.detail && <small>{entry.detail}</small>}{entry.excerpt && <small className="tf-search-excerpt">{entry.excerpt}</small>}</span>
                {(entry.status || entry.priority) && <span className="tf-search-meta">{entry.status}{entry.priority && <small>{entry.priority}</small>}</span>}
                {index === i ? <ArrowRight size={15} /> : <ChevronRight size={15} />}
              </button>
            </div>
          ))}
          {!results.length && !pending && !response?.error && <p className="commandEmpty">Không tìm thấy kết quả phù hợp.</p>}
        </div>
        {(page>0 || response?.result?.hasMore) && <div className="tf-search-pages">
          <button className="soft" type="button" disabled={page===0 || pending} onClick={()=>{setPage(n=>n-1);setSelected(0);retry(n=>n+1)}}><ChevronLeft size={15}/> Trước</button>
          <span>Trang {page+1}</span>
          <button className="soft" type="button" disabled={!response?.result?.hasMore || pending} onClick={()=>{setPage(n=>n+1);setSelected(0);retry(n=>n+1)}}>Sau <ChevronRight size={15}/></button>
        </div>}
        <div className="commandFooter"><span><kbd>↑</kbd> <kbd>↓</kbd> Di chuyển</span><span><kbd>Enter</kbd> Mở</span><span><kbd>Esc</kbd> Đóng</span><Command size={15}/></div>
      </div>
    </Modal>
  )
}
