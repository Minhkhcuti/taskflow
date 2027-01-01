import { createContext, useContext, useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Flag, GitFork, Link2, LockKeyhole, Pencil, Plus, Trash2, Unlink } from 'lucide-react'
import { api, cache } from './api'
import { states, type Status } from './model'
import { Loading, Problem, useAction, Modal } from './ui'
import { validDay, shortDay } from './schedule-dates'
import './planning.css'

export type PlanNode={id:number;title:string;status:Status;startDate:string|null;dueDate:string|null;milestoneId:number|null}
export type Edge={taskId:number;predecessorId:number}
export type Milestone={id:number;title:string;description:string;dueDate:string;version:number}
export type Plan={tasks:PlanNode[];dependencies:Edge[];milestones:Milestone[];canManage:boolean;today:string}
export type PlanIndex={data:Plan;nodes:Map<number,PlanNode>;incoming:Map<number,Edge[]>;outgoing:Map<number,Edge[]>;blocked:Set<number>;warnings:Set<number>;groups:Map<number,PlanNode[]>;milestones:Map<number,Milestone>}
export const PlanningContext=createContext<{index?:PlanIndex;error?:unknown;retry:()=>void}>({retry:()=>{}})
export const usePlanning=()=>useContext(PlanningContext)
export const planningPath=(pid:number)=>'/projects/'+pid+'/planning'
export function usePlanIndex(plan?:Plan){
  return useMemo<PlanIndex|undefined>(()=>{
    if(!plan)return
    const nodes=new Map(plan.tasks.map(t=>[t.id,t])),incoming=new Map<number,Edge[]>(),outgoing=new Map<number,Edge[]>(),blocked=new Set<number>(),warnings=new Set<number>(),groups=new Map<number,PlanNode[]>()
    for(const e of plan.dependencies){
      const p=nodes.get(e.predecessorId),t=nodes.get(e.taskId)
      if(!p||!t)continue
      if(!incoming.has(t.id))incoming.set(t.id,[]);incoming.get(t.id)!.push(e)
      if(!outgoing.has(p.id))outgoing.set(p.id,[]);outgoing.get(p.id)!.push(e)
      if(p.status!=='DONE')blocked.add(t.id)
      if(p.dueDate&&t.startDate&&p.dueDate>t.startDate)warnings.add(t.id)
    }
    for(const t of plan.tasks)if(t.milestoneId!==null){if(!groups.has(t.milestoneId))groups.set(t.milestoneId,[]);groups.get(t.milestoneId)!.push(t)}
    return {data:plan,nodes,incoming,outgoing,blocked,warnings,groups,milestones:new Map(plan.milestones.map(m=>[m.id,m]))}
  },[plan])
}
export async function refreshPlanning(pid:number){
  await cache.invalidateQueries({predicate:q=>{const key=String(q.queryKey[0]);return key===planningPath(pid)||key.startsWith('/projects/'+pid+'/activity')||key.includes('/activity?')}})
}
export function DependencyBadge({id}:{id:number}){
  const {index}=usePlanning()
  if(!index)return null
  const t=index.nodes.get(id),milestone=t?.milestoneId==null?null:index.milestones.get(t.milestoneId),waiting=index.blocked.has(id),warning=index.warnings.has(id),linked=index.incoming.has(id)||index.outgoing.has(id)
  if(!linked&&!milestone)return null
  return <span className="plan-badges">{waiting?<span className="plan-badge blocked" title="Công việc có điều kiện tiên quyết chưa hoàn thành"><LockKeyhole size={12}/> Bị chặn</span>:linked?<span className="plan-badge ready"><Link2 size={12}/> Phụ thuộc</span>:null}{warning&&<span className="plan-badge warning" title="Hạn việc trước muộn hơn ngày bắt đầu việc sau"><CircleAlert size={12}/> Xung đột lịch</span>}{milestone&&<span className="plan-badge milestone" title={milestone.title}><Flag size={12}/><span>{milestone.title}</span></span>}</span>
}
function TaskLink({task,open}:{task:PlanNode;open:(id:number)=>void}){
  return <button type="button" className="plan-task-link" onClick={()=>open(task.id)}><span>#{task.id}</span><b>{task.title}</b><ChevronRight size={14}/></button>
}
export function TaskPlanningPanel({pid,tid,locked,open}:{pid:number;tid:number;locked:boolean;open:(id:number)=>void}){
  const {index,error,retry}=usePlanning(),action=useAction()
  const [query,setQuery]=useState(''),[chosen,setChosen]=useState(''),[remove,setRemove]=useState<number|null>(null),[adding,setAdding]=useState(false)
  const node=index?.nodes.get(tid),incoming=index?.incoming.get(tid)||[],outgoing=index?.outgoing.get(tid)||[]
  const existing=new Set(incoming.map(e=>e.predecessorId))
  const choices=(index?.data.tasks||[]).filter(t=>t.id!==tid&&!existing.has(t.id)&&(t.title.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))||String(t.id).includes(query))).slice(0,50)
  const mutate=(path:string,method:string,body?:unknown,done?:()=>void)=>void action.run(async()=>{await api(path,method,body);done?.();await refreshPlanning(pid)})
  return <section className="plan-task-panel" aria-label="Phụ thuộc và cột mốc">
    <div className="plan-panel-head"><h3><GitFork size={18}/> Phụ thuộc & cột mốc</h3><DependencyBadge id={tid}/></div>
    {error?<Problem error={error} retry={retry}/>:!index?<Loading/>:!node?<p className="plan-muted">Công việc không còn trong kế hoạch.</p>:<>
      {index.blocked.has(tid)&&<div className="plan-waiting"><LockKeyhole size={18}/><div><b>Đang chờ công việc tiên quyết</b><p>Hoàn thành các việc cần thiết trước khi chuyển sang thực hiện, kiểm duyệt hoặc hoàn tất.</p></div></div>}
      {index.warnings.has(tid)&&<div className="plan-waiting warning"><CircleAlert size={18}/><div><b>Lịch đang xung đột</b><p>Ít nhất một việc tiên quyết có hạn muộn hơn ngày bắt đầu công việc này.</p></div></div>}
      <div className="plan-panel-head"><h4>Cần hoàn thành trước <small>{incoming.length}</small></h4>{!locked&&<button type="button" className="soft" onClick={()=>setAdding(v=>!v)}><Plus size={15}/> Thêm phụ thuộc</button>}</div>
      {adding&&!locked&&<form className="plan-inline-form" onSubmit={e=>{e.preventDefault();if(chosen)mutate('/tasks/'+tid+'/dependencies/'+chosen,'PUT',undefined,()=>{setAdding(false);setChosen('');setQuery('')})}}><label>Tìm việc tiên quyết<input value={query} onChange={e=>{setQuery(e.target.value);setChosen('')}} placeholder="Tên hoặc mã công việc"/></label><label>Việc tiên quyết<select aria-label="Việc tiên quyết" required value={chosen} onChange={e=>setChosen(e.target.value)}><option value="">Chọn một công việc</option>{choices.map(t=><option key={t.id} value={t.id}>#{t.id} · {t.title} ({states[t.status]})</option>)}</select></label><div className="row"><button className="primary" disabled={!chosen||action.busy}>Thêm liên kết</button><button type="button" className="soft" onClick={()=>setAdding(false)}>Hủy</button></div><small className="plan-muted">Tìm kiếm để thu hẹp tối đa 50 kết quả. Backend kiểm tra vòng lặp.</small></form>}
      {!incoming.length?<p className="plan-muted">Không có việc tiên quyết.</p>:<div className="plan-link-list">{incoming.map(e=>{const p=index.nodes.get(e.predecessorId)!;return <div key={p.id} className="plan-link-row"><span className={p.status==='DONE'?'plan-done-icon':'plan-wait-icon'}>{p.status==='DONE'?<CheckCircle2 size={18}/>:<LockKeyhole size={16}/>}</span><TaskLink task={p} open={open}/><small>{states[p.status]}</small>{!locked&&<button type="button" className="icon mini" aria-label={'Gỡ phụ thuộc '+p.title} onClick={()=>setRemove(p.id)}><Unlink size={15}/></button>}{remove===p.id&&!locked&&<div className="plan-confirm">Gỡ liên kết này? <button className="soft" disabled={action.busy} onClick={()=>mutate('/tasks/'+tid+'/dependencies/'+p.id,'DELETE',undefined,()=>setRemove(null))}>Gỡ</button><button className="link" onClick={()=>setRemove(null)}>Hủy</button></div>}</div>})}</div>}
      <h4>Việc phụ thuộc vào công việc này <small>{outgoing.length}</small></h4>
      {!outgoing.length?<p className="plan-muted">Chưa có việc kế tiếp.</p>:<div className="plan-link-list">{outgoing.map(e=>{const t=index.nodes.get(e.taskId)!;return <div className="plan-link-row" key={t.id}><ArrowRight size={16}/><TaskLink task={t} open={open}/><small>{states[t.status]}</small></div>})}</div>}
      <label>Cột mốc dự án<select aria-label="Cột mốc dự án" disabled={locked||action.busy} value={node.milestoneId??''} onChange={e=>mutate('/tasks/'+tid+'/milestone','PUT',{expectedId:node.milestoneId,milestoneId:e.target.value?Number(e.target.value):null})}><option value="">Chưa gắn cột mốc</option>{index.data.milestones.map(m=><option key={m.id} value={m.id}>{m.title} · {shortDay(m.dueDate)}</option>)}</select></label>
      {action.problem}
    </>}
  </section>
}
function milestoneStatus(m:Milestone,rows:PlanNode[],today:string){
  const done=rows.filter(t=>t.status==='DONE').length,complete=rows.length>0&&done===rows.length
  return {done,total:rows.length,complete,late:!complete&&m.dueDate<today,percent:rows.length?Math.round(done/rows.length*100):0}
}
function MilestoneEditor({pid,m,today,close}:{pid:number;m?:Milestone;today:string;close:()=>void}){
  const [title,setTitle]=useState(m?.title||''),[description,setDescription]=useState(m?.description||''),[dueDate,setDue]=useState(m?.dueDate||today)
  const a=useAction()
  function submit(e:FormEvent){e.preventDefault();void a.run(async()=>{await api('/projects/'+pid+'/milestones'+(m?'/'+m.id:''),m?'PUT':'POST',{title,description,dueDate,...(m?{version:m.version}:{})});await refreshPlanning(pid);close()})}
  return <Modal title={m?'Sửa cột mốc':'Tạo cột mốc'} close={close}><form onSubmit={submit}><label>Tên cột mốc<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="VD: Ra mắt phiên bản đầu tiên"/></label><label>Hạn cột mốc<input type="date" required value={dueDate} onChange={e=>setDue(e.target.value)}/></label><label>Mô tả<textarea maxLength={500} rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Kết quả cần bàn giao…"/></label>{a.problem}<div className="row"><button className="primary" disabled={a.busy||!title.trim()||!validDay(dueDate)}>{m?'Lưu cột mốc':'Tạo cột mốc'}</button><button type="button" className="soft" onClick={close}>Hủy</button></div></form></Modal>
}
export function ProjectPlanning({pid,open,locked}:{pid:number;open:(id:number)=>void;locked:boolean}){
  const {index,error,retry}=usePlanning(),a=useAction()
  const [editor,setEditor]=useState<Milestone|'new'|null>(null),[removing,setRemoving]=useState<Milestone|null>(null),[expanded,setExpanded]=useState<number|null>(null)
  const [filter,setFilter]=useState('all'),[term,setTerm]=useState(''),[page,setPage]=useState(0),[milestoneFilter,setMilestoneFilter]=useState('all')
  if(error)return <Problem error={error} retry={retry}/>
  if(!index)return <Loading/>
  const {data,nodes,groups,blocked,warnings}=index,canManage=data.canManage&&!locked
  const stats=data.milestones.map(m=>({...m,...milestoneStatus(m,groups.get(m.id)||[],data.today)}))
  const visible=stats.filter(m=>milestoneFilter==='all'||(milestoneFilter==='done'?m.complete:milestoneFilter==='late'?m.late:!m.complete&&!m.late))
  const links=data.dependencies.filter(e=>{const p=nodes.get(e.predecessorId),t=nodes.get(e.taskId);if(!p||!t)return false;return (filter==='all'||(filter==='blocked'?p.status!=='DONE':!!p.dueDate&&!!t.startDate&&p.dueDate>t.startDate))&&(!term||[p.title,t.title,String(p.id),String(t.id)].some(s=>s.toLocaleLowerCase('vi').includes(term.toLocaleLowerCase('vi'))))})
  const activePage=Math.min(page,Math.max(0,Math.ceil(links.length/25)-1))
  return <div className="plan-page">
    <div className="plan-overview"><section className="glass panel"><Flag size={19}/><span>Cột mốc hoàn thành</span><strong>{stats.filter(m=>m.complete).length}<small> / {stats.length}</small></strong></section><section className="glass panel"><GitFork size={19}/><span>Liên kết phụ thuộc</span><strong>{data.dependencies.length}</strong></section><section className="glass panel"><LockKeyhole size={19}/><span>Việc chưa đủ điều kiện</span><strong>{blocked.size}</strong></section><section className="glass panel"><CircleAlert size={19}/><span>Xung đột lịch</span><strong>{warnings.size}</strong></section></div>
    <section className="glass panel plan-milestones"><div className="plan-panel-head"><div><h2>Cột mốc dự án</h2><p>Tiến độ tự cập nhật từ những công việc được gắn cột mốc.</p></div>{canManage&&<button className="primary" onClick={()=>setEditor('new')}><Plus size={17}/> Tạo cột mốc</button>}</div>
      <div className="plan-segments">{[['all','Tất cả'],['open','Đang mở'],['late','Quá hạn'],['done','Hoàn thành']].map(([key,label])=><button key={key} type="button" aria-pressed={milestoneFilter===key} onClick={()=>setMilestoneFilter(key)}>{label}</button>)}</div>
      <div className="plan-milestone-grid">{visible.map(m=><article className="plan-milestone-card" key={m.id}><div className="row"><span className="plan-flag"><Flag size={19}/></span><span className={'plan-state '+(m.complete?'done':m.late?'late':'')}>{m.complete?'Hoàn thành':m.late?'Quá hạn':'Đang mở'}</span><span className="grow"/>{canManage&&<><button className="icon mini" aria-label={'Sửa '+m.title} onClick={()=>setEditor(m)}><Pencil size={15}/></button><button className="icon mini" aria-label={'Xóa '+m.title} onClick={()=>{a.clear();setRemoving(m)}}><Trash2 size={15}/></button></>}</div><h3>{m.title}</h3>{m.description&&<p>{m.description}</p>}<span className="plan-muted"><CalendarDays size={15}/> {m.dueDate.split('-').reverse().join('/')}</span><div className="plan-progress-label"><span>{m.done}/{m.total} công việc</span><b>{m.percent}%</b></div><div className="plan-meter"><i style={{width:m.percent+'%'}}/></div><button className="plan-expand soft" onClick={()=>setExpanded(expanded===m.id?null:m.id)} aria-expanded={expanded===m.id}>{expanded===m.id?'Thu gọn':'Xem công việc'}<ChevronRight size={16}/></button>{expanded===m.id&&<div className="plan-milestone-tasks">{(groups.get(m.id)||[]).map(t=><div key={t.id} className="plan-link-row"><TaskLink task={t} open={open}/><small>{states[t.status]}</small></div>)}{!m.total&&<p className="plan-muted">Gắn cột mốc từ chi tiết công việc.</p>}</div>}</article>)}</div>
      {!visible.length&&<div className="plan-empty"><Flag size={28}/><b>{data.milestones.length?'Không có cột mốc phù hợp':'Chưa có cột mốc'}</b><p>{data.milestones.length?'Thử bộ lọc khác.':'Tạo mốc bàn giao và gắn các công việc để theo dõi tiến độ.'}</p></div>}
    </section>
    <section className="glass panel plan-network"><div className="plan-panel-head"><div><h2>Quan hệ phụ thuộc</h2><p>Việc tiên quyết → Việc kế tiếp. Liên kết được quản lý trong chi tiết công việc.</p></div></div><div className="plan-link-filters"><input type="search" aria-label="Tìm liên kết phụ thuộc" placeholder="Tìm theo tên hoặc mã công việc" value={term} onChange={e=>{setTerm(e.target.value);setPage(0)}}/><select aria-label="Lọc phụ thuộc" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">Tất cả liên kết</option><option value="blocked">Còn bị chặn</option><option value="conflict">Xung đột lịch</option></select></div>
      {links.length?<div className="plan-edge-list">{links.slice(activePage*25,activePage*25+25).map(e=>{const p=nodes.get(e.predecessorId)!,t=nodes.get(e.taskId)!,conflict=!!p.dueDate&&!!t.startDate&&p.dueDate>t.startDate;return <div className="plan-edge" key={p.id+':'+t.id}><div><TaskLink task={p} open={open}/><small>{states[p.status]}</small></div><ArrowRight size={20}/><div><TaskLink task={t} open={open}/><small>{states[t.status]}</small></div><span className={'plan-state '+(p.status==='DONE'?'done':'late')}>{p.status==='DONE'?'Sẵn sàng':'Đang chờ'}</span>{conflict&&<span className="plan-state late">Xung đột lịch</span>}</div>})}</div>:<div className="plan-empty"><Link2 size={28}/><b>Không có liên kết phù hợp</b><p>Mở công việc và thêm việc tiên quyết để lập kế hoạch.</p></div>}
      {links.length>25&&<div className="plan-pages"><button className="soft" disabled={activePage===0} onClick={()=>setPage(activePage-1)}><ChevronLeft size={15}/> Trước</button><small>Trang {activePage+1}/{Math.ceil(links.length/25)}</small><button className="soft" disabled={(activePage+1)*25>=links.length} onClick={()=>setPage(activePage+1)}>Sau <ChevronRight size={15}/></button></div>}
    </section>
    {editor&&canManage&&<MilestoneEditor pid={pid} m={editor==='new'?undefined:editor} today={data.today} close={()=>setEditor(null)}/>}
    {removing&&canManage&&<Modal title="Xóa cột mốc" close={()=>setRemoving(null)}><p>Xóa “{removing.title}”? Công việc vẫn được giữ nguyên, chỉ gỡ liên kết với cột mốc.</p>{a.problem}<div className="row"><button className="primary" disabled={a.busy} onClick={()=>void a.run(async()=>{await api('/projects/'+pid+'/milestones/'+removing.id+'?version='+removing.version,'DELETE');await refreshPlanning(pid);setRemoving(null)})}>Xóa cột mốc</button><button className="soft" onClick={()=>setRemoving(null)}>Hủy</button></div></Modal>}
  </div>
}
