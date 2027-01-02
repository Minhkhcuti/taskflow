import { useEffect, useState } from 'react'
import { ArchiveRestore, Clock3, HardDrive, Paperclip, MessageSquare, RefreshCw, Search, ShieldAlert, Trash2 } from 'lucide-react'
import { api, useData } from './api'
import { priorities, states, type Priority, type Status } from './model'
import { Loading, Modal, Pager, Problem, refreshAll, useAction } from './ui'
import './trash.css'

type Item={id:number;title:string;status:Status;priority:Priority;deletedBy:string|null;deletedAt:string;restoreUntil:string;version:number;attachmentCount:number;commentCount:number;canRestore:boolean}
type Page={items:Item[];total:number;expired:number;fileBytes:number;page:number;size:number;canManage:boolean}
const format=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'})
const date=(s:string)=>format.format(new Date(s))
const bytes=(n:number)=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
export function ProjectTrash({pid,open}:{pid:number;open:(id:number)=>void}){
  const [search,setSearch]=useState(''),[term,setTerm]=useState(''),[expired,setExpired]=useState(false),[page,setPage]=useState(0)
  const [chosen,setChosen]=useState<{item:Item;purge:boolean}|null>(null),[confirm,setConfirm]=useState(false)
  const [result,setResult]=useState<{title:string;id:number|null}|null>(null)
  useEffect(()=>{const timer=setTimeout(()=>{setTerm(search.trim());setPage(0)},250);return()=>clearTimeout(timer)},[search])
  const path='/projects/'+pid+'/trash'
  const q=useData<Page>(path+'?'+new URLSearchParams({q:term,expiredOnly:String(expired),page:String(page),size:'20'}))
  const a=useAction()
  function select(item:Item,purge:boolean){a.clear();setConfirm(false);setChosen({item,purge})}
  function act(){
    if(!chosen||chosen.purge&&!confirm)return
    const {item,purge}=chosen
    a.run(async()=>{
      await api(path+'/'+item.id+(purge?'?version='+item.version+'&confirm=true':'/restore?version='+item.version),purge?'DELETE':'POST')
      setChosen(null);setResult({title:item.title,id:purge?null:item.id})
      if(q.data?.items.length===1&&page>0)setPage(page-1)
      await refreshAll()
    })
  }
  return <div className="trash-page">
    <section className="glass panel trash-hero"><div><span className="trash-icon"><Trash2 size={25}/></span><div><h2>Thùng rác dự án</h2><p>Khôi phục công việc đã xóa trong vòng 30 ngày.</p></div></div><button className="soft" disabled={q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={17}/> Cập nhật</button></section>
    <div className="trash-stats">
      <section className="glass panel"><span><Trash2 size={17}/> {term||expired?'Kết quả lọc':'Công việc trong thùng rác'}</span><strong>{q.data?.total??'—'}</strong></section>
      <section className="glass panel"><span><Clock3 size={17}/> Hết hạn khôi phục (tất cả)</span><strong>{q.data?.expired??'—'}</strong></section>
      <section className="glass panel"><span><HardDrive size={17}/> Dung lượng tệp đã xóa (tất cả)</span><strong>{q.data?bytes(q.data.fileBytes):'—'}</strong></section>
    </div>
    <div className="glass panel trash-note"><ShieldAlert size={19}/><p>Công việc hết hạn vẫn nằm trong thùng rác cho đến khi quản trị viên xóa vĩnh viễn. Tệp đính kèm vẫn tính vào dung lượng lưu trữ.</p></div>
    {result&&<div className="glass panel trash-result" role="status"><span>{result.id?'Đã khôi phục':'Đã xóa vĩnh viễn'} <b>{result.title}</b></span>{result.id&&<button className="soft" onClick={()=>open(result.id!)}>Mở công việc</button>}<button className="soft" onClick={()=>setResult(null)}>Đóng</button></div>}
    <section className="glass panel trash-list">
      <div className="trash-toolbar"><h3>Công việc đã xóa</h3><label className="q glass"><Search size={17}/><input type="search" aria-label="Tìm trong thùng rác" placeholder="Tìm công việc…" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="segments glass" aria-label="Lọc thùng rác"><button aria-pressed={!expired} onClick={()=>{setExpired(false);setPage(0)}}>Tất cả</button><button aria-pressed={expired} onClick={()=>{setExpired(true);setPage(0)}}>Hết hạn</button></div></div>
      {q.error?<Problem error={q.error} retry={q.refetch}/>:!q.data?<Loading/>:<>
        {!q.data.canManage&&<p className="trash-muted">Dự án hoặc workspace đã lưu trữ · Chỉ xem.</p>}
        {!q.data.items.length?<div className="trash-empty"><ArchiveRestore size={35}/><b>{term||expired?'Không có kết quả phù hợp':'Thùng rác trống'}</b><span>{term||expired?'Thử đổi bộ lọc.':'Công việc đã xóa sẽ xuất hiện tại đây.'}</span></div>:q.data.items.map(t=><article className="trash-row" key={t.id}>
          <span className="trash-item-icon"><Trash2 size={19}/></span>
          <div className="trash-main"><h4>{t.title}</h4><div className="trash-meta"><span>#{t.id}</span><span>{states[t.status]} · {priorities[t.priority]}</span><span><Paperclip size={14}/> {t.attachmentCount}</span><span><MessageSquare size={14}/> {t.commentCount}</span></div><small>{t.deletedBy||'Không rõ người xóa'} · {date(t.deletedAt)}</small></div>
          <div className="trash-deadline"><span className={'trash-status '+(t.canRestore?'':'expired')}>{t.canRestore?'Có thể khôi phục':'Hết hạn'}</span><small>Hạn: {date(t.restoreUntil)} (UTC+7)</small></div>
          {q.data.canManage&&<div className="trash-actions"><button className="soft" disabled={!t.canRestore} aria-label={'Khôi phục '+t.title} onClick={()=>select(t,false)}><ArchiveRestore size={16}/> Khôi phục</button><button className="icon trash-danger" aria-label={'Xóa vĩnh viễn '+t.title} title="Xóa vĩnh viễn" onClick={()=>select(t,true)}><Trash2 size={17}/></button></div>}
        </article>)}
        <Pager page={page} total={Math.ceil(q.data.total/q.data.size)} go={setPage}/>
      </>}
    </section>
    {chosen&&<Modal title={chosen.purge?'Xóa vĩnh viễn':'Khôi phục công việc'} close={()=>{if(!a.busy)setChosen(null)}}>
      <div className="trash-confirm"><b>{chosen.item.title}</b>{chosen.purge?<><p>Nội dung, tệp và bình luận sẽ bị xóa không thể khôi phục. Nhật ký và lịch sử thời gian vẫn được giữ lại.</p><label className="trash-check"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> Tôi hiểu thao tác này không thể hoàn tác.</label></>:<p>Công việc trở lại cuối cột trạng thái cũ cùng dữ liệu còn lưu. Liên kết phụ thuộc và cột mốc đã gỡ không được khôi phục tự động.</p>}</div>
      {a.problem}<div className="actions"><button className="soft" disabled={a.busy} onClick={()=>setChosen(null)}>Hủy</button><button className={chosen.purge?'dangerButton':'primary'} disabled={a.busy||chosen.purge&&!confirm} onClick={act}>{chosen.purge?'Xóa vĩnh viễn':'Khôi phục'}</button></div>
    </Modal>}
  </div>
}
