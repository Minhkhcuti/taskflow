import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { BarChart3, CalendarDays, CheckCircle2, ChevronDown, CircleAlert, Download, Filter, ListChecks, RefreshCw, UsersRound, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { query } from './api'
import { useQuery } from '@tanstack/react-query'
import { useSpace } from './context'
import { Avatar, Loading, Problem } from './ui'
import { addDays, shortDay, dayDistance, validDay } from './schedule-dates'
import './reports.css'
import { TimeReportPanel } from './timesheet'

const statuses = [
  {key:'backlog', name:'Ý tưởng',color:'#8a99b4'},
  {key:'todo', name:'Cần làm',color:'#60a5fa'},
  {key:'inProgress', name:'Đang làm',color:'#e7b75b'},
  {key:'inReview', name:'Chờ duyệt',color:'#ae91eb'},
  {key:'done', name:'Hoàn tất',color:'#44bba4'},
] as const
const priorities = [
  {key:'urgent',name:'Khẩn cấp',color:'#f07783'},
  {key:'high',name:'Cao',color:'#e7a45b'},
  {key:'medium',name:'Trung bình',color:'#60a5fa'},
  {key:'low',name:'Thấp',color:'#8a99b4'},
] as const
type Totals = Record<typeof statuses[number]['key']|typeof priorities[number]['key']|'overdue'|'onTime'|'lateDone'|'unknownCompletion'|'subtaskTotal'|'subtaskDone',number>
type Bucket = Totals & {projectId:number;memberId:number}
type Report = {today:string;from:string;to:string;generatedAt:string;projects:{id:number;name:string;status:string;active:boolean}[];
  members:{id:number;name:string}[];buckets:Bucket[];days:{projectId:number;memberId:number;date:string;created:number;completed:number}[]}
type Ranked = {id:number;name:string;totals:Totals}
type RankMode='workload'|'done'|'overdue'
const initialTotals:Totals={backlog:0,todo:0,inProgress:0,inReview:0,done:0,low:0,medium:0,high:0,urgent:0,overdue:0,onTime:0,lateDone:0,unknownCompletion:0,subtaskTotal:0,subtaskDone:0}
const sum=(rows:Totals[])=>rows.reduce((out,row)=>{for(const k of Object.keys(initialTotals) as (keyof Totals)[])out[k]+=row[k];return out},{...initialTotals})
const total=(t:Totals)=>statuses.reduce((n,s)=>n+t[s.key],0)
const open=(t:Totals)=>total(t)-t.done
const percent=(a:number,b:number)=>b?Math.round(100*a/b):0
const fmt=new Intl.NumberFormat('vi-VN')
const vietnamDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const dateTime=(value:string)=>new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}).format(new Date(value))
const memberColors=['#60a5fa','#44bba4','#a88aeb','#e7a45b','#f07783','#57b8d0']
const activeValue=(row:Ranked,mode:RankMode)=>mode==='workload'?open(row.totals):row.totals[mode]

function Count({value,suffix=''}:{value:number;suffix?:string}){
  const [display,setDisplay]=useState(value)
  useEffect(()=>{
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setDisplay(value);return}
    const start=performance.now()
    let frame=0
    const from=display
    function tick(now:number){
      const progress=Math.min(1,(now-start)/360)
      setDisplay(Math.round(from+(value-from)*(1-(1-progress)**3)))
      if(progress<1)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[value])
  return <span aria-label={fmt.format(value)+suffix} className="report-number">{fmt.format(display)}{suffix}</span>
}
function Meter({value,max,color}:{value:number;max:number;color:string}){
  return <div className="report-meter" aria-hidden="true"><span style={{transform:'scaleX('+(max?value/max:0)+')',background:color}}/></div>
}
function StatusChart({totals}:{totals:Totals}){
  const n=total(totals)
  let cursor=0
  const cuts=statuses.slice(0,4).map(s=>(cursor+=n?100*totals[s.key]/n:0))
  const style=Object.fromEntries(cuts.map((cut,i)=>['--report-cut'+(i+1),cut+'%'])) as CSSProperties
  return <section className="glass panel report-panel">
    <div className="report-panel-head"><div><h2>Trạng thái công việc</h2><p>Phân bố hiện tại</p></div><ListChecks size={20}/></div>
    <div className="report-donut-layout"><div className={'report-donut '+(!n?'is-empty':'')} role="img" aria-label={n+' công việc, '+percent(totals.done,n)+'% hoàn thành'} style={style}>
      <div><strong><Count value={percent(totals.done,n)} suffix="%"/></strong><small>Hoàn thành</small></div>
    </div><div className="report-legend">{statuses.map(s=><div key={s.key}><i style={{background:s.color}}/><span>{s.name}</span><b>{fmt.format(totals[s.key])}</b></div>)}</div></div>
  </section>
}
function Rankings({rows,mode,onMode}:{rows:Ranked[];mode:RankMode;onMode:(m:RankMode)=>void}){
  const ranked=[...rows].sort((a,b)=>activeValue(b,mode)-activeValue(a,mode)||a.name.localeCompare(b.name,'vi')||a.id-b.id)
  const top=ranked.slice(0,10),max=Math.max(1,...top.map(r=>activeValue(r,mode)))
  const label=mode==='workload'?'Việc chưa xong':mode==='done'?'Đã hoàn thành':'Việc quá hạn'
  return <section className="glass panel report-panel report-rank-panel">
    <div className="report-panel-head"><div><h2>Khối lượng theo thành viên</h2><p>{label} · tự sắp xếp khi đổi bộ lọc</p></div><UsersRound size={20}/></div>
    <div className="report-segment" role="group" aria-label="Chỉ số xếp hạng">{([['workload','Chưa xong'],['done','Hoàn thành'],['overdue','Quá hạn']] as const).map(([id,name])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>onMode(id)}>{name}</button>)}</div>
    {!top.length?<p className="report-empty">Chọn thành viên để so sánh.</p>:<div className="report-ranks" style={{height:top.length*51}} aria-label="Biểu đồ xếp hạng">
      {[...top].sort((a,b)=>a.id-b.id).map(row=>{
        const index=top.findIndex(r=>r.id===row.id),value=activeValue(row,mode)
        return <div key={row.id} className="report-rank-row" data-member={row.id} data-rank={index+1} style={{transform:'translateY('+index*51+'px)'}}>
          <div className="report-rank-name">{row.id?<Avatar id={row.id} name={row.name} size={28}/>:<span className="report-unassigned"><UsersRound size={15}/></span>}<span title={row.name}>{row.name}</span></div>
          <Meter value={value} max={max} color={mode==='overdue'?'#f07783':mode==='done'?'#44bba4':row.id?memberColors[row.id%memberColors.length]:'#8a99b4'}/>
          <b><Count value={value}/></b>
        </div>
      })}
    </div>}
    {ranked.length>10&&<small className="report-muted">Hiện 10/{ranked.length} thành viên · xem đầy đủ ở bảng bên dưới.</small>}
  </section>
}
function Trend({days,from,to}:{days:Report['days'];from:string;to:string}){
  const length=dayDistance(from,to)+1,step=length>35?7:1
  const points=Array.from({length:Math.ceil(length/step)},(_,i)=>({start:addDays(from,i*step),end:addDays(from,Math.min(length-1,(i+1)*step-1)),created:0,completed:0}))
  for(const item of days){const i=Math.floor(dayDistance(from,item.date)/step);if(points[i]){points[i].created+=item.created;points[i].completed+=item.completed}}
  const max=Math.max(1,...points.flatMap(p=>[p.created,p.completed]))
  const [focused,setFocused]=useState<string>()
  const current=points.find(p=>p.start===focused)
  const legend=(p:typeof points[number])=>shortDay(p.start)+(p.end!==p.start?'–'+shortDay(p.end):'')
  return <section className="glass panel report-panel report-trend-panel">
    <div className="report-panel-head"><div><h2>Nhịp độ công việc</h2><p>{step===7?'Theo nhóm 7 ngày':'Theo ngày'} · {shortDay(from)} – {shortDay(to)}</p></div><BarChart3 size={20}/></div>
    <div className="report-trend-meta"><div className="report-trend-stat"><i style={{background:'#60a5fa'}}/><span>Việc được tạo</span><strong><Count value={points.reduce((n,p)=>n+p.created,0)}/></strong></div><div className="report-trend-stat"><i style={{background:'#44bba4'}}/><span>Lượt chuyển sang hoàn tất</span><strong><Count value={points.reduce((n,p)=>n+p.completed,0)}/></strong></div></div>
    <div className="report-chart-area"><div className="report-axis"><span>{max}</span><span>{Math.round(max/2)}</span><span>0</span></div>
      <div className="report-trend-grid" style={{gridTemplateColumns:'repeat('+points.length+',minmax(0,1fr))'}}>
        {points.map((p,i)=><button type="button" key={p.start} className="report-day" aria-label={legend(p)+': '+p.created+' việc tạo, '+p.completed+' lượt hoàn tất'} aria-pressed={focused===p.start} onClick={()=>setFocused(p.start)} onFocus={()=>setFocused(p.start)} onMouseEnter={()=>setFocused(p.start)}>
          <span className="report-day-bars"><i className="created" style={{transform:'scaleY('+p.created/max+')'}}/><i className="completed" style={{transform:'scaleY('+p.completed/max+')'}}/></span>
          <small>{points.length<=12||i%5===0||i===points.length-1?shortDay(p.start):'\u00a0'}</small>
        </button>)}
      </div>
    </div>
    <div className="report-chart-caption" aria-live="polite">{current?<><b>{legend(current)}</b><span>{current.created} việc tạo · {current.completed} lượt hoàn tất</span></>:<span>Chọn hoặc rê chuột vào một cột để xem số liệu.</span>}</div>
    <details className="report-detail"><summary>Xem dữ liệu dạng bảng</summary><div className="report-table-scroll"><table><thead><tr><th>Ngày</th><th>Việc tạo</th><th>Lượt hoàn tất</th></tr></thead><tbody>{points.map(p=><tr key={p.start}><td>{legend(p)}</td><td>{p.created}</td><td>{p.completed}</td></tr>)}</tbody></table></div></details>
  </section>
}
const csvCell=(value:string|number)=>{
  const raw=String(value),safe=typeof value==='string'&&/^[\s]*[=+\-@]|^[\t\r\n]/.test(raw)?"'"+raw:raw
  return '"'+safe.replace(/"/g,'""')+'"'
}
function downloadCsv(rows:Ranked[],today:string,projectName:string){
  const header=['Ngày báo cáo (VN)','Dự án','Thành viên','Tổng việc','Chưa hoàn thành','Đã hoàn thành','Quá hạn','Đúng hạn (ước tính)','Trễ hạn (ước tính)','Thiếu dữ liệu đánh giá','Tổng việc con','Việc con hoàn thành']
  const values=rows.map(({name,totals:t})=>[today,projectName,name,total(t),open(t),t.done,t.overdue,t.onTime,t.lateDone,t.unknownCompletion,t.subtaskTotal,t.subtaskDone])
  const text='\uFEFF'+[header,...values].map(row=>row.map(csvCell).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='taskflow-report-'+today+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function Reports(){
  const {w,base}=useSpace()
  const today=vietnamDay()
  const [range,setRange]=useState({from:addDays(today,-29),to:today})
  const [draft,setDraft]=useState(range),[project,setProject]=useState(''),[selected,setSelected]=useState<number[]|null>(null),[peopleOpen,setPeopleOpen]=useState(false),[mode,setMode]=useState<RankMode>('workload')
  const q=useQuery({...query<Report>('/workspaces/'+w.id+'/reports?'+new URLSearchParams(range)),placeholderData:previous=>previous})
  const data=q.data
  const options=useMemo(()=>data?[...data.members,{id:0,name:'Chưa giao'}]:[],[data])
  const chosen=options.filter(m=>selected===null||selected.includes(m.id))
  const chosenIds=new Set(chosen.map(m=>m.id))
  const projectId=project?Number(project):null
  const matches=(r:{projectId:number;memberId:number})=>(projectId===null||r.projectId===projectId)&&chosenIds.has(r.memberId)
  const rows=(data?.buckets||[]).filter(matches),totals=sum(rows)
  const byMember=new Map<number,Totals[]>(),byProject=new Map<number,Totals[]>()
  for(const r of rows){if(!byMember.has(r.memberId))byMember.set(r.memberId,[]);byMember.get(r.memberId)!.push(r);if(!byProject.has(r.projectId))byProject.set(r.projectId,[]);byProject.get(r.projectId)!.push(r)}
  const members:Ranked[]=chosen.map(m=>({...m,totals:sum(byMember.get(m.id)||[])}))
  const projectStats=(data?.projects||[]).filter(p=>projectId===null||p.id===projectId).map(p=>({...p,totals:sum(byProject.get(p.id)||[])}))
  const invalid=!validDay(draft.from)||!validDay(draft.to)||draft.from>draft.to||draft.to>(data?.today||today)||dayDistance(draft.from,draft.to)>89
  const all=selected===null
  function toggle(id:number){setSelected(old=>{const list=old??options.map(m=>m.id);return list.includes(id)?list.filter(x=>x!==id):[...list,id]})}
  const kpis=[{name:'Tổng công việc',value:total(totals),detail:'Trong phạm vi đã chọn',Icon:ListChecks,color:'#60a5fa'},{name:'Đã hoàn thành',value:totals.done,detail:percent(totals.done,total(totals))+'% tổng công việc',Icon:CheckCircle2,color:'#44bba4'},{name:'Chưa hoàn thành',value:open(totals),detail:totals.inProgress+' đang thực hiện',Icon:BarChart3,color:'#e7b75b'},{name:'Quá hạn',value:totals.overdue,detail:'Chỉ tính dự án đang mở',Icon:CircleAlert,color:'#f07783'}]
  return <div className="report-page">
    <div className="heading report-heading"><div><h1>Báo cáo & phân tích</h1><p>{w.name} · Theo dõi tiến độ, khối lượng và hiệu quả công việc.</p></div><div className="row"><button type="button" className="soft" disabled={q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={16} className={q.isFetching?'spin':''}/> Cập nhật</button><button type="button" className="primary" disabled={!data||!!q.error||q.isPlaceholderData||!chosen.length} onClick={()=>downloadCsv(members,data!.today,data!.projects.find(p=>p.id===projectId)?.name||(projectId===null?'Tất cả dự án':'Dự án không còn khả dụng'))}><Download size={17}/> Xuất CSV</button></div></div>
    {q.error?<Problem error={q.error} retry={q.refetch}/>:!data?<Loading/>:<>
      <section className="report-filter glass panel" aria-label="Bộ lọc báo cáo">
        <div className="report-filter-row">
          <label>Dự án<select aria-label="Dự án báo cáo" value={projectId===null?'':String(projectId)} onChange={e=>setProject(e.target.value)}><option value="">Tất cả dự án</option>{projectId!==null&&!data.projects.some(p=>p.id===projectId)&&<option value={projectId}>Dự án không còn khả dụng</option>}{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}{p.active?'':' (lưu trữ)'}</option>)}</select></label>
          <div className="report-people-trigger"><span>Thành viên</span><button type="button" className="soft" aria-expanded={peopleOpen} onClick={()=>setPeopleOpen(v=>!v)}><UsersRound size={16}/><span>{all?'Tất cả người phụ trách':chosen.length+' đã chọn'}</span><ChevronDown size={16}/></button></div>
          <div className="report-snapshot"><span><CalendarDays size={15}/> Hiện trạng · {shortDay(data.today)}</span><small>{q.isPlaceholderData?'Đang tải khoảng thời gian mới…':'Cập nhật '+dateTime(data.generatedAt)+' (VN)'}</small></div>
        </div>
        {peopleOpen&&<div className="report-people-picker"><div className="report-picker-head"><b>So sánh thành viên</b><button className="link" type="button" onClick={()=>setSelected(null)}>Chọn tất cả</button><button className="link" type="button" onClick={()=>setSelected([])}>Bỏ chọn hết</button><button className="icon mini" type="button" aria-label="Đóng bộ chọn thành viên" onClick={()=>setPeopleOpen(false)}><X size={16}/></button></div><div className="report-people-grid">{options.map(m=><label key={m.id}><input type="checkbox" aria-label={m.name} checked={chosenIds.has(m.id)} onChange={()=>toggle(m.id)}/>{m.id?<Avatar id={m.id} name={m.name} size={24}/>:<UsersRound size={18}/>}<span>{m.name}</span></label>)}</div></div>}
        <div className="report-filter-row report-date-row"><span><Filter size={15}/> Khoảng thời gian biểu đồ lịch sử</span><label>Từ ngày<input aria-label="Báo cáo từ ngày" type="date" max={data.today} value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})}/></label><label>Đến ngày<input aria-label="Báo cáo đến ngày" type="date" max={data.today} value={draft.to} onChange={e=>setDraft({...draft,to:e.target.value})}/></label><button className="soft" type="button" disabled={invalid||q.isFetching} onClick={()=>setRange(draft)}>Áp dụng</button><button className="link" type="button" onClick={()=>{const next={from:addDays(data.today,-29),to:data.today};setDraft(next);setRange(next);setProject('');setSelected(null)}}>Đặt lại</button></div>
        {invalid&&<p className="problem">Chọn từ 1 đến 90 ngày, không vượt quá hôm nay.</p>}
      </section>
      <div className="report-kpis">{kpis.map(k=><section className="glass panel report-kpi" key={k.name}><div><span>{k.name}</span><k.Icon size={19} style={{color:k.color}}/></div><strong><Count value={k.value}/></strong><small>{k.detail}</small></section>)}</div>
      <div className="report-chart-grid"><Rankings rows={members} mode={mode} onMode={setMode}/><StatusChart totals={totals}/></div>
      <Trend days={data.days.filter(matches)} from={data.from} to={data.to}/>
      <div className="report-chart-grid"><section className="glass panel report-panel"><div className="report-panel-head"><div><h2>Tiến độ dự án</h2><p>Hoàn thành theo dự án đã chọn</p></div></div><div className="report-projects">{projectStats.map(p=><div key={p.id}><div className="row"><Link className="crop grow" to={base+'/p/'+p.id}>{p.name}</Link>{!p.active&&<small>Đã lưu trữ</small>}<b>{p.totals.done}/{total(p.totals)}</b></div><Meter value={p.totals.done} max={total(p.totals)} color="#44bba4"/></div>)}{!projectStats.length&&<p className="report-empty">Chưa có dự án khả dụng.</p>}</div></section>
      <section className="glass panel report-panel"><div className="report-panel-head"><div><h2>Mức ưu tiên</h2><p>Phân bố toàn bộ công việc</p></div></div><div className="report-priorities">{priorities.map(p=><div key={p.key}><span>{p.name}</span><Meter value={totals[p.key]} max={total(totals)} color={p.color}/><b>{totals[p.key]}</b></div>)}</div><div className="report-checklist"><strong>Công việc con</strong><span>{totals.subtaskDone}/{totals.subtaskTotal} · {percent(totals.subtaskDone,totals.subtaskTotal)}%</span><Meter value={totals.subtaskDone} max={totals.subtaskTotal} color="#ae91eb"/></div></section></div>
      <section className="glass panel report-panel"><div className="report-panel-head"><div><h2>Tiến độ theo hạn</h2><p>Ước tính từ lần chuyển Hoàn tất gần nhất và hạn hiện tại</p></div></div><div className="report-deadline"><div><small>Đúng hạn</small><strong><Count value={totals.onTime}/></strong><Meter value={totals.onTime} max={totals.done} color="#44bba4"/></div><div><small>Trễ hạn</small><strong><Count value={totals.lateDone}/></strong><Meter value={totals.lateDone} max={totals.done} color="#f07783"/></div><div><small>Thiếu hạn hoặc log</small><strong><Count value={totals.unknownCompletion}/></strong><Meter value={totals.unknownCompletion} max={totals.done} color="#8a99b4"/></div></div></section>
      <section className="glass panel report-panel"><div className="report-panel-head"><div><h2>Chi tiết thành viên</h2><p>Việc hiện được giao, không phải phép đo năng suất cá nhân.</p></div></div><div className="report-table-scroll"><table><thead><tr><th>Thành viên</th><th>Tổng việc</th><th>Chưa xong</th><th>Hoàn thành</th><th>Quá hạn</th><th>Tiến độ</th></tr></thead><tbody>{[...members].sort((a,b)=>total(b.totals)-total(a.totals)||a.name.localeCompare(b.name,'vi')).map(m=><tr key={m.id}><td><div className="row">{m.id?<Avatar id={m.id} name={m.name} size={26}/>:<UsersRound size={17}/>}<span>{m.name}</span></div></td><td>{total(m.totals)}</td><td>{open(m.totals)}</td><td>{m.totals.done}</td><td>{m.totals.overdue}</td><td>{percent(m.totals.done,total(m.totals))}%</td></tr>)}</tbody></table></div>{!members.length&&<p className="report-empty">Chưa chọn thành viên.</p>}</section>
      <TimeReportPanel workspaceId={w.id} from={data.from} to={data.to} projectId={projectId} memberIds={selected===null?null:[...chosenIds]}/>
      <footer className="report-muted">Giờ Việt Nam (UTC+7). Hiện trạng gồm task chưa xóa, kể cả dự án lưu trữ; lịch sử chỉ tính task còn tồn tại, theo người phụ trách hiện tại. Lượt hoàn tất ghi nhận từ audit trail, một task mở lại có thể có nhiều lượt.</footer>
    </>}
  </div>
}
