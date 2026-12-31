import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Search, UserRound, UserRoundPlus } from 'lucide-react'
import { api, cache, errorText, useData } from './api'
import { roles, type Member } from './model'
import { Avatar, Loading, Problem, useAction } from './ui'
import './project-members.css'

const normalize = (value: string) =>
  value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
const matches = (m: Member, q: string) => normalize(m.fullName).includes(normalize(q.trim()))
const roleLabel = (m: Member) => roles[m.workspaceRole || m.role || 'MEMBER']

export function Person({ member }: { member?: Member }) {
  return <>
    {member ? <Avatar revision={member.avatarRevision} name={member.fullName} id={member.userId} size={32} /> : <span className="member-placeholder"><UserRound size={17}/></span>}
    <span className="member-person-text">
      <strong>{member?.fullName || 'Chưa giao'}</strong>
      {member && <small>{roleLabel(member)}</small>}
    </span>
  </>
}

export function MemberPicker({ members, value, change, disabled, name }: {
  members: Member[]; value: string; change: (value: string) => void; disabled?: boolean; name?: string
}) {
  const [open, setOpen] = useState(false), [q, setQ] = useState('')
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), search = useRef<HTMLInputElement>(null)
  const id = useId()
  const selected = members.find(m => String(m.userId) === value)
  useEffect(() => {
    if (!open) return
    search.current?.focus()
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function pick(v: string) { change(v); setOpen(false); trigger.current?.focus() }
  return <div className="member-picker" ref={root} onKeyDown={e => {
    if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus() }
    if (open && e.key === 'Enter' && e.target === search.current) e.preventDefault()
  }}>
    {name && <input type="hidden" name={name} value={value}/>}
    <button type="button" ref={trigger} className="member-trigger" aria-label="Giao cho" aria-expanded={open && !disabled} aria-controls={open && !disabled ? id : undefined} disabled={disabled} onClick={() => { setQ(''); setOpen(!open) }}>
      {value && !selected ? <span className="member-person-text">Thành viên #{value}</span> : <Person member={selected}/>}
      <ChevronDown size={16} className="member-chevron"/>
    </button>
    {open && !disabled && <div className="member-menu" id={id} role="group" aria-label="Chọn người phụ trách">
      <div className="member-search"><Search size={16}/><input ref={search} type="search" aria-label="Tìm người phụ trách" placeholder="Tìm thành viên…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <div className="member-options">
        {!q.trim() && <button type="button" className="member-option" aria-pressed={!value} onClick={()=>pick('')}><Person/>{!value && <Check size={16}/>}</button>}
        {members.filter(m=>matches(m,q)).map(m=><button type="button" key={m.userId} className="member-option" aria-pressed={String(m.userId)===value} onClick={()=>pick(String(m.userId))}><Person member={m}/>{String(m.userId)===value && <Check size={16}/>}</button>)}
        {!members.some(m=>matches(m,q)) && <p className="member-empty">{q.trim() ? 'Không tìm thấy thành viên.' : 'Chưa có thành viên dự án. Hãy thêm người từ không gian làm việc.'}</p>}
      </div>
    </div>}
  </div>
}

export function MemberChoices({ members, selected, change, disabled }: {
  members: Member[]; selected: number[]; change: (ids: number[])=>void; disabled?: boolean
}) {
  const [q,setQ]=useState('')
  const visible=members.filter(m=>matches(m,q))
  return <div className="member-menu member-choices">
    <div className="member-search"><Search size={16}/><input type="search" aria-label="Tìm thành viên không gian" placeholder="Tìm thành viên…" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} disabled={disabled}/></div>
    <div className="member-options">
      {visible.map(m=><label className="member-option" key={m.userId}><Person member={m}/><input type="checkbox" checked={selected.includes(m.userId)} disabled={disabled} onChange={e=>change(e.target.checked?[...selected,m.userId]:selected.filter(id=>id!==m.userId))}/></label>)}
      {!visible.length && <p className="member-empty">{q.trim()?'Không tìm thấy thành viên.':'Không còn thành viên để thêm. Mời người mới vào không gian làm việc trước.'}</p>}
    </div>
    <small className="member-selection-count">Đã chọn {selected.length} người</small>
  </div>
}

// Each POST is an independent server transaction; report partial failures, never recreate a project.
export async function addProjectMembers(pid: number, ids: number[]) {
  const path = '/projects/'+pid+'/members'
  const failed: {id:number; message:string}[] = []
  const added: Member[] = []
  for (const id of ids) {
    try { added.push(await api<Member>(path,'POST',{userId:id})) }
    catch (error) { failed.push({id,message:errorText(error)}) }
  }
  if (added.length) {
    await cache.cancelQueries({queryKey:[path],exact:true})
    cache.setQueryData<Member[]>([path], old => {
      const map=new Map((old||[]).map(m=>[m.userId,m]))
      added.forEach(m=>map.set(m.userId,m))
      return [...map.values()]
    })
  }
  await cache.invalidateQueries({queryKey:[path],exact:true})
  return {added,failed}
}

export function AddProjectMembers({ pid, wid, members, onAdded, onBusy }: {
  pid:number; wid:number; members:Member[]; onAdded?: (added:Member[])=>void; onBusy?: (busy:boolean)=>void
}) {
  const candidates=useData<Member[]>('/workspaces/'+wid+'/members')
  const [selected,setSelected]=useState<number[]>([])
  const [notice,setNotice]=useState('')
  const a=useAction()
  const possible=(candidates.data||[]).filter(m=>!members.some(x=>x.userId===m.userId))
  const ids=selected.filter(id=>possible.some(m=>m.userId===id))
  return <section className="member-add-panel">
    <p>Chọn người đã tham gia không gian làm việc để thêm vào dự án.</p>
    <Problem error={candidates.error} retry={candidates.refetch}/>
    {candidates.isPending ? <Loading/> : candidates.data && <>
      <MemberChoices members={possible} selected={ids} change={setSelected} disabled={a.busy}/>
      <button type="button" className="primary member-add-button" disabled={!ids.length||a.busy} onClick={()=>a.run(async()=>{
        setNotice('')
        onBusy?.(true)
        try {
          const result=await addProjectMembers(pid,ids)
          setSelected(result.failed.map(f=>f.id))
          if(result.added.length) {
            setNotice('Đã thêm '+result.added.length+' thành viên.')
            onAdded?.(result.added)
            void cache.invalidateQueries({queryKey:['/workspaces/'+wid+'/projects'],exact:true})
          }
          if(result.failed.length) throw Error(result.failed.map(f=>(possible.find(m=>m.userId===f.id)?.fullName||'#'+f.id)+': '+f.message).join(' · '))
        } finally { onBusy?.(false) }
      })}><UserRoundPlus size={17}/>{a.busy?'Đang thêm…':'Thêm vào dự án'}</button>
    </>}
    {a.problem}
    {notice && <p className="member-success" role="status">{notice}</p>}
  </section>
}
