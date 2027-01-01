import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clock3, Play, Square, Plus, Pencil, Trash2, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, cache, query, useData } from './api'
import { useSpace } from './context'
import { Avatar, Loading, Problem, useAction } from './ui'
import './time-tracking.css'

export type Entry={id:number;taskId:number;projectId:number;userId:number;userName:string;startedAt:string;endedAt:string;source:'TIMER'|'MANUAL';note:string;version:number}
type Active={id:number;taskId:number|null;projectId:number|null;workspaceId:number|null;taskTitle:string|null;startedAt:string}
type ActiveState={active:Active|null;serverNow:string}
type TaskTime={estimate:{minutes:number;version:number};totalSeconds:number;entryCount:number;entries:Entry[];canEdit:boolean}
const zone='Asia/Ho_Chi_Minh'
export const vietnamDay=()=>new Date().toLocaleDateString('sv-SE',{timeZone:zone})
const inputTime=(s:string|number)=>new Date(new Date(s).getTime()+7*3600000).toISOString().slice(0,23)
const instant=(s:string)=>new Date(s+'+07:00').toISOString()
export const timeLabel=(s:string)=>new Date(s).toLocaleString('vi-VN',{timeZone:zone,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function durationText(s:number){s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?h+'h '+m+'p':m?m+'p':s+'s'}
function clock(s:number){return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')}
const useActive=()=>useQuery({...query<ActiveState>('/time/active'),refetchInterval:30000,refetchOnWindowFocus:true})
export async function refreshTime(){
  await cache.invalidateQueries({predicate:q=>/^\/time\/active$|\/time(?:-summary|-estimate|-entries)?(?:\?|$)|\/timesheet(?:\?|$)|\/activity(?:\?|$)/.test(String(q.queryKey[0]))})
}
function TimerClock({active,serverNow,updated}:{active:Active;serverNow:string;updated:number}){
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[active.id,updated])
  return <span className="time-digits">{clock(Math.max(0,Math.floor((Date.parse(serverNow)-Date.parse(active.startedAt)+now-updated)/1000)))}</span>
}
export function TimeIndicator(){
  const q=useActive(),action=useAction(),a=q.data?.active
  if(!a)return null
  return <div className="time-header glass"><Timer size={17}/><div className="time-header-text">{a.workspaceId&&a.projectId&&a.taskId?<Link title={a.taskTitle||''} className="crop" to={'/w/'+a.workspaceId+'/p/'+a.projectId+'?task='+a.taskId}>{a.taskTitle}</Link>:<span>Timer đang chạy</span>}<TimerClock active={a} serverNow={q.data!.serverNow} updated={q.dataUpdatedAt}/></div><button type="button" className="icon mini time-stop" aria-label="Dừng timer toàn cục" title="Dừng timer" disabled={action.busy} onClick={()=>void action.run(async()=>{await api('/time/stop/'+a.id,'POST');await refreshTime()})}><Square size={13} fill="currentColor"/></button>{action.error?<div className="time-header-error">{action.problem}</div>:null}</div>
}
type Draft={start:string;end:string;note:string;entry?:Entry}
function newDraft():Draft{return {start:inputTime(Date.now()-30*60000).slice(0,16),end:inputTime(Date.now()).slice(0,16),note:''}}
export function TaskTimePanel({taskId,locked}:{taskId:number;locked:boolean}){
  const {me,base}=useSpace(),path='/tasks/'+taskId
  const q=useData<TaskTime>(path+'/time'),active=useActive(),action=useAction()
  const [estimate,setEstimate]=useState<{minutes:string;version:number}|null>(null),[draft,setDraft]=useState<Draft|null>(null),[deleting,setDeleting]=useState<number|null>(null)
  const d=q.data,a=active.data?.active,canEdit=!!d?.canEdit&&!locked,ownTimer=a?.taskId===taskId
  function save(e:FormEvent){e.preventDefault();if(!draft||!canEdit)return;const v=draft;void action.run(async()=>{const old=v.entry;await api(path+'/time-entries'+(old?'/'+old.id:''),old?'PUT':'POST',{startedAt:old&&v.start===inputTime(old.startedAt)?old.startedAt:instant(v.start),endedAt:old&&v.end===inputTime(old.endedAt)?old.endedAt:instant(v.end),note:v.note,...(old?{version:old.version}:{})});setDraft(null);await refreshTime()})}
  return <section className="time-task" aria-label="Theo dõi thời gian">
    <div className="time-title"><h3><Clock3 size={18}/> Theo dõi thời gian</h3><Link className="link" to={base+'/timesheet'}>Timesheet</Link></div>
    {q.error?<Problem error={q.error} retry={q.refetch}/>:!d?<Loading/>:<>
      <div className="time-task-metrics"><div><small>Đã ghi nhận</small><strong>{durationText(d.totalSeconds)}</strong></div><div><small>Ước tính</small><strong>{d.estimate.minutes?durationText(d.estimate.minutes*60):'—'}</strong></div><div><small>Số phiên</small><strong>{d.entryCount}</strong></div></div>
      {d.estimate.minutes>0&&<div className="time-estimate-progress"><div><span>Thực tế / ước tính</span><b>{Math.round(d.totalSeconds/(d.estimate.minutes*60)*100)}%</b></div><div className="time-meter"><i style={{width:Math.min(100,d.totalSeconds/(d.estimate.minutes*60)*100)+'%',background:d.totalSeconds>d.estimate.minutes*60?'#e7b75b':undefined}}/></div></div>}
      {canEdit&&<div className="time-estimate-edit">{estimate?<form onSubmit={e=>{e.preventDefault();const v=estimate;void action.run(async()=>{await api(path+'/time-estimate','PUT',{minutes:Number(v.minutes),version:v.version});setEstimate(null);await refreshTime()})}}><label>Ước tính (phút)<input aria-label="Ước tính (phút)" type="number" min="0" max="60000" step="1" required value={estimate.minutes} onChange={e=>setEstimate({...estimate,minutes:e.target.value})}/></label><button className="soft" disabled={action.busy}>Lưu</button><button type="button" className="link" onClick={()=>setEstimate(null)}>Hủy</button></form>:<button className="link" type="button" onClick={()=>setEstimate({minutes:String(d.estimate.minutes),version:d.estimate.version})}><Pencil size={13}/> Sửa ước tính</button>}</div>}
      <div className="time-controls">
        {ownTimer&&a?<div className="time-running"><span className="time-running-dot"/><TimerClock active={a} serverNow={active.data!.serverNow} updated={active.dataUpdatedAt}/><button className="soft" disabled={action.busy} onClick={()=>void action.run(async()=>{await api('/time/stop/'+a.id,'POST');await refreshTime()})}><Square size={14} fill="currentColor"/> Dừng timer</button></div>:canEdit?<button type="button" className="primary" disabled={action.busy||!active.data||!!active.error||!!a} onClick={()=>void action.run(async()=>{await api(path+'/timer/start','POST');await refreshTime()})}><Play size={15}/> Bắt đầu timer</button>:null}
        {canEdit&&<button className="soft" type="button" onClick={()=>{action.clear();setDraft(newDraft())}}><Plus size={15}/> Ghi thủ công</button>}
      </div>
      {canEdit&&active.error?<Problem error={active.error} retry={active.refetch}/>:null}
      {a&&!ownTimer&&<p className="time-muted">Bạn đang có timer khác. Dừng timer trên thanh đầu trang trước khi bắt đầu phiên mới.</p>}
      {draft&&canEdit&&<form className="time-manual" onSubmit={save}><h4>{draft.entry?'Sửa phiên thời gian':'Ghi thời gian thủ công'}</h4><div className="time-form-dates"><label>Bắt đầu (VN)<input aria-label="Bắt đầu (VN)" type="datetime-local" step="0.001" required value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/></label><label>Kết thúc (VN)<input aria-label="Kết thúc (VN)" type="datetime-local" step="0.001" required value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/></label></div><label>Ghi chú riêng tư<input maxLength={240} value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})} placeholder="Bạn đã làm gì? (không bắt buộc)"/></label><div className="row"><button className="primary" disabled={action.busy}>Lưu phiên</button><button className="soft" type="button" onClick={()=>setDraft(null)}>Hủy</button></div></form>}
      {action.problem}
      <h4 className="time-history-heading">Lịch sử phiên</h4>
      {!d.entries.length?<p className="time-muted">Chưa ghi nhận thời gian.</p>:<div className="time-history">{d.entries.map(e=><article key={e.id}><Avatar id={e.userId} name={e.userName} size={28}/><div className="grow"><b>{e.userName}</b><small>{timeLabel(e.startedAt)} · {e.source==='TIMER'?'Timer':'Thủ công'}</small>{e.note&&<small>{e.note}</small>}</div><strong>{durationText((Date.parse(e.endedAt)-Date.parse(e.startedAt))/1000)}</strong>{canEdit&&me.id===e.userId&&<><button className="icon mini" type="button" aria-label="Sửa phiên" onClick={()=>{setDeleting(null);setDraft({entry:e,start:inputTime(e.startedAt),end:inputTime(e.endedAt),note:e.note})}}><Pencil size={14}/></button><button className="icon mini" type="button" aria-label="Xóa phiên" onClick={()=>setDeleting(e.id)}><Trash2 size={14}/></button></>}{deleting===e.id&&<div className="time-confirm">Xóa phiên này? <button className="soft" type="button" disabled={action.busy} onClick={()=>void action.run(async()=>{await api(path+'/time-entries/'+e.id+'?version='+e.version,'DELETE');setDeleting(null);if(draft?.entry?.id===e.id)setDraft(null);await refreshTime()})}>Xóa</button><button className="link" type="button" onClick={()=>setDeleting(null)}>Hủy</button></div>}</article>)}</div>}
      {d.entryCount>30&&<p className="time-muted">Hiển thị 30 phiên gần nhất. Xem toàn bộ trong Timesheet.</p>}
    </>}
  </section>
}
