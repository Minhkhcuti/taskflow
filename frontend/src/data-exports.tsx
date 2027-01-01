import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownToLine, Archive, CheckCircle2, Database, FileSpreadsheet, FileText, FolderKanban, HardDrive, ListChecks, ShieldCheck, Trash2 } from 'lucide-react'
import { fileBlob, useData } from './api'
import { useSpace } from './context'
import { priorities, states } from './model'
import { Loading, Modal, Problem, useAction } from './ui'
import './data-exports.css'

type Summary={projects:number;tasks:number;deletedTasks:number;files:number;fileBytes:number;limitBytes:number}
type Receipt={name:string;size:number}
const size=(n:number)=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
function save(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function DataExports(){
  const {w,projects,projectsPending}=useSpace(),[params]=useSearchParams()
  const [project,setProject]=useState(params.get('project')||''),[status,setStatus]=useState(''),[priority,setPriority]=useState(''),[term,setTerm]=useState('')
  const [format,setFormat]=useState<'csv'|'xlsx'>('xlsx'),[files,setFiles]=useState(false),[confirm,setConfirm]=useState(false),[ack,setAck]=useState(false)
  const [receipt,setReceipt]=useState<Receipt|null>(null)
  const a=useAction(),backup=useAction(),owner=w.myRole==='OWNER',path='/workspaces/'+w.id+'/exports'
  const q=useData<Summary>(path+'/summary',owner)
  const valid=!project||projects.some(p=>String(p.id)===project)
  const tooLarge=!!q.data&&files&&q.data.fileBytes>=q.data.limitBytes
  const download=async(uri:string,name:string)=>{
    const blob=await fileBlob(uri)
    save(blob,name);setReceipt({name,size:blob.size})
  }
  function exportTasks(){
    a.run(async()=>{
      const query=new URLSearchParams({format,status,priority,q:term.trim()})
      if(project)query.set('projectId',project)
      await download(path+'/tasks?'+query,'taskflow-tasks-'+w.id+'.'+format)
    })
  }
  return <div className="export-page">
    <div className="heading export-heading"><div><h1>Xuất dữ liệu</h1><p>{w.name} · Tải dữ liệu về thiết bị của bạn.</p></div><span className="export-secure"><ShieldCheck size={17}/> Theo quyền truy cập</span></div>
    {receipt&&<div className="glass panel export-receipt" role="status"><CheckCircle2 size={21}/><div><b>Đã chuẩn bị tải xuống</b><small>{receipt.name} · {size(receipt.size)}</small></div><button className="soft" onClick={()=>setReceipt(null)}>Đóng</button></div>}
    <section className="glass panel export-section">
      <div className="export-section-head"><div className="export-symbol"><FileSpreadsheet size={24}/></div><div><h2>Xuất công việc</h2><p>Danh sách công việc chưa xóa, tối đa 20.000 dòng mỗi lần.</p></div></div>
      <div className="export-formats" role="group" aria-label="Định dạng">
        <button type="button" className="export-format" aria-pressed={format==='xlsx'} onClick={()=>setFormat('xlsx')}><FileSpreadsheet size={28}/><span><b>Excel</b><small>.xlsx · Workbook có bộ lọc</small></span><span className="export-radio"/></button>
        <button type="button" className="export-format" aria-pressed={format==='csv'} onClick={()=>setFormat('csv')}><FileText size={28}/><span><b>CSV</b><small>.csv · Tương thích Excel, Sheets</small></span><span className="export-radio"/></button>
      </div>
      <div className="export-filters">
        <label>Dự án<select value={project} onChange={e=>setProject(e.target.value)}><option value="">Tất cả dự án có quyền xem</option>{!valid&&<option value={project}>Dự án không còn khả dụng</option>}{projects.map(p=><option key={p.id} value={p.id}>{p.name}{p.status==='ARCHIVED'?' (lưu trữ)':''}</option>)}</select></label>
        <label>Trạng thái<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Tất cả</option>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Ưu tiên<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="">Tất cả</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Tìm theo tiêu đề<input type="search" value={term} maxLength={100} onChange={e=>setTerm(e.target.value)} placeholder="Từ khóa công việc…"/></label>
      </div>
      {a.problem}
      <div className="export-footer"><small>14 cột · UTF-8 · Thời gian Việt Nam UTC+7. Không gồm công việc trong thùng rác.</small><button className="primary" type="button" disabled={a.busy||backup.busy||projectsPending||!valid} onClick={exportTasks}><ArrowDownToLine size={18}/> {a.busy?'Đang tạo tệp…':format==='xlsx'?'Tải Excel':'Tải CSV'}</button></div>
    </section>
    {owner&&<section className="glass panel export-section">
      <div className="export-section-head"><div className="export-symbol"><Database size={24}/></div><div><h2>Sao lưu workspace</h2><p>Gói ZIP dữ liệu JSON nhất quán tại thời điểm xuất. Chỉ chủ sở hữu có quyền tải.</p></div></div>
      {q.error?<Problem error={q.error} retry={q.refetch}/>:!q.data?<Loading/>:<>
        <div className="export-stats">
          <div><FolderKanban size={17}/><small>Dự án</small><b>{q.data.projects}</b></div>
          <div><ListChecks size={17}/><small>Công việc</small><b>{q.data.tasks}</b></div>
          <div><Trash2 size={17}/><small>Trong thùng rác</small><b>{q.data.deletedTasks}</b></div>
          <div><HardDrive size={17}/><small>Tệp · {q.data.files}</small><b>{size(q.data.fileBytes)}</b></div>
        </div>
        <label className="export-file-option"><Archive size={23}/><span><b>Kèm nội dung tệp đính kèm</b><small>{size(q.data.fileBytes)} · Nếu tắt, vẫn xuất metadata của tệp.</small></span><input type="checkbox" checked={files} onChange={e=>setFiles(e.target.checked)}/></label>
        {tooLarge&&<p className="export-warning">Dung lượng tệp vượt giới hạn {size(q.data.limitBytes)}. Bỏ chọn để xuất dữ liệu không kèm tệp.</p>}
        <div className="export-note"><ShieldCheck size={19}/><div><b>Bảo vệ gói sao lưu</b><p>Gói chứa dữ liệu công việc, thành viên, nhật ký và thùng rác. Không chứa mật khẩu hoặc token. Lưu ở nơi an toàn; đây không phải bản sao toàn bộ PostgreSQL.</p></div></div>
        {backup.problem}
        <div className="export-footer"><small>Giới hạn dữ liệu chưa nén {size(q.data.limitBytes)} mỗi gói.</small><button className="primary" disabled={backup.busy||a.busy||tooLarge} onClick={()=>{backup.clear();setAck(false);setConfirm(true)}}><ArrowDownToLine size={18}/> {backup.busy?'Đang tạo gói…':'Tải bản sao lưu ZIP'}</button></div>
      </>}
    </section>}
    {confirm&&<Modal title="Tải bản sao lưu workspace" close={()=>{if(!backup.busy)setConfirm(false)}}>
      <p>Gói sao lưu của <b>{w.name}</b> {files?'có':'không kèm'} nội dung tệp đính kèm. Không chia sẻ gói này với người không có quyền xem dữ liệu.</p>
      <label className="export-ack"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> Tôi sẽ lưu trữ bản sao ở nơi an toàn.</label>
      {backup.problem}<div className="actions"><button className="soft" disabled={backup.busy} onClick={()=>setConfirm(false)}>Hủy</button><button className="primary" disabled={!ack||backup.busy} onClick={()=>backup.run(async()=>{await download(path+'/backup?includeFiles='+files,'taskflow-workspace-'+w.id+'-backup.zip');setConfirm(false)})}>{backup.busy?'Đang tạo gói…':'Xác nhận tải ZIP'}</button></div>
    </Modal>}
  </div>
}
