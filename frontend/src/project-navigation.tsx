import { useEffect, useRef, useState } from 'react'
import { Columns3,List,CalendarDays,CalendarRange,ChartGantt,Flag,FileText,Paperclip,History,Zap,Repeat2,Trash2,ChevronDown,Ellipsis, type LucideIcon } from 'lucide-react'
import './studio.css'
export type ProjectViewKey='board'|'list'|'calendar'|'timeline'|'gantt'|'planning'|'documents'|'files'|'activity'|'automation'|'recurring'|'trash'
type Item=[ProjectViewKey,string,LucideIcon]
const primary:Item[]=[['board','Bảng',Columns3],['list','Danh sách',List],['documents','Tài liệu',FileText],['files','Tệp',Paperclip]]
const schedule:Item[]=[['calendar','Lịch',CalendarDays],['timeline','Timeline',CalendarRange],['gantt','Gantt',ChartGantt],['planning','Cột mốc',Flag]]
const tools:Item[]=[['activity','Hoạt động',History],['automation','Tự động hóa',Zap],['recurring','Định kỳ',Repeat2],['trash','Thùng rác',Trash2]]
function Group({name,icon:Icon,items,view,change}:{name:string;icon:LucideIcon;items:Item[];view:ProjectViewKey;change:(v:ProjectViewKey)=>void}){
  const [open,set]=useState(false),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null)
  const selected=items.find(([key])=>key===view)
  useEffect(()=>{
    if(!open)return
    const click=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))set(false)}
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){set(false);trigger.current?.focus()}}
    document.addEventListener('pointerdown',click);document.addEventListener('keydown',key)
    return()=>{document.removeEventListener('pointerdown',click);document.removeEventListener('keydown',key)}
  },[open])
  useEffect(()=>set(false),[view])
  return <div ref={root} className="studio-nav-group">
    <button ref={trigger} type="button" className="studio-nav-button" aria-expanded={open} aria-pressed={!!selected} onClick={()=>set(!open)}><Icon size={17}/><span>{selected?selected[1]:name}</span><ChevronDown size={13}/></button>
    {open&&<div className="studio-nav-pop" aria-label={name}>{items.map(([key,label,I])=><button type="button" key={key} aria-pressed={key===view} onClick={()=>{change(key);set(false);trigger.current?.focus()}}><I size={16}/>{label}</button>)}</div>}
  </div>
}
export function ProjectNavigation({view,change,admin}:{view:ProjectViewKey;change:(v:ProjectViewKey)=>void;admin:boolean}){
  const button=([key,label,Icon]:Item)=><button type="button" key={key} className="studio-nav-button" data-view={key} aria-pressed={view===key} onClick={()=>change(key)}><Icon size={17}/><span>{label}</span></button>
  return <div role="navigation" className="studio-view-nav" aria-label="Chế độ xem dự án">{primary.slice(0,2).map(button)}<Group name="Kế hoạch" icon={CalendarRange} items={schedule} view={view} change={change}/>{primary.slice(2).map(button)}<Group name="Công cụ" icon={Ellipsis} items={tools.filter(([key])=>key!=='trash'||admin)} view={view} change={change}/></div>
}
