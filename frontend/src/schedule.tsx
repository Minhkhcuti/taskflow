import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays, CalendarClock, ChevronLeft, ChevronRight, Plus, Clock3, ArrowRight, CalendarX, CircleCheck, CalendarRange } from 'lucide-react'
import { type Task, type Member, states, byId } from './model'
import { Avatar, Dot, PriorityTag, State, Pager } from './ui'
import { currentDay, validDay, addDays, addMonths, dayDistance, weekStart, days, period, periodTitle, fmt, shortDay, spanOf, intersects, type CalendarMode, type ScheduleView } from './schedule-dates'
import { DependencyBadge, usePlanning } from './planning'
import './schedule.css'

type Props = {
  view:ScheduleView
  tasks:Task[]
  members:Member[]
  day:string
  mode:CalendarMode
  ganttWeeks:number
  changeMode:(mode:CalendarMode)=>void
  changeWeeks:(weeks:number)=>void
  changeDay:(day:string)=>void
  open:(id:number)=>void
  create?:(day:string)=>void
}
type Scheduled = {task:Task;span:{start:string;end:string}}
const compare = (a:Scheduled,b:Scheduled) => a.span.start.localeCompare(b.span.start)||a.span.end.localeCompare(b.span.end)||a.task.id-b.task.id
const statusClass = (t:Task) => 'schedule-status-'+t.status
const dateLabel=(t:Task)=> t.startDate && t.dueDate ? (t.startDate===t.dueDate?shortDay(t.startDate):shortDay(t.startDate)+' → '+shortDay(t.dueDate)) : t.dueDate ? 'Hạn '+shortDay(t.dueDate) : t.startDate?'Bắt đầu '+shortDay(t.startDate):'Chưa đặt ngày'

function TaskRow({task:t,members,open}:{task:Task;members:Member[];open:(id:number)=>void}) {
  const name=byId(members,t.assigneeId)
  return <button type="button" className="schedule-task-row" onClick={()=>open(t.id)} aria-label={'Mở '+t.title}>
    <span className={'schedule-task-mark '+statusClass(t)}><Dot status={t.status}/></span>
    <span className="schedule-task-info"><strong>{t.title}</strong><small>{dateLabel(t)}</small><DependencyBadge id={t.id}/></span>
    <PriorityTag t={t}/>
    <span className="schedule-row-state"><State value={t.status}/></span>
    <Avatar revision={members.find(m=>m.userId===t.assigneeId)?.avatarRevision} id={t.assigneeId} name={name} size={29}/>
    <ChevronRight size={15}/>
  </button>
}
function EmptySchedule({text}:{text:string}) {
  return <div className="schedule-empty"><CalendarX size={23}/><p>{text}</p></div>
}
// Bound the number of rendered task rows; never silently truncate a busy schedule.
function PagedRows<T>({items,render}:{items:T[];render:(page:T[])=>ReactNode}) {
  const [page,setPage]=useState(0), size=40
  const total=Math.max(1,Math.ceil(items.length/size)), active=Math.min(page,total-1)
  return <>{render(items.slice(active*size,(active+1)*size))}{total>1&&<div className="schedule-pagination"><small>{active*size+1}–{Math.min(items.length,(active+1)*size)} / {items.length} công việc</small><Pager page={active} total={total} go={setPage}/></div>}</>
}
function DayAgenda({date,rows,members,open,create}:{date:string;rows:Scheduled[];members:Member[];open:(id:number)=>void;create?:Props['create']}) {
  return <section className="schedule-agenda" aria-label="Công việc ngày đã chọn">
    <header className="schedule-section-heading"><div><strong>{fmt(date,{weekday:'long',day:'numeric',month:'long'})}</strong><small>{rows.length} công việc trong ngày</small></div>{create&&<button type="button" className="soft" onClick={()=>create(date)}><Plus size={16}/> Thêm việc</button>}</header>
    {rows.length?<PagedRows key={date} items={rows} render={page=>page.map(({task})=><TaskRow key={task.id} task={task} members={members} open={open}/>)}/>:<EmptySchedule text="Không có công việc được lên lịch trong ngày này."/>}
  </section>
}
function CalendarGrid({start,end,month,day,rows,select,open,create}:{start:string;end:string;month:boolean;day:string;rows:Scheduled[];select:(day:string)=>void;open:(id:number)=>void;create?:Props['create']}) {
  const gridStart=weekStart(start), gridEnd=addDays(weekStart(end),6)
  const allDays=days(gridStart,gridEnd)
  const now=currentDay()
  return <div className="schedule-calendar-scroll">
    <div className={'schedule-calendar '+(!month?'schedule-week':'')}>
      {['T2','T3','T4','T5','T6','T7','CN'].map((v,i)=><div key={v} className={'schedule-weekday '+(i>4?'weekend':'')}>{v}</div>)}
      {allDays.map(d=>{
        const onDay=rows.filter(x=>intersects(x.span,d,d))
        const extra=Math.max(0,onDay.length-3)
        return <div key={d} className="schedule-day" data-selected={d===day} data-outside={d<start||d>end} data-today={d===now}>
          <div className="schedule-day-top">
            <button type="button" className="schedule-day-number" aria-label={'Chọn ngày '+d} aria-pressed={d===day} onClick={()=>select(d)}>{Number(d.slice(8,10))}</button>
            {create&&<button type="button" className="schedule-day-add icon mini" aria-label={'Tạo công việc ngày '+d} title="Tạo công việc" onClick={()=>create(d)}><Plus size={14}/></button>}
          </div>
          <div className="schedule-day-events">
            {onDay.slice(0,3).map(({task:t,span})=><button type="button" key={t.id} className={'schedule-event '+statusClass(t)} title={t.title+' · '+dateLabel(t)} onClick={()=>open(t.id)} aria-label={'Mở '+t.title+' ngày '+d}>
              <span className="schedule-event-dot"/><span>{t.title}</span>{t.dueDate===d&&<Clock3 size={11}/>}
              {span.start===span.end&&t.status==='DONE'&&<CircleCheck size={11}/>}
            </button>)}
            {!!extra&&<button type="button" className="schedule-more" onClick={()=>select(d)}>+{extra} công việc</button>}
          </div>
        </div>
      })}
    </div>
  </div>
}
function Timeline({rows,start,end,members,open}:{rows:Scheduled[];start:string;end:string;members:Member[];open:Props['open']}) {
  const group=new Map<string,Scheduled[]>()
  for(const row of rows){
    const d=row.span.start<start?start:row.span.start
    group.set(d,[...(group.get(d)||[]),row])
  }
  return <div className="schedule-timeline">
    {!group.size&&<EmptySchedule text="Không có công việc giao với khoảng thời gian này."/>}
    {[...group].map(([d,tasks])=><section className="schedule-timeline-group" key={d}>
      <div className="schedule-timeline-date"><b>{Number(d.slice(8,10))}</b><span>{fmt(d,{month:'short'})}</span></div>
      <div className="schedule-timeline-items">
        <header><strong>{fmt(d,{weekday:'long',day:'numeric',month:'long'})}</strong><small>{tasks.length} công việc{tasks.some(x=>x.span.start<start)?' · Có việc bắt đầu trước kỳ':''}</small></header>
        {tasks.map(({task})=><TaskRow key={task.id} task={task} members={members} open={open}/>)}
      </div>
    </section>)}
    {!!group.size&&<small className="schedule-footnote">Hiển thị công việc giao với {shortDay(start)} – {shortDay(end)}; mỗi công việc chỉ xuất hiện một lần.</small>}
  </div>
}
function Gantt({rows,start,end,members,open}:{rows:Scheduled[];start:string;end:string;members:Member[];open:Props['open']}) {
  const dates=days(start,end), count=dates.length, now=currentDay()
  const style={'--schedule-days':count} as CSSProperties
  const {index}=usePlanning()
  const [showLinks,setShowLinks]=useState(true)
  const rowIndex=new Map(rows.map((r,i)=>[r.task.id,{...r,i}]))
  const edges=index?.data.dependencies.filter(e=>rowIndex.has(e.taskId)&&rowIndex.has(e.predecessorId))||[]
  const markers=new Map<string,string[]>()
  for(const m of index?.data.milestones||[]){if(m.dueDate>=start&&m.dueDate<=end){if(!markers.has(m.dueDate))markers.set(m.dueDate,[]);markers.get(m.dueDate)!.push(m.title)}}
  return <><div className="plan-gantt-tools"><span><i className="plan-diamond"/> Cột mốc</span><span><i className="plan-edge-sample"/> Quan hệ tiên quyết</span><label><input type="checkbox" checked={showLinks} onChange={e=>setShowLinks(e.target.checked)}/> Hiện liên kết ({edges.length})</label></div> <div className="schedule-gantt-scroll" tabIndex={0} aria-label="Biểu đồ Gantt, cuộn ngang để xem">
    <div className="schedule-gantt" style={style}>
      <div className="schedule-gantt-head schedule-gantt-row">
        <span className="schedule-gantt-name"><strong>Công việc</strong><small>{rows.length} hàng</small></span>
        <div className="schedule-gantt-dates">{dates.map(d=><span key={d} data-today={d===now} title={d}><small>{fmt(d,{weekday:'short'})}</small><b>{Number(d.slice(8,10))}{d===start||d.endsWith('-01')?'/'+Number(d.slice(5,7)):''}</b>{markers.has(d)&&<i className="plan-diamond" aria-label={'Cột mốc: '+markers.get(d)!.join(', ')} title={markers.get(d)!.join(' · ')}/>}</span>)}</div>
      </div>
      {rows.map(({task:t,span})=>{
        const clippedStart=span.start<start?start:span.start,clippedEnd=span.end>end?end:span.end
        const first=dayDistance(start,clippedStart)+1,last=dayDistance(start,clippedEnd)+2
        const name=byId(members,t.assigneeId)
        return <div className="schedule-gantt-row plan-gantt-task" key={t.id}>
          <button type="button" className="schedule-gantt-name" onClick={()=>open(t.id)} aria-label={'Mở '+t.title}>
            <Dot status={t.status}/><span><strong>{t.title}</strong><small>{name||'Chưa giao'} · {dateLabel(t)}</small>{index?.blocked.has(t.id)&&<small className="plan-gantt-blocked">Bị chặn</small>}</span><ChevronRight size={14}/>
          </button>
          <div className="schedule-gantt-track">
            {dates.map((d,i)=><span className="schedule-gantt-cell" key={d} style={{gridColumn:i+1}} data-today={d===now}/>)}
            <button type="button" className={'schedule-gantt-bar '+statusClass(t)} style={{gridColumn:first+' / '+last}} onClick={()=>open(t.id)} title={t.title+' · '+dateLabel(t)} aria-label={'Mở lịch '+t.title} data-single={!t.startDate||!t.dueDate} data-indefinite-start={!t.startDate} data-indefinite-end={!t.dueDate}>
              <span>{span.start<start?'‹ ':''}{t.title}{span.end>end?' ›':''}</span>
            </button>
          </div>
        </div>
      })}
      {showLinks&&edges.length>0&&<svg className="plan-gantt-arrows" aria-hidden="true" viewBox={'0 0 '+(count*40)+' '+(rows.length*55)} preserveAspectRatio="none" style={{height:rows.length*55}}>
        <defs><marker id="plan-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L7 3.5 L0 7 Z" fill="context-stroke"/></marker></defs>
        {edges.map(e=>{const p=rowIndex.get(e.predecessorId)!,t=rowIndex.get(e.taskId)!,x1=Math.min(count*40-3,(dayDistance(start,p.span.end>end?end:p.span.end)+1)*40-3),x2=Math.max(3,dayDistance(start,t.span.start<start?start:t.span.start)*40+3),y1=p.i*55+27.5,y2=t.i*55+27.5,bend=Math.min(count*40-1,x1+10),tail=Math.max(1,x2-10),mid=y2+(y1<y2?-20:20);return <path key={e.taskId+':'+e.predecessorId} className={p.task.status==='DONE'?'plan-arrow-ready':'plan-arrow-wait'} vectorEffect="non-scaling-stroke" markerEnd="url(#plan-arrow)" d={x2>x1+20?'M'+x1+' '+y1+' H'+((x1+x2)/2)+' V'+y2+' H'+x2:'M'+x1+' '+y1+' H'+bend+' V'+mid+' H'+tail+' V'+y2+' H'+x2}/>})}
      </svg>}
      {!rows.length&&<EmptySchedule text="Chưa có công việc trong khoảng này."/>}
    </div>
  </div></>
}
export function Schedule({view,tasks,members,day,mode,ganttWeeks,changeMode,changeWeeks,changeDay,open,create}:Props) {
  const [showUnscheduled,setShowUnscheduled]=useState(false)
  const safeDay=validDay(day)?day:currentDay()
  const now=currentDay()
  const {scheduled,undated}=useMemo(()=>{
    const scheduled:Scheduled[]=[],undated:Task[]=[]
    for(const task of tasks){const span=spanOf(task);if(span)scheduled.push({task,span});else undated.push(task)}
    scheduled.sort(compare)
    return {scheduled,undated}
  },[tasks])
  const activeMode=view==='timeline'&&mode==='day'?'week':mode
  const range=view==='gantt'?{start:weekStart(safeDay),end:addDays(weekStart(safeDay),ganttWeeks*7-1)}:period(safeDay,activeMode)
  const rows=scheduled.filter(x=>intersects(x.span,range.start,range.end))
  const dayRows=scheduled.filter(x=>intersects(x.span,safeDay,safeDay))
  const overdue=scheduled.filter(({task})=>task.status!=='DONE'&&task.dueDate&&task.dueDate<now).length
  const dueToday=scheduled.filter(({task})=>task.status!=='DONE'&&task.dueDate===now).length
  function navigate(direction:number) {
    if(view==='gantt')changeDay(addDays(safeDay,direction*ganttWeeks*7))
    else changeDay(activeMode==='month'?addMonths(safeDay,direction):addDays(safeDay,direction*(activeMode==='week'?7:1)))
  }
  return <section className="schedule-view">
    <div className="schedule-summary">
      <div><CalendarRange size={19}/><span><small>Đã lên lịch</small><strong>{scheduled.length}</strong></span></div>
      <div><Clock3 size={19}/><span><small>Đến hạn hôm nay</small><strong>{dueToday}</strong></span></div>
      <div data-warning={overdue>0}><CalendarClock size={19}/><span><small>Quá hạn</small><strong>{overdue}</strong></span></div>
      <div><CalendarX size={19}/><span><small>Chưa đặt ngày</small><strong>{undated.length}</strong></span></div>
    </div>
    <div className="schedule-panel glass">
      <header className="schedule-toolbar">
        <div className="schedule-period">
          <button type="button" className="icon" aria-label="Khoảng trước" onClick={()=>navigate(-1)}><ChevronLeft/></button>
          <div><strong>{periodTitle(range.start,range.end,view==='gantt'?'week':activeMode)}</strong><small>{rows.length} công việc trong khoảng</small></div>
          <button type="button" className="icon" aria-label="Khoảng sau" onClick={()=>navigate(1)}><ChevronRight/></button>
          <button type="button" className="soft" onClick={()=>changeDay(now)}>Hôm nay</button>
        </div>
        <div className="schedule-controls">
          <label className="schedule-jump"><span>Đến ngày</span><input type="date" aria-label="Đến ngày" value={safeDay} onChange={e=>{if(validDay(e.target.value))changeDay(e.target.value)}}/></label>
          {view==='gantt'?<div className="segments glass">{[2,4].map(n=><button type="button" key={n} aria-pressed={ganttWeeks===n} onClick={()=>changeWeeks(n)}>{n} tuần</button>)}</div>:
            <div className="segments glass">{(view==='calendar'?['day','week','month']:['week','month']).map(m=><button type="button" key={m} aria-pressed={activeMode===m} onClick={()=>changeMode(m as CalendarMode)}>{{day:'Ngày',week:'Tuần',month:'Tháng'}[m]}</button>)}</div>}
        </div>
      </header>
      {view==='calendar'&&<>
        {activeMode!=='day'&&<CalendarGrid start={range.start} end={range.end} month={activeMode==='month'} day={safeDay} rows={scheduled} select={changeDay} open={open} create={create}/>}
        <DayAgenda date={safeDay} rows={dayRows} members={members} open={open} create={create}/>
      </>}
      {view==='timeline'&&<PagedRows key={view+range.start+range.end} items={rows} render={page=><Timeline rows={page} start={range.start} end={range.end} members={members} open={open}/>}/>}
      {view==='gantt'&&<><PagedRows key={view+range.start+range.end} items={rows} render={page=><Gantt rows={page} start={range.start} end={range.end} members={members} open={open}/>}/><p className="schedule-gantt-note">Thanh nét đứt: chỉ có một mốc ngày. Mũi tên chỉ nối những công việc trên trang và trong khoảng đang xem; các liên kết khác có trong Cột mốc.</p></>}
      <div className="schedule-legend">{Object.entries(states).map(([status,label])=><span className={'schedule-legend-item schedule-status-'+status} key={status}><i/>{label}</span>)}</div>
    </div>
    <section className="schedule-unscheduled glass">
      <header><div><CalendarDays size={19}/><strong>Chưa lên lịch</strong><span>{undated.length}</span></div><button type="button" className="soft" aria-expanded={showUnscheduled} onClick={()=>setShowUnscheduled(!showUnscheduled)}>{showUnscheduled?'Thu gọn':'Xem danh sách'} <ArrowRight size={15}/></button></header>
      {showUnscheduled&&(undated.length?<PagedRows items={undated} render={page=>page.map(task=><TaskRow key={task.id} task={task} members={members} open={open}/>)}/>:<EmptySchedule text="Tất cả công việc đã có ít nhất một mốc ngày."/>)}
    </section>
  </section>
}
