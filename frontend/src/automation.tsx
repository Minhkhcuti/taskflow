import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Bell, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Filter, GitFork, History, Pencil, Plus, RefreshCw, Trash2, UserRound, Zap } from 'lucide-react'
import { api, cache, query } from './api'
import { priorities, states, type Member, type Priority, type Status } from './model'
import { Loading, Modal, Problem, useAction } from './ui'
import './automation.css'

const triggers={TASK_CREATED:'Tạo công việc mới',STATUS_CHANGED:'Thay đổi trạng thái',DUE_SOON:'Sắp đến hạn (hôm nay/ngày mai)',OVERDUE:'Quá hạn (trong 30 ngày)',DEPENDENCY_READY:'Việc tiên quyết đã hoàn thành',MILESTONE_COMPLETED:'Hoàn thành cột mốc'}
const actions={ASSIGN:'Giao công việc',SET_PRIORITY:'Đổi mức ưu tiên',NOTIFY:'Gửi thông báo'}
type Trigger=keyof typeof triggers
type Action=keyof typeof actions
type Input={name:string;trigger:Trigger;conditionStatus:Status|null;conditionPriority:Priority|null;action:Action;targetUserId:number|null;targetPriority:Priority|null;enabled:boolean}
type Rule=Input&{id:number;version:number;actorId:number}
type Run={id:number;ruleName:string;trigger:Trigger;taskId:number;taskTitle:string|null;state:'PENDING'|'SUCCEEDED'|'SKIPPED'|'FAILED';result:string|null;createdAt:string;finishedAt:string|null}
type Page={rules:Rule[];runs:Run[];nextBefore:number|null;canManage:boolean}
const results:Record<string,string>={RULE_CHANGED:'Quy tắc đã đổi hoặc tắt',ACCESS_CHANGED:'Quyền hoặc dự án không còn hợp lệ',TASK_MISSING:'Công việc không còn tồn tại',CONDITION_NOT_MET:'Điều kiện không còn thỏa mãn',TARGET_UNAVAILABLE:'Người nhận không khả dụng',NO_CHANGE:'Dữ liệu đã đúng',EXECUTED:'Đã thực hiện',EXECUTION_FAILED:'Thực thi thất bại'}
const statuses={PENDING:'Chờ xử lý',SUCCEEDED:'Thành công',SKIPPED:'Bỏ qua',FAILED:'Lỗi'}
const payload=(r:Input,version?:number)=>({name:r.name,trigger:r.trigger,conditionStatus:r.conditionStatus,conditionPriority:r.conditionPriority,action:r.action,targetUserId:r.targetUserId,targetPriority:r.targetPriority,enabled:r.enabled,version})
const endpoint=(pid:number)=>'/projects/'+pid+'/automation'
const refresh=(pid:number)=>cache.invalidateQueries({predicate:q=>String(q.queryKey[0]).startsWith(endpoint(pid))})
const initial:Input={name:'',trigger:'TASK_CREATED',conditionStatus:null,conditionPriority:null,action:'ASSIGN',targetUserId:null,targetPriority:null,enabled:true}
const presets: {name:string;description:string;input:Input}[]=[
  {name:'Phân công tự động',description:'Giao việc mới cho một thành viên.',input:{...initial,name:'Phân công việc mới'}},
  {name:'Nhắc việc quá hạn',description:'Tăng mức ưu tiên công việc quá hạn.',input:{...initial,name:'Nâng ưu tiên khi quá hạn',trigger:'OVERDUE',action:'SET_PRIORITY',targetPriority:'URGENT'}},
  {name:'Sẵn sàng kiểm duyệt',description:'Thông báo cho người nhận khi việc vào kiểm duyệt.',input:{...initial,name:'Thông báo kiểm duyệt',trigger:'STATUS_CHANGED',conditionStatus:'IN_REVIEW',action:'NOTIFY'}},
]
function target(r:Input,people:Member[]){return r.action==='SET_PRIORITY'?priorities[r.targetPriority!]:r.targetUserId?people.find(p=>p.userId===r.targetUserId)?.fullName||'Thành viên không còn khả dụng':'Người phụ trách hiện tại'}
function condition(r:Input){return [r.conditionStatus&&states[r.conditionStatus],r.conditionPriority&&priorities[r.conditionPriority]].filter(Boolean).join(' · ')||'Mọi công việc'}
function RuleEditor({pid,people,rule,seed,close}:{pid:number;people:Member[];rule?:Rule;seed?:Input;close:()=>void}){
  const [value,set]=useState<Input>(rule||seed||initial),a=useAction()
  const patch=(v:Partial<Input>)=>set(old=>({...old,...v}))
  const valid=value.name.trim()&&(value.action!=='ASSIGN'||value.targetUserId!==null)&&(value.action!=='SET_PRIORITY'||value.targetPriority!==null)
  function save(e:FormEvent){e.preventDefault();void a.run(async()=>{await api(endpoint(pid)+(rule?'/'+rule.id:''),rule?'PUT':'POST',payload(value,rule?.version));await refresh(pid);close()})}
  return <Modal title={rule?'Sửa quy tắc':'Tạo quy tắc'} close={close}><form className="auto-editor" onSubmit={save}>
    <label>Tên quy tắc<input required maxLength={100} value={value.name} onChange={e=>patch({name:e.target.value})} placeholder="Ví dụ: Thông báo khi sẵn sàng review"/></label>
    <div className="auto-step"><div className="auto-step-icon"><Zap size={18}/></div><div><h3>Khi</h3><label>Sự kiện<select value={value.trigger} onChange={e=>patch({trigger:e.target.value as Trigger})}>{Object.entries(triggers).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div></div>
    <div className="auto-step"><div className="auto-step-icon purple"><Filter size={18}/></div><div><h3>Nếu</h3><label>Trạng thái<select value={value.conditionStatus||''} onChange={e=>patch({conditionStatus:(e.target.value||null) as Status|null})}><option value="">Mọi trạng thái</option>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Mức ưu tiên<select value={value.conditionPriority||''} onChange={e=>patch({conditionPriority:(e.target.value||null) as Priority|null})}><option value="">Mọi mức ưu tiên</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div></div>
    <div className="auto-step"><div className="auto-step-icon green"><ArrowRight size={18}/></div><div><h3>Thì</h3><label>Hành động<select value={value.action} onChange={e=>patch({action:e.target.value as Action,targetUserId:null,targetPriority:null})}>{Object.entries(actions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {value.action==='SET_PRIORITY'?<label>Ưu tiên mới<select required value={value.targetPriority||''} onChange={e=>patch({targetPriority:(e.target.value||null) as Priority|null})}><option value="">Chọn mức ưu tiên</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>:<label>Người nhận<select required={value.action==='ASSIGN'} value={value.targetUserId??''} onChange={e=>patch({targetUserId:e.target.value?Number(e.target.value):null})}><option value="">{value.action==='NOTIFY'?'Người phụ trách hiện tại':'Chọn thành viên'}</option>{people.map(p=><option key={p.userId} value={p.userId}>{p.fullName}</option>)}</select></label>}</div></div>
    <label className="auto-check"><input type="checkbox" checked={value.enabled} onChange={e=>patch({enabled:e.target.checked})}/> Bật quy tắc sau khi lưu</label>
    {a.problem}<div className="row"><button className="primary" disabled={!valid||a.busy}>{rule?'Lưu thay đổi':'Tạo quy tắc'}</button><button type="button" className="soft" onClick={close}>Hủy</button></div>
  </form></Modal>
}
export function ProjectAutomation({pid,people,open,locked}:{pid:number;people:Member[];open:(id:number)=>void;locked:boolean}){
  const [history,setHistory]=useState<number[]>([]),[edit,setEdit]=useState<{rule?:Rule;seed?:Input}|null>(null),[remove,setRemove]=useState<Rule|null>(null)
  const [filter,setFilter]=useState('all')
  const q=useQuery({...query<Page>(endpoint(pid)+(history.length?'?before='+history.at(-1):'')),refetchInterval:15000})
  const a=useAction()
  if(q.error)return <Problem error={q.error} retry={q.refetch}/>
  if(!q.data)return <Loading/>
  const {rules,runs,canManage,nextBefore}=q.data,manage=canManage&&!locked
  const visible=rules.filter(r=>filter==='all'||r.enabled===(filter==='on'))
  const toggle=(r:Rule)=>void a.run(async()=>{await api(endpoint(pid)+'/'+r.id,'PUT',payload({...r,enabled:!r.enabled},r.version));await refresh(pid)})
  return <div className="auto-page">
    <section className="glass panel auto-hero"><div><span className="auto-mark"><Zap size={25}/></span><h2>Tự động hóa quy trình</h2><p>Thiết lập sự kiện, điều kiện và hành động để giảm thao tác lặp lại trong dự án.</p></div>{manage&&<button className="primary" onClick={()=>setEdit({})}><Plus size={18}/> Tạo quy tắc</button>}</section>
    <div className="auto-stats"><div className="glass panel"><Zap size={18}/><span>Quy tắc</span><strong>{rules.length}<small> / 30</small></strong></div><div className="glass panel"><CheckCircle2 size={18}/><span>Đang bật</span><strong>{rules.filter(r=>r.enabled).length}</strong></div><div className="glass panel"><Clock3 size={18}/><span>Lượt chờ (trang này)</span><strong>{runs.filter(r=>r.state==='PENDING').length}</strong></div></div>
    {manage&&<section className="glass panel auto-templates"><h3>Mẫu quy tắc</h3><div>{presets.map(({name,description,input},i)=>{const Icon=[UserRound,Clock3,Bell][i];return <button key={name} onClick={()=>setEdit({seed:input})}><span className="auto-step-icon"><Icon size={20}/></span><span><b>{name}</b><small>{description}</small></span><ChevronRight size={17}/></button>})}</div></section>}
    <section className="glass panel auto-rules"><div className="auto-head"><h3>Quy tắc dự án</h3><div className="segments glass">{[['all','Tất cả'],['on','Đang bật'],['off','Đã tắt']].map(([k,v])=><button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{v}</button>)}</div></div>
    {a.problem}{visible.length===0?<div className="auto-empty"><GitFork size={28}/><b>{rules.length?'Không có quy tắc phù hợp':'Chưa có quy tắc'}</b><span>{manage?'Tạo quy tắc mới hoặc chọn một mẫu phía trên.':'Quản trị viên không gian có thể tạo quy tắc.'}</span></div>:visible.map(r=><article className="auto-rule" key={r.id}><div className="auto-head"><div><h4>{r.name}</h4><small>{r.enabled?'Đang bật':'Đã tắt'}</small></div>{manage&&<div className="row"><button type="button" role="switch" aria-checked={r.enabled} aria-label={'Bật quy tắc '+r.name} className="auto-toggle" disabled={a.busy} onClick={()=>toggle(r)}><i/></button><button className="icon mini" aria-label={'Sửa '+r.name} onClick={()=>setEdit({rule:r})}><Pencil size={16}/></button><button className="icon mini" aria-label={'Xóa '+r.name} onClick={()=>{a.clear();setRemove(r)}}><Trash2 size={16}/></button></div>}</div><div className="auto-flow"><div><Zap size={16}/><span><small>Khi</small><b>{triggers[r.trigger]}</b></span></div><ArrowRight size={18}/><div><Filter size={16}/><span><small>Nếu</small><b>{condition(r)}</b></span></div><ArrowRight size={18}/><div><ArrowRight size={16}/><span><small>Thì · {actions[r.action]}</small><b>{target(r,people)}</b></span></div></div></article>)}</section>
    <section className="glass panel auto-history"><div className="auto-head"><h3><History size={19}/> Lịch sử thực thi</h3><button className="soft" onClick={()=>void q.refetch()}><RefreshCw size={15}/> Cập nhật</button></div>
      {!runs.length?<div className="auto-empty"><Clock3 size={28}/><b>Chưa có lượt thực thi</b><span>Khi quy tắc nhận sự kiện, kết quả sẽ xuất hiện ở đây.</span></div>:runs.map(r=><article className="auto-run" key={r.id}><span className={'auto-run-state '+r.state.toLowerCase()}>{statuses[r.state]}</span><div><b>{r.ruleName}</b><small>{triggers[r.trigger]} · {r.result?results[r.result]:'Đang chờ'}</small>{r.taskTitle?<button className="link" onClick={()=>open(r.taskId)}>#{r.taskId} · {r.taskTitle}</button>:<small>Công việc đã xóa</small>}</div><time>{new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}).format(new Date(r.createdAt))}</time></article>)}
      {(history.length>0||nextBefore)&&<div className="auto-pages"><button className="soft" disabled={!history.length} onClick={()=>setHistory(h=>h.slice(0,-1))}><ChevronLeft size={16}/> Mới hơn</button><small>Trang {history.length+1}</small><button className="soft" disabled={!nextBefore} onClick={()=>nextBefore&&setHistory(h=>[...h,nextBefore])}>Cũ hơn <ChevronRight size={16}/></button></div>}
    </section>
    {edit&&manage&&<RuleEditor pid={pid} people={people} {...edit} close={()=>setEdit(null)}/>}
    {remove&&manage&&<Modal title="Xóa quy tắc" close={()=>setRemove(null)}><p>Ngừng quy tắc <b>{remove.name}</b>? Lịch sử thực thi được giữ lại.</p>{a.problem}<div className="actions"><button className="soft" onClick={()=>setRemove(null)}>Hủy</button><button className="dangerButton" disabled={a.busy} onClick={()=>a.run(async()=>{await api(endpoint(pid)+'/'+remove.id+'?version='+remove.version,'DELETE');await refresh(pid);setRemove(null)})}>Xóa quy tắc</button></div></Modal>}
  </div>
}
