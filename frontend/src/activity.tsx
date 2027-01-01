import { useEffect, useState } from 'react'
import { Activity, ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, History, ListChecks, MessageSquare, Paperclip, RefreshCw, Search, UsersRound, FolderKanban, Building2, Mail, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useData } from './api'
import { useSpace } from './context'
import { states, priorities, roles, invites } from './model'
import { Avatar, Loading, Problem } from './ui'
import './activity.css'

type Category='TASK'|'COMMENT'|'FILE'|'MEMBER'|'PROJECT'|'WORKSPACE'|'INVITATION'
type ActivityEvent={
  id:number;workspaceId:number;projectId:number|null;projectName:string|null;taskId:number|null;taskTitle:string|null;
  taskAvailable:boolean;actorId:number;actorName:string;category:Category;action:string;field:string|null;
  oldValue:string|null;newValue:string|null;subjectName:string|null;createdAt:string
}
type Page={items:ActivityEvent[];nextBeforeId:number|null}
const categoryInfo={
  TASK:{label:'Công việc',Icon:ListChecks},
  COMMENT:{label:'Bình luận',Icon:MessageSquare},
  FILE:{label:'Tệp',Icon:Paperclip},
  MEMBER:{label:'Thành viên',Icon:UsersRound},
  PROJECT:{label:'Dự án',Icon:FolderKanban},
  WORKSPACE:{label:'Không gian',Icon:Building2},
  INVITATION:{label:'Lời mời',Icon:Mail},
}
const fields:Record<string,string>={TASK_RESTORED:'khôi phục',TASK_PURGED:'xóa vĩnh viễn',RECURRING:'lịch định kỳ',CUSTOM_FIELD:'trường tùy chỉnh',CUSTOM_VALUE:'giá trị trường tùy chỉnh',NAME:'tên',TITLE:'tiêu đề',DESCRIPTION:'mô tả',STATUS:'trạng thái',PRIORITY:'mức ưu tiên',ASSIGNEE:'người phụ trách',START_DATE:'ngày bắt đầu',DUE_DATE:'hạn hoàn thành',ROLE:'vai trò',POSITION:'vị trí',LABEL:'nhãn',LABEL_COLOR:'màu nhãn',SUBTASK:'việc con',SUBTASK_DONE:'tiến độ việc con',TIME_ESTIMATE:'ước tính thời gian',TIME_ENTRY:'phiên thời gian',TIME_STARTED:'timer',TIME_STOPPED:'timer',AUTOMATION:'tự động hóa',DEPENDENCY:'phụ thuộc',MILESTONE:'cột mốc',MILESTONE_DATE:'hạn cột mốc',MILESTONE_DESCRIPTION:'mô tả cột mốc',MILESTONE_LINK:'cột mốc'}
const statusText:Record<string,string>={...states,...invites,ACTIVE:'Đang hoạt động',ARCHIVED:'Đã lưu trữ'}
function value(e:ActivityEvent, text:string|null){
  if(text===null)return e.field==='ASSIGNEE'?'Chưa giao':'Chưa đặt'
  if(e.field==='TIME_ESTIMATE')return text+' phút'
  if(e.field==='TIME_ENTRY'||e.field==='TIME_STOPPED'){const n=Number(text);return Number.isFinite(n)?Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'p '+n%60+'s':text}
  if(e.field==='SUBTASK_DONE')return text==='true'?'Hoàn thành':'Chưa hoàn thành'
  if(e.field==='STATUS')return statusText[text]||text
  if(e.field==='PRIORITY')return priorities[text as keyof typeof priorities]||text
  if(e.field==='ROLE')return roles[text as keyof typeof roles]||text
  if((e.field==='START_DATE'||e.field==='DUE_DATE'||e.field==='MILESTONE_DATE')&&/^\d{4}-\d{2}-\d{2}$/.test(text))return text.split('-').reverse().join('/')
  return text
}
function sentence(e:ActivityEvent){
  const name=categoryInfo[e.category]?.label.toLowerCase()||'dữ liệu'
  if(e.field==='DOCUMENT_CREATED')return 'đã tạo tài liệu'
  if(e.field==='DOCUMENT_TITLE')return 'đã đổi tên tài liệu'
  if(e.field==='DOCUMENT_ARCHIVED')return 'đã lưu trữ tài liệu'
  if(e.field==='DOCUMENT_RESTORED')return 'đã khôi phục tài liệu'
  if(e.field==='TASK_RESTORED')return 'đã khôi phục công việc'
  if(e.field==='TASK_PURGED')return 'đã xóa vĩnh viễn công việc'
  if(e.field==='DEPENDENCY')return e.oldValue===null?'đã thêm việc tiên quyết cho công việc':'đã gỡ việc tiên quyết khỏi công việc'
  if(e.field==='RECURRING')return e.taskId?'đã tạo công việc theo lịch định kỳ':'đã cập nhật lịch định kỳ'
  if(e.field==='AUTOMATION')return e.taskId?'đã thực thi quy tắc tự động hóa cho':'đã cập nhật quy tắc tự động hóa'
  if(e.field==='MILESTONE')return e.oldValue===null?'đã tạo cột mốc':e.newValue===null?'đã xóa cột mốc':'đã đổi tên cột mốc'
  if(e.field==='MILESTONE_LINK')return 'đã thay đổi cột mốc của công việc'
  if(e.field==='TIME_STARTED')return 'đã bắt đầu timer cho công việc'
  if(e.field==='TIME_STOPPED')return 'đã dừng timer cho công việc'
  if(e.field==='TIME_ENTRY')return e.oldValue===null?'đã ghi thời gian cho công việc':e.newValue===null?'đã xóa phiên thời gian của công việc':'đã chỉnh sửa phiên thời gian của công việc'
  if(e.action==='REORDERED')return 'đã sắp xếp lại công việc'
  if(e.action==='UPDATED'&&e.field)return 'đã thay đổi '+(fields[e.field]||'thông tin')+(e.category==='MEMBER'?' thành viên':e.category==='TASK'?' công việc':' '+name)
  if(e.action==='RESOLVED')return 'đã xử lý lời mời'
  if(e.action==='INVITED')return 'đã gửi lời mời'
  if(e.action==='CREATED')return 'đã tạo '+name
  if(e.action==='ADDED')return 'đã thêm '+name
  if(e.action==='REMOVED')return 'đã gỡ '+name
  if(e.action==='DELETED')return 'đã xóa '+name
  return 'đã chỉnh sửa '+name
}
const activityZone='Asia/Ho_Chi_Minh'
const dateKeyFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:activityZone,year:'numeric',month:'2-digit',day:'2-digit'})
const timeFormat=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:activityZone,hourCycle:'h23'})
const tooltipFormat=new Intl.DateTimeFormat('vi-VN',{dateStyle:'full',timeStyle:'medium',timeZone:activityZone})
const localDate=(s:string|Date)=>dateKeyFormat.format(typeof s==='string'?new Date(s):s)
function dayLabel(s:string){
  const today=localDate(new Date())
  if(s===today)return 'Hôm nay'
  const d=new Date(s+'T00:00:00Z')
  return d.toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
}
const timeLabel=(s:string)=>timeFormat.format(new Date(s))
function EventRow({event:e,scope,open}:{event:ActivityEvent;scope:'workspace'|'project'|'task';open?:(id:number)=>void}){
  const kind=categoryInfo[e.category]||{label:'Hoạt động',Icon:Activity}
  const Icon=kind.Icon
  const {base}=useSpace()
  const hasDiff=e.field&&e.field!=='DESCRIPTION'&&(e.oldValue!==null||e.newValue!==null)
  const taskUrl=e.projectId?base+'/p/'+e.projectId+'?task='+e.taskId:''
  return <article className="activity-event" data-category={e.category}>
    <span className="activity-marker"><Icon size={17}/></span>
    <div className="activity-content">
      <div className="activity-top">
        <Avatar id={e.actorId} name={e.actorName} size={25}/>
        <div className="activity-sentence"><strong>{e.actorName}</strong> {sentence(e)}{e.subjectName&&<span className="activity-subject"> {e.subjectName}</span>}</div>
        <time dateTime={e.createdAt} title={tooltipFormat.format(new Date(e.createdAt))+' (UTC+7)'}>{timeLabel(e.createdAt)}</time>
      </div>
      {hasDiff&&<div className="activity-diff"><span className="activity-before">{value(e,e.oldValue)}</span><ArrowRight size={14}/><span className="activity-after">{value(e,e.newValue)}</span></div>}
      <div className="activity-meta">
        <span className="activity-category">{kind.label}</span>
        {scope==='workspace'&&e.projectId&&<Link to={base+'/p/'+e.projectId+'?view=activity'} className="activity-link"><FolderKanban size={13}/>{e.projectName||'Dự án #'+e.projectId}</Link>}
        {scope!=='task'&&e.taskId&&(e.taskAvailable?(open?<button type="button" className="activity-link" onClick={()=>open(e.taskId!)}><ArrowUpRight size={12}/>{e.taskTitle||'Công việc #'+e.taskId}</button>:<Link to={taskUrl} className="activity-link">{e.taskTitle||'Công việc #'+e.taskId}<ArrowRight size={12}/></Link>):<span className="activity-deleted">{e.taskTitle||'Công việc #'+e.taskId} · Đã xóa</span>)}
      </div>
    </div>
  </article>
}
function Feed({path,scope,open,compact=false,workspaceAdmin=true}:{path:string;scope:'workspace'|'project'|'task';open?:(id:number)=>void;compact?:boolean;workspaceAdmin?:boolean}){
  const [category,setCategory]=useState(''),[search,setSearch]=useState(''),[term,setTerm]=useState('')
  const [from,setFrom]=useState(''),[to,setTo]=useState(''),[cursors,setCursors]=useState<number[]>([])
  const invalid=!!from&&!!to&&from>to
  const params=new URLSearchParams({size:compact?'15':'30'})
  if(category)params.set('category',category)
  if(term)params.set('q',term)
  if(from)params.set('from',from)
  if(to)params.set('to',to)
  if(cursors.length)params.set('beforeId',String(cursors.at(-1)))
  const {data,error,refetch,isFetching}=useData<Page>(path+'?'+params,!invalid)
  useEffect(()=>{if(search.trim()===term)return;const timer=setTimeout(()=>{setTerm(search.trim());setCursors([])},250);return()=>clearTimeout(timer)},[search,term])
  const allowed=Object.keys(categoryInfo).filter(c=>scope==='task'?['TASK','COMMENT','FILE'].includes(c):scope==='project'||!workspaceAdmin? !['WORKSPACE','INVITATION'].includes(c):true) as Category[]
  function reset(){setCategory('');setSearch('');setTerm('');setFrom('');setTo('');setCursors([])}
  const groups=new Map<string,ActivityEvent[]>()
  for(const e of data?.items||[]){const d=localDate(e.createdAt);const group=groups.get(d)||[];group.push(e);groups.set(d,group)}
  return <section className={'activity-feed '+(!compact?'glass activity-panel':'activity-compact')} aria-label="Nhật ký hoạt động">
    <header className="activity-header"><div><h2><History size={20}/> {compact?'Lịch sử công việc':'Nhật ký hoạt động'}</h2><small>{scope==='task'?'Các thay đổi của công việc này':scope==='project'?'Thay đổi công việc, thành viên và tài liệu trong dự án':'Các hoạt động trong phạm vi bạn có quyền xem'}</small></div>
      <div className="row"><button type="button" className="icon" title="Làm mới lịch sử" aria-label="Làm mới lịch sử" disabled={isFetching||invalid} onClick={()=>void refetch()}><RefreshCw size={16} className={isFetching?'spin':''}/></button></div>
    </header>
    <div className="activity-filters">
      <label className="q glass activity-search"><Search size={16}/><input aria-label="Tìm hoạt động" placeholder="Tìm người, công việc, thay đổi…" type="search" value={search} onChange={e=>setSearch(e.target.value)} maxLength={180}/></label>
      <select aria-label="Loại hoạt động" value={category} onChange={e=>{setCategory(e.target.value);setCursors([])}}><option value="">Mọi hoạt động</option>{allowed.map(c=><option key={c} value={c}>{categoryInfo[c].label}</option>)}</select>
      {!compact&&<div className="activity-dates"><label><span>Từ ngày (UTC+7)</span><input type="date" aria-label="Từ ngày" value={from} onChange={e=>{setFrom(e.target.value);setCursors([])}}/></label><label><span>Đến ngày (UTC+7)</span><input type="date" aria-label="Đến ngày" value={to} onChange={e=>{setTo(e.target.value);setCursors([])}}/></label></div>}
      {(category||search||from||to)&&<button type="button" className="link" onClick={reset}>Xóa lọc</button>}
    </div>
    {invalid?<p className="problem">Ngày kết thúc phải từ ngày bắt đầu trở đi.</p>:error?<Problem error={error} retry={refetch}/>:!data?<Loading/>:!data.items.length?<div className="activity-empty"><Clock3 size={28}/><b>{category||term||from||to?'Không tìm thấy hoạt động':'Chưa có hoạt động'}</b><small>{category||term||from||to?'Thử thay đổi bộ lọc.':'Nhật ký ghi nhận thay đổi từ khi chức năng được bật.'}</small></div>:<div className="activity-timeline">
      {[...groups].map(([day,events])=><section className="activity-day" key={day}><h3><CalendarDays size={15}/> {dayLabel(day)} <small>{day}</small></h3>{events.map(e=><EventRow key={e.id} event={e} scope={scope} open={open}/>)}</section>)}
    </div>}
    <footer className="activity-footer"><small><Clock3 size={13}/> Giờ Việt Nam (UTC+7) · Chỉ đọc</small><div className="row">
      {cursors.length>0&&<button type="button" className="soft" onClick={()=>setCursors([])}>Mới nhất</button>}
      {cursors.length>0&&<button type="button" className="icon" aria-label="Trang hoạt động trước" onClick={()=>setCursors(cursors.slice(0,-1))}><ChevronLeft size={16}/></button>}
      {data?.nextBeforeId&&!invalid&&!error&&<button type="button" className="soft" disabled={search.trim()!==term||isFetching} onClick={()=>setCursors([...cursors,data.nextBeforeId!])}>Cũ hơn <ChevronRight size={15}/></button>}
    </div></footer>
  </section>
}
export function WorkspaceActivity(){
  const {w}=useSpace()
  return <div className="activity-page"><div className="heading"><div><h1>Hoạt động</h1><p>Theo dõi những thay đổi trong không gian làm việc.</p></div></div><Feed path={'/workspaces/'+w.id+'/activity'} scope="workspace" workspaceAdmin={w.myRole!=='MEMBER'}/></div>
}
export function ProjectActivity({projectId,open}:{projectId:number;open:(id:number)=>void}){
  return <Feed path={'/projects/'+projectId+'/activity'} scope="project" open={open}/>
}
export function TaskActivity({taskId}:{taskId:number}){
  const [expanded,setExpanded]=useState(false)
  return <section className="task-activity-section"><button type="button" className="task-activity-toggle soft" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><History size={17}/> Lịch sử hoạt động <span className="grow"/><ChevronDown size={17} className={expanded?'activity-open':''}/></button>
    {expanded&&<Feed path={'/tasks/'+taskId+'/activity'} scope="task" compact/>}
  </section>
}
