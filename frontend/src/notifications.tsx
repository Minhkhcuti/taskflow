import { useState } from 'react'
import { Bell, Check, CheckCheck, ChevronLeft, ChevronRight, Clock3, ExternalLink, MessageSquare, UserRoundPlus, UserRoundMinus, ListChecks, Mail, Inbox as InboxIcon, Wifi, WifiOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { api, cache, useData } from './api'
import { states, type Status } from './model'
import { Avatar, Empty, Loading, Problem, useAction } from './ui'
import { isNotification, type SyncStatus } from './collaboration'
import './notifications.css'

type Kind = 'TASK_ASSIGNED' | 'TASK_UNASSIGNED' | 'TASK_STATUS_CHANGED' | 'TASK_COMMENTED' | 'PROJECT_MEMBER_ADDED' | 'WORKSPACE_INVITED' | 'INVITATION_ACCEPTED' | 'TASK_DUE_SOON' | 'TASK_OVERDUE' | 'AUTOMATION'
type Notice = {
  id:number; kind:Kind; actorId:number|null; actorName:string|null; workspaceId:number; workspaceName:string
  projectId:number|null; projectName:string|null; taskId:number|null; taskTitle:string|null
  detail:string|null; createdAt:string; readAt:string|null
}
export type NotificationInbox = {items:Notice[]; unreadCount:number; nextBeforeId:number|null}
const kinds = {
  TASK_ASSIGNED: {icon:UserRoundPlus,title:'Bạn được giao công việc',verb:'đã giao công việc cho bạn',tone:'green'},
  TASK_UNASSIGNED: {icon:UserRoundMinus,title:'Thay đổi phân công',verb:'đã thay đổi người phụ trách',tone:'neutral'},
  TASK_STATUS_CHANGED: {icon:ListChecks,title:'Cập nhật trạng thái',verb:'đã chuyển trạng thái công việc',tone:'blue'},
  TASK_COMMENTED: {icon:MessageSquare,title:'Bình luận mới',verb:'đã bình luận về công việc',tone:'blue'},
  PROJECT_MEMBER_ADDED: {icon:UserRoundPlus,title:'Tham gia dự án',verb:'đã thêm bạn vào dự án',tone:'green'},
  WORKSPACE_INVITED: {icon:Mail,title:'Lời mời làm việc',verb:'đã mời bạn vào không gian',tone:'blue'},
  INVITATION_ACCEPTED: {icon:CheckCheck,title:'Lời mời được chấp nhận',verb:'đã tham gia không gian',tone:'green'},
  TASK_DUE_SOON: {icon:Clock3,title:'Công việc sắp đến hạn',verb:'',tone:'amber'},
  AUTOMATION: {icon:ListChecks,title:'Thông báo tự động hóa',verb:'đã kích hoạt quy tắc tự động hóa',tone:'blue'},
  TASK_OVERDUE: {icon:Clock3,title:'Công việc quá hạn',verb:'',tone:'red'},
}
const automationEvent:Record<string,string>={TASK_CREATED:'Công việc mới',STATUS_CHANGED:'Trạng thái thay đổi',DUE_SOON:'Sắp đến hạn',OVERDUE:'Quá hạn',DEPENDENCY_READY:'Việc tiên quyết đã hoàn thành',MILESTONE_COMPLETED:'Cột mốc hoàn thành'}
function target(n:Notice) {
  if(n.kind==='WORKSPACE_INVITED') return '/inbox'
  if(n.projectId) return '/w/'+n.workspaceId+'/p/'+n.projectId+(n.taskId?'?task='+n.taskId:'')
  return '/w/'+n.workspaceId+'/people'
}
function when(value:string) {
  const time=new Date(value)
  const mins=Math.max(0,Math.floor((Date.now()-time.getTime())/60000))
  if(mins<1)return 'Vừa xong'
  if(mins<60)return mins+' phút trước'
  if(mins<1440)return Math.floor(mins/60)+' giờ trước'
  return time.toLocaleDateString('vi-VN',{day:'numeric',month:'short',year:'numeric'})
}
export function SyncIndicator({status}:{status:SyncStatus}) {
  const live=status==='live'
  const Icon=live?Wifi:WifiOff
  const label=live?'Đồng bộ trực tiếp':status==='retrying'?'Đang kết nối lại':status==='paused'?'Tạm dừng đồng bộ':'Đang kết nối'
  return <span className="sync-indicator" data-live={live} title={label} role="status"><Icon size={14}/><span>{label}</span></span>
}
export function NotificationBell({count,open}:{count:number;open:()=>void}) {
  return <button type="button" className="glass icon notification-bell" aria-label="Thông báo" aria-description={count?count+' thông báo chưa đọc':'Không có thông báo chưa đọc'} title={count?count+' thông báo chưa đọc':'Thông báo'} onClick={open}>
    <Bell size={20}/>{count>0&&<span className="notification-number" aria-hidden="true">{count>99?'99+':count}</span>}
  </button>
}
export function NotificationCenter({compact=false,close,status}:{compact?:boolean;close?:()=>void;status:SyncStatus}) {
  const [unread,setUnread]=useState(false),[history,setHistory]=useState<number[]>([])
  const before=history.at(-1)
  const params=new URLSearchParams()
  if(unread)params.set('unread','true')
  if(before)params.set('beforeId',String(before))
  const path='/notifications'+(params.size?'?'+params:'')
  const q=useData<NotificationInbox>(path)
  const a=useAction()
  const nav=useNavigate()
  function refresh(){return cache.invalidateQueries({predicate:isNotification})}
  function mark(n:Notice,open:boolean) {
    a.run(async()=>{
      if(!n.readAt) {await api('/notifications/'+n.id+'/read','PUT'); void refresh()}
      if(open){close?.(); nav(target(n))}
    })
  }
  return <section className={'notification-center'+(compact?' compact-notifications':'')}>
    <div className="notification-toolbar">
      <div className="segments glass">
        <button type="button" aria-pressed={!unread} onClick={()=>{setUnread(false);setHistory([])}}>Tất cả</button>
        <button type="button" aria-pressed={unread} onClick={()=>{setUnread(true);setHistory([])}}>Chưa đọc {q.data?.unreadCount ? '('+q.data.unreadCount+')':''}</button>
      </div>
      <button type="button" className="soft notification-mark-all" disabled={a.busy||!q.data?.unreadCount} onClick={()=>a.run(async()=>{await api('/notifications/read-all','PUT');setHistory([]);await refresh()})}><CheckCheck size={17}/> Đọc tất cả</button>
    </div>
    <div className="notification-status"><SyncIndicator status={status}/>{q.data&&<small>{q.data.unreadCount} chưa đọc</small>}</div>
    {a.problem}
    {q.error?<Problem error={q.error} retry={q.refetch}/>:!q.data?<Loading/>:!q.data.items.length?
      <Empty icon={<InboxIcon/>} title={unread?'Bạn đã đọc hết thông báo':'Chưa có thông báo'}>Thông báo giao việc, lời mời và hoạt động dự án sẽ xuất hiện tại đây.</Empty>:
      <div className="notice-list">
        {q.data.items.map(n=>{
          const info=kinds[n.kind]
          const Icon=info?.icon||Bell
          const deadline=n.kind==='TASK_DUE_SOON'||n.kind==='TASK_OVERDUE'
          return <article key={n.id} className="notice-row" data-unread={!n.readAt}>
            <button type="button" className="notice-open" onClick={()=>mark(n,true)} disabled={a.busy}>
              <span className="notice-avatar">
                {n.actorName?<Avatar name={n.actorName} id={n.actorId} size={42}/>:<span className="notice-system"><Icon size={20}/></span>}
                <span className={'notice-kind '+(info?.tone||'neutral')}><Icon size={12}/></span>
              </span>
              <span className="notice-copy">
                <strong>{info?.title||'Thông báo'}</strong>
                <span>{deadline ? n.taskTitle : <><b>{n.actorName||'TaskFlow'}</b> {info?.verb||'đã cập nhật dự án'}.</>}</span>
                <span className="notice-target">{n.taskTitle&&!deadline?n.taskTitle:n.projectName||n.workspaceName}{n.kind==='TASK_STATUS_CHANGED'&&n.detail?' · '+(states[n.detail as Status]||n.detail):''}{deadline&&n.detail?' · '+n.detail:''}{n.kind==='AUTOMATION'&&n.detail?' · '+(automationEvent[n.detail]||'Quy tắc đã chạy'):''}</span>
                <small>{when(n.createdAt)}</small>
              </span>
              {!n.readAt&&<span className="notice-dot" aria-label="Chưa đọc"/>}
            </button>
            {!n.readAt&&<button type="button" className="icon mini notice-read" title="Đánh dấu đã đọc" aria-label={'Đánh dấu đã đọc: '+(info?.title||n.id)} disabled={a.busy} onClick={()=>mark(n,false)}><Check size={16}/></button>}
          </article>
        })}
      </div>}
    {(history.length>0||!!q.data?.nextBeforeId)&&<div className="notification-pages">
      <button type="button" className="soft" disabled={!history.length} onClick={()=>setHistory(h=>h.slice(0,-1))}><ChevronLeft size={16}/> Mới hơn</button>
      <small>Trang {history.length+1}</small>
      <button type="button" className="soft" disabled={!q.data?.nextBeforeId} onClick={()=>q.data?.nextBeforeId&&setHistory(h=>[...h,q.data!.nextBeforeId!])}>Cũ hơn <ChevronRight size={16}/></button>
    </div>}
    {compact&&<Link className="notification-all" to="/notifications" onClick={close}>Mở trung tâm thông báo <ExternalLink size={15}/></Link>}
  </section>
}
