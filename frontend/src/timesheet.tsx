import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Download, RefreshCw, Timer, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useData } from './api'
import { useSpace } from './context'
import { Avatar, Loading, Problem } from './ui'
import { dayDistance, days, monthStart, shortDay, validDay, weekStart } from './schedule-dates'
import { durationText, timeLabel, vietnamDay, type Entry } from './time-tracking'
type Range={from:string;to:string}
type Person={id:number;name:string}
type Day={projectId:number;memberId:number;date:string;seconds:number}
type Estimate={projectId:number;memberId:number;minutes:number}
type Summary=Range&{today:string;projects:Person[];members:Person[];days:Day[];estimates:Estimate[]}
type Sheet={items:{entry:Entry;taskTitle:string;projectName:string;seconds:number}[];page:number;hasMore:boolean}
type Selection={projectId:number|null;memberIds:number[]|null}
const fmt=(n:number)=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1}).format(n)
const hours=(s:number)=>s>0&&s<3600?durationText(s):fmt(s/3600)+' giờ'
const selectRows=<T extends {projectId:number;memberId:number}>(rows:T[],s:Selection)=>rows.filter(r=>(s.projectId===null||s.projectId===r.projectId)&&(s.memberIds===null||s.memberIds.includes(r.memberId)))
const summaryPath=(id:number,range:Range)=>'/workspaces/'+id+'/time-summary?'+new URLSearchParams(range)
const sum=(r:Day[])=>r.reduce((n,d)=>n+d.seconds,0)
function exportDaily(data:Summary,s:Selection){
  const cell=(v:string|number)=>{let str=String(v);if(typeof v==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(str))str="'"+str;return '"'+str.replaceAll('"','""')+'"'}
  const rows=[['Ngày (VN)','Dự án','Thành viên ghi nhận','Giây','Giờ'],...selectRows(data.days,s).map(r=>[r.date,data.projects.find(p=>p.id===r.projectId)?.name||r.projectId,data.members.find(p=>p.id===r.memberId)?.name||r.memberId,r.seconds,(r.seconds/3600).toFixed(4)])]
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='taskflow-timesheet-'+data.from+'_'+data.to+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function TimeCharts({data,selection}:{data:Summary;selection:Selection}){
  const rows=selectRows(data.days,selection),estimates=selectRows(data.estimates,selection)
  const daily=new Map<string,number>(),byMember=new Map<number,number>()
  for(const r of rows){daily.set(r.date,(daily.get(r.date)||0)+r.seconds);byMember.set(r.memberId,(byMember.get(r.memberId)||0)+r.seconds)}
  const dates=days(data.from,data.to),maxDay=Math.max(1,...daily.values())
  const people=data.members.filter(m=>selection.memberIds===null||selection.memberIds.includes(m.id)).map(m=>({...m,seconds:byMember.get(m.id)||0})).sort((a,b)=>b.seconds-a.seconds||a.name.localeCompare(b.name,'vi')||a.id-b.id)
  const top=people.slice(0,10),maxMember=Math.max(1,...top.map(m=>m.seconds))
  return <>
    <div className="time-kpis"><section className="glass panel"><span><Clock3 size={18}/> Tổng thời gian đã ghi</span><strong>{hours(sum(rows))}</strong><small>Chỉ phiên đã kết thúc</small></section><section className="glass panel"><span><CalendarDays size={18}/> Ngày có ghi nhận</span><strong>{[...daily.values()].filter(s=>s>0).length}<small> / {dates.length}</small></strong><small>Theo khoảng ngày đã chọn</small></section><section className="glass panel"><span><UsersRound size={18}/> Người có ghi nhận</span><strong>{[...byMember.values()].filter(s=>s>0).length}</strong><small>Theo người trực tiếp ghi giờ</small></section><section className="glass panel"><span><Timer size={18}/> Ước tính hiện tại</span><strong>{hours(estimates.reduce((n,r)=>n+r.minutes*60,0))}</strong><small>Toàn bộ task hiện có, theo người phụ trách</small></section></div>
    <div className="time-chart-grid">
      <section className="glass panel time-chart"><h2>Thời gian từng ngày</h2><p>Phân bổ phiên qua nửa đêm theo giờ Việt Nam.</p><div className="time-bars-scroll"><div className="time-bars" style={{minWidth:Math.max(260,dates.length*27)}}>{dates.map(date=>{const s=daily.get(date)||0;return <div className="time-day" key={date} title={shortDay(date)+': '+durationText(s)}><div className="time-bar-track"><i style={{height:(s/maxDay*100)+'%'}}/></div><small>{shortDay(date)}</small></div>})}</div></div><div className="time-muted">Mức cao nhất: {durationText(Math.max(0,...daily.values()))}</div></section>
      <section className="glass panel time-chart"><h2>Thời gian theo thành viên</h2><p>Top 10 theo số giờ ghi nhận, không phải điểm năng suất.</p><div className="time-ranking" style={{height:top.length*52}}>{top.map((m,i)=><div className="time-rank" key={m.id} style={{transform:'translateY('+i*52+'px)'}}><Avatar id={m.id} name={m.name} size={28}/><div><span>{m.name}</span><div className="time-meter"><i style={{width:m.seconds/maxMember*100+'%'}}/></div></div><b>{durationText(m.seconds)}</b></div>)}</div>{!top.length&&<p className="time-muted">Không có thành viên trong bộ lọc.</p>}</section>
    </div>
  </>
}
export function TimeReportPanel({workspaceId,from,to,projectId,memberIds}:{workspaceId:number;from:string;to:string;projectId:number|null;memberIds:number[]|null}){
  const {base}=useSpace(),q=useData<Summary>(summaryPath(workspaceId,{from,to}))
  return <section className="time-report"><div className="time-report-title"><div><h2>Phân tích thời gian</h2><p>Thời gian ghi nhận theo người thực hiện; ước tính theo người phụ trách hiện tại.</p></div><Link className="soft" to={base+'/timesheet'}>Mở Timesheet <ChevronRight size={16}/></Link></div>{q.error?<Problem error={q.error} retry={q.refetch}/>:q.data?<TimeCharts data={q.data} selection={{projectId,memberIds}}/>:<Loading/>}</section>
}
export function Timesheet(){
  const {w,base}=useSpace(),today=vietnamDay()
  const [range,setRange]=useState<Range>(()=>({from:weekStart(today),to:today})),[draft,setDraft]=useState(range),[preset,setPreset]=useState('week')
  const [project,setProject]=useState<number|null>(null),[selected,setSelected]=useState<number[]|null>(null),[picker,setPicker]=useState(false),[page,setPage]=useState(0)
  const q=useData<Summary>(summaryPath(w.id,range)),data=q.data
  const memberIds=useMemo(()=>selected===null?null:(data?.members||[]).filter(m=>selected.includes(m.id)).map(m=>m.id),[data,selected])
  const selection={projectId:project,memberIds}
  const params=new URLSearchParams({...range,page:String(page),size:'30'})
  if(project!==null)params.set('projectId',String(project))
  if(memberIds!==null&&memberIds.length)params.set('memberIds',memberIds.join(','))
  const listEnabled=!!data&&(memberIds===null||memberIds.length>0&&memberIds.length<=200)
  const sheet=useData<Sheet>('/workspaces/'+w.id+'/timesheet?'+params,listEnabled)
  const invalid=!validDay(draft.from)||!validDay(draft.to)||draft.from<'2000-01-01'||draft.from>draft.to||draft.to>(data?.today||today)||dayDistance(draft.from,draft.to)>89
  function changeRange(next:Range,kind:string){setRange(next);setDraft(next);setPreset(kind);setPage(0)}
  function choose(kind:string){const t=data?.today||today;changeRange({from:kind==='day'?t:kind==='week'?weekStart(t):monthStart(t),to:t},kind)}
  function toggle(id:number){setSelected(old=>{const all=old??data!.members.map(m=>m.id);return all.includes(id)?all.filter(x=>x!==id):[...all,id]});setPage(0)}
  return <div className="timesheet-page"><div className="heading time-page-heading"><div><h1>Timesheet</h1><p>{w.name} · Theo dõi thời gian làm việc và đối chiếu ước tính.</p></div><div className="row"><button className="soft" disabled={q.isFetching||sheet.isFetching} onClick={()=>{void q.refetch();if(listEnabled)void sheet.refetch()}}><RefreshCw size={16}/> Cập nhật</button><button className="primary" disabled={!data||!!q.error} onClick={()=>data&&exportDaily(data,selection)}><Download size={16}/> Xuất CSV theo ngày</button></div></div>
    <section className="glass panel time-filters" aria-label="Bộ lọc timesheet"><div className="time-presets">{[['day','Hôm nay'],['week','Tuần này'],['month','Tháng này']].map(([key,label])=><button type="button" key={key} className={preset===key?'time-preset active':'time-preset'} aria-pressed={preset===key} onClick={()=>choose(key)}>{label}</button>)}</div><div className="time-filter-grid"><label>Từ ngày<input aria-label="Timesheet từ ngày" type="date" value={draft.from} max={data?.today||today} onChange={e=>setDraft({...draft,from:e.target.value})}/></label><label>Đến ngày<input aria-label="Timesheet đến ngày" type="date" value={draft.to} max={data?.today||today} onChange={e=>setDraft({...draft,to:e.target.value})}/></label><button className="soft" disabled={invalid} onClick={()=>changeRange(draft,'custom')}>Áp dụng</button><label>Dự án<select aria-label="Dự án timesheet" value={project??''} onChange={e=>{setProject(e.target.value?Number(e.target.value):null);setPage(0)}}><option value="">Tất cả dự án</option>{project!==null&&!data?.projects.some(p=>p.id===project)&&<option value={project}>Không còn khả dụng</option>}{data?.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div><label>Thành viên</label><button className="soft" type="button" aria-expanded={picker} onClick={()=>setPicker(v=>!v)}><UsersRound size={16}/> {selected===null?'Tất cả':(memberIds?.length||0)+' đã chọn'}</button></div></div>{invalid&&<p className="problem">Chọn khoảng 1–90 ngày, không vượt quá hôm nay.</p>}{picker&&<div className="time-people"><div className="row"><strong className="grow">Người ghi nhận thời gian</strong><button className="link" onClick={()=>{setSelected(null);setPage(0)}}>Chọn tất cả</button><button className="link" onClick={()=>{setSelected([]);setPage(0)}}>Bỏ chọn hết</button></div><div className="time-people-grid">{data?.members.map(m=><label key={m.id}><input type="checkbox" checked={selected===null||selected.includes(m.id)} onChange={()=>toggle(m.id)}/><Avatar id={m.id} name={m.name} size={24}/>{m.name}</label>)}</div></div>}<p className="time-muted">Múi giờ Việt Nam (UTC+7) · {range.from} — {range.to}</p></section>
    {q.error?<Problem error={q.error} retry={q.refetch}/>:!data?<Loading/>:<><TimeCharts data={data} selection={selection}/>
      <section className="glass panel time-sheet"><h2>Nhật ký thời gian</h2><p>Thời lượng trong khoảng đã chọn; phiên kéo dài qua nửa đêm được tính đúng phần giao nhau.</p>{!listEnabled?<p className="time-muted">{memberIds&&memberIds.length>200?'Chọn tối đa 200 thành viên hoặc chọn tất cả.':'Chưa chọn thành viên.'}</p>:sheet.error?<Problem error={sheet.error} retry={sheet.refetch}/>:!sheet.data?<Loading/>:<><div className="time-table-scroll"><table><thead><tr><th>Thành viên</th><th>Công việc</th><th>Bắt đầu / kết thúc (VN)</th><th>Phương thức</th><th>Thời lượng</th></tr></thead><tbody>{sheet.data.items.map(r=><tr key={r.entry.id}><td><div className="row"><Avatar id={r.entry.userId} name={r.entry.userName} size={27}/>{r.entry.userName}</div></td><td><Link to={base+'/p/'+r.entry.projectId+'?task='+r.entry.taskId}>{r.taskTitle}</Link><small>{r.projectName}</small>{r.entry.note&&<small>{r.entry.note}</small>}</td><td>{timeLabel(r.entry.startedAt)}<small>{timeLabel(r.entry.endedAt)}</small></td><td><span className="time-source">{r.entry.source==='TIMER'?'Timer':'Thủ công'}</span></td><td><b>{durationText(r.seconds)}</b></td></tr>)}</tbody></table></div>{!sheet.data.items.length&&<p className="time-muted">Chưa có phiên thời gian trong phạm vi này.</p>}<div className="time-pagination"><button className="soft" disabled={page===0} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/> Trước</button><span>Trang {page+1}</span><button className="soft" disabled={!sheet.data.hasMore} onClick={()=>setPage(p=>p+1)}>Sau <ChevronRight size={16}/></button></div></>}</section></>}
    <p className="time-muted">Chỉ hiển thị dự án bạn có quyền xem và công việc chưa xóa. Timer đang chạy chưa được tính. Ước tính là hiện trạng, không giới hạn theo ngày.</p>
  </div>
}
