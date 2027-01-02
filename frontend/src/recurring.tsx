import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Clock3, History, Pencil, Plus, RefreshCw, Repeat2, Trash2 } from 'lucide-react'
import { api, cache, query } from './api'
import { priorities, type Member, type Priority } from './model'
import { Loading, Modal, Problem, Submit, useAction } from './ui'
import './recurring.css'

type Cadence='DAILY'|'WEEKLY'|'MONTHLY'
type Input={title:string;description:string|null;priority:Priority;assigneeId:number|null;cadence:Cadence;intervalCount:number;anchorDate:string;runTime:string;dueAfterDays:number|null;enabled:boolean}
type Rule=Input&{id:number;nextRunAt:string|null;version:number;actorId:number}
type Run={id:number;title:string;scheduledAt:string;taskId:number|null;taskTitle:string|null;state:'SUCCEEDED'|'SKIPPED'|'FAILED';result:string;finishedAt:string}
type Page={rules:Rule[];runs:Run[];nextBefore:number|null;canManage:boolean}
const units={DAILY:'ngày',WEEKLY:'tuần',MONTHLY:'tháng'}
const cadenceLabels={DAILY:'Hằng ngày',WEEKLY:'Hằng tuần',MONTHLY:'Hằng tháng'}
const resultLabels:Record<string,string>={CREATED:'Đã tạo công việc',ACCESS_CHANGED:'Người cấu hình không còn quyền quản trị',ASSIGNEE_UNAVAILABLE:'Người phụ trách không còn khả dụng',EXECUTION_FAILED:'Thất bại sau 3 lần thử'}
const states={SUCCEEDED:'Thành công',SKIPPED:'Bỏ qua',FAILED:'Thất bại'}
const zone='Asia/Ho_Chi_Minh'
const dateTime=new Intl.DateTimeFormat('vi-VN',{timeZone:zone,dateStyle:'short',timeStyle:'short'})
const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})
const endpoint=(pid:number)=>'/projects/'+pid+'/recurring'
const refresh=(pid:number)=>cache.invalidateQueries({predicate:q=>String(q.queryKey[0]).startsWith(endpoint(pid))})
function payload(r:Input,version?:number){return {title:r.title.trim(),description:r.description?.trim()||null,priority:r.priority,assigneeId:r.assigneeId,cadence:r.cadence,intervalCount:r.intervalCount,anchorDate:r.anchorDate,runTime:r.runTime.slice(0,5),dueAfterDays:r.dueAfterDays,enabled:r.enabled,version}}
function summary(r:Input){return 'Mỗi '+r.intervalCount+' '+units[r.cadence]+' · '+r.runTime.slice(0,5)}
function Editor({pid,people,rule,close}:{pid:number;people:Member[];rule?:Rule;close:()=>void}){
  const [r,set]=useState<Input>(rule?{...rule,runTime:rule.runTime.slice(0,5)}:{title:'',description:null,priority:'MEDIUM',assigneeId:null,cadence:'WEEKLY',intervalCount:1,anchorDate:localDate.format(new Date()),runTime:'09:00',dueAfterDays:null,enabled:true})
  const a=useAction(),patch=(v:Partial<Input>)=>set(old=>({...old,...v}))
  const unavailable=r.assigneeId!==null&&!people.some(p=>p.userId===r.assigneeId)
  const valid=r.title.trim()&&r.anchorDate&&r.runTime&&r.intervalCount>=1&&r.intervalCount<=30&&Number.isInteger(r.intervalCount)&&(r.dueAfterDays===null||Number.isInteger(r.dueAfterDays)&&r.dueAfterDays>=0&&r.dueAfterDays<=365)&&(!r.enabled||!unavailable)
  function save(e:FormEvent){e.preventDefault();a.run(async()=>{await api(endpoint(pid)+(rule?'/'+rule.id:''),rule?'PUT':'POST',payload(r,rule?.version));await refresh(pid);close()})}
  return <Modal title={rule?'Sửa lịch định kỳ':'Tạo lịch định kỳ'} close={()=>{if(!a.busy)close()}} wide>
    <form className="rec-form" onSubmit={save}>
      <section className="rec-form-section">
        <h3><CalendarDays size={17}/> Công việc được tạo</h3>
        <label>Tiêu đề công việc<input required maxLength={200} value={r.title} onChange={e=>patch({title:e.target.value})} placeholder="Ví dụ: Báo cáo tiến độ tuần"/></label>
        <label>Mô tả<textarea rows={3} maxLength={10000} value={r.description||''} onChange={e=>patch({description:e.target.value})}/></label>
        <div className="rec-form-grid">
          <label>Ưu tiên<select value={r.priority} onChange={e=>patch({priority:e.target.value as Priority})}>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>Người phụ trách<select value={r.assigneeId??''} onChange={e=>patch({assigneeId:e.target.value?Number(e.target.value):null})}><option value="">Chưa giao</option>{unavailable&&<option value={r.assigneeId!}>Thành viên không còn khả dụng</option>}{people.map(p=><option key={p.userId} value={p.userId}>{p.fullName}</option>)}</select></label>
        </div>
        <label>Hạn sau khi tạo (ngày)<input type="number" min={0} max={365} step={1} value={r.dueAfterDays??''} placeholder="Không đặt hạn" onChange={e=>patch({dueAfterDays:e.target.value===''?null:Number(e.target.value)})}/></label>
      </section>
      <section className="rec-form-section">
        <h3><Repeat2 size={17}/> Lịch lặp</h3>
        <div className="rec-choice" role="group" aria-label="Tần suất">{(Object.keys(units) as Cadence[]).map(k=><button type="button" key={k} className="soft" aria-pressed={r.cadence===k} onClick={()=>patch({cadence:k})}>{cadenceLabels[k]}</button>)}</div>
        <label>Lặp mỗi {units[r.cadence]}<input type="number" required min={1} max={30} step={1} value={r.intervalCount} onChange={e=>patch({intervalCount:Number(e.target.value)})}/></label>
        <div className="rec-form-grid"><label>Ngày bắt đầu<input type="date" required min="2000-01-01" max="2100-12-31" value={r.anchorDate} onChange={e=>patch({anchorDate:e.target.value})}/></label><label>Giờ chạy (UTC+7)<input type="time" required step={60} value={r.runTime} onChange={e=>patch({runTime:e.target.value})}/></label></div>
        <div className="rec-preview"><Clock3 size={19}/><div><b>{summary(r)}</b><small>Từ {r.anchorDate||'ngày chọn'} · Giờ Việt Nam</small>{r.cadence==='MONTHLY'&&<small>Tháng thiếu ngày sẽ chạy vào ngày cuối tháng.</small>}</div></div>
        <label className="rec-check"><input type="checkbox" checked={r.enabled} onChange={e=>patch({enabled:e.target.checked})}/> Bật lịch sau khi lưu</label>
      </section>
      {a.problem}<div className="actions"><button type="button" className="soft" disabled={a.busy} onClick={close}>Hủy</button><Submit busy={a.busy} disabled={!valid}>{rule?'Lưu thay đổi':'Tạo lịch'}</Submit></div>
    </form>
  </Modal>
}
export function ProjectRecurring({pid,people,open,locked}:{pid:number;people:Member[];open:(id:number)=>void;locked:boolean}){
  const [history,setHistory]=useState<number[]>([]),[edit,setEdit]=useState<{rule?:Rule}|null>(null),[remove,setRemove]=useState<Rule|null>(null),[filter,setFilter]=useState('all')
  const q=useQuery({...query<Page>(endpoint(pid)+(history.length?'?before='+history.at(-1):'')),refetchInterval:20000})
  const a=useAction()
  if(q.error)return <Problem error={q.error} retry={q.refetch}/>
  if(!q.data)return <Loading/>
  const {rules,runs,canManage,nextBefore}=q.data,manage=canManage&&!locked
  const enabled=rules.filter(r=>r.enabled)
  const next=enabled.map(r=>r.nextRunAt!).sort()[0]
  const visible=rules.filter(r=>filter==='all'||r.enabled===(filter==='on'))
  function toggle(r:Rule){a.run(async()=>{await api(endpoint(pid)+'/'+r.id,'PUT',payload({...r,enabled:!r.enabled},r.version));await refresh(pid)})}
  return <div className="rec-page">
    <section className="glass panel rec-hero"><div className="rec-hero-main"><span className="rec-icon large"><Repeat2 size={26}/></span><div><h2>Công việc định kỳ</h2><p>Tạo tự động các công việc lặp lại theo lịch của dự án.</p></div></div>{manage&&<button className="primary" disabled={rules.length>=30} onClick={()=>setEdit({})}><Plus size={18}/> Tạo lịch định kỳ</button>}</section>
    <div className="rec-stats"><div className="glass panel"><span><CalendarClock size={17}/> Lịch định kỳ</span><strong>{rules.length}<small> / 30</small></strong></div><div className="glass panel"><span><Repeat2 size={17}/> Đang bật</span><strong>{enabled.length}</strong></div><div className="glass panel"><span><Clock3 size={17}/> Lần chạy tiếp theo</span><strong className="rec-next">{next?dateTime.format(new Date(next)):'—'}</strong><small>Giờ Việt Nam (UTC+7)</small></div></div>
    <section className="glass panel rec-list"><div className="rec-head"><h3>Lịch đã thiết lập</h3><div className="segments glass">{[['all','Tất cả'],['on','Đang bật'],['off','Tạm dừng']].map(([k,v])=><button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{v}</button>)}</div></div>
    {a.problem}{visible.length===0?<div className="rec-empty"><CalendarClock size={30}/><b>{rules.length?'Không có lịch phù hợp':'Chưa có lịch định kỳ'}</b><span>{manage?'Tạo lịch để tự động hóa việc lặp lại.':'Quản trị viên workspace có thể thiết lập lịch.'}</span></div>:visible.map(r=><article className="rec-rule" key={r.id}>
      <div className="rec-rule-top"><span className="rec-icon"><Repeat2 size={20}/></span><div className="rec-title"><h4>{r.title}</h4><small>{summary(r)} · {priorities[r.priority]}</small></div><span className={'rec-state '+(r.enabled?'active':'')}>{r.enabled?'Đang bật':'Tạm dừng'}</span>{manage&&<div className="row rec-actions"><button className="soft" disabled={a.busy} onClick={()=>toggle(r)}>{r.enabled?'Tạm dừng':'Bật lại'}</button><button className="icon" aria-label={'Sửa '+r.title} onClick={()=>setEdit({rule:r})}><Pencil size={16}/></button><button className="icon" aria-label={'Xóa '+r.title} onClick={()=>{a.clear();setRemove(r)}}><Trash2 size={16}/></button></div>}</div>
      <div className="rec-detail"><span>Người phụ trách <b>{r.assigneeId?people.find(p=>p.userId===r.assigneeId)?.fullName||'Không còn khả dụng':'Chưa giao'}</b></span><span>Hạn hoàn thành <b>{r.dueAfterDays===null?'Không đặt hạn':r.dueAfterDays===0?'Trong ngày':'Sau '+r.dueAfterDays+' ngày'}</b></span><span>Lần tiếp theo <b>{r.nextRunAt?dateTime.format(new Date(r.nextRunAt)):'—'}</b></span></div>
    </article>)}</section>
    <section className="glass panel rec-list"><div className="rec-head"><h3><History size={18}/> Lịch sử thực thi</h3><button className="soft" onClick={()=>void q.refetch()}><RefreshCw size={16}/> Cập nhật</button></div>
    {!runs.length?<div className="rec-empty"><History size={28}/><b>Chưa có lượt thực thi</b><span>Kết quả sẽ hiển thị khi backend đến giờ chạy.</span></div>:runs.map(run=><article className="rec-run" key={run.id}><span className={'rec-state '+(run.state==='SUCCEEDED'?'active':run.state==='FAILED'?'failed':'')}>{states[run.state]}</span><div><b>{run.title}</b><small>{resultLabels[run.result]||run.result}</small>{run.taskId&&run.taskTitle&&<button className="link" onClick={()=>open(run.taskId!)}>#{run.taskId} · {run.taskTitle}</button>}</div><div className="rec-run-date"><small>Lịch: {dateTime.format(new Date(run.scheduledAt))}</small><small>Thực tế: {dateTime.format(new Date(run.finishedAt))}</small></div></article>)}
    {(history.length>0||nextBefore)&&<div className="rec-pages"><button className="soft" disabled={!history.length} onClick={()=>setHistory(h=>h.slice(0,-1))}><ChevronLeft size={16}/> Mới hơn</button><small>Trang {history.length+1}</small><button className="soft" disabled={!nextBefore} onClick={()=>nextBefore&&setHistory(h=>[...h,nextBefore])}>Cũ hơn <ChevronRight size={16}/></button></div>}</section>
    {edit&&manage&&<Editor pid={pid} people={people} {...edit} close={()=>setEdit(null)}/>}
    {remove&&manage&&<Modal title="Xóa lịch định kỳ" close={()=>{if(!a.busy)setRemove(null)}}><p>Ngừng lịch <b>{remove.title}</b>? Công việc đã tạo và lịch sử vẫn được giữ lại.</p>{a.problem}<div className="actions"><button className="soft" disabled={a.busy} onClick={()=>setRemove(null)}>Hủy</button><button className="dangerButton" disabled={a.busy} onClick={()=>a.run(async()=>{await api(endpoint(pid)+'/'+remove.id+'?version='+remove.version,'DELETE');await refresh(pid);setRemove(null)})}>Xóa lịch</button></div></Modal>}
  </div>
}
