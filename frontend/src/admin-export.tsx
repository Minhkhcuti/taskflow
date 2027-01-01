import { useState } from 'react'
import { ArrowDownToLine, FileSpreadsheet, ShieldCheck } from 'lucide-react'
import { fileBlob } from './api'
import { Modal, useAction } from './ui'

export type AdminExportKind='overview'|'analytics'|'users'|'workspaces'|'projects'|'audit'|'health'
const descriptions:Record<AdminExportKind,string>={
  overview:'tổng quan hệ thống',analytics:'hoạt động theo thời gian',users:'danh sách tài khoản',
  workspaces:'danh sách không gian làm việc',projects:'danh sách dự án',audit:'nhật ký quản trị',health:'trạng thái hệ thống'
}
export function AdminExportButton({kind,q='',filter='',days=30,total,disabled=false}:{
  kind:AdminExportKind;q?:string;filter?:string;days?:number;total?:number;disabled?:boolean
}){
  const [open,setOpen]=useState(false),[format,setFormat]=useState<'xlsx'|'csv'>('xlsx')
  const [done,setDone]=useState(false)
  const action=useAction()
  function download(){
    action.run(async()=>{
      const params=new URLSearchParams({format,q,filter,days:String(days)})
      const blob=await fileBlob('/admin/exports/'+kind+'?'+params)
      const url=URL.createObjectURL(blob),a=document.createElement('a')
      a.href=url;a.download='taskflow-admin-'+kind+'.'+format
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
      setOpen(false);setDone(true)
    })
  }
  return <div className="admin-export">
    <button type="button" className="soft" aria-label={'Xuất '+descriptions[kind]} disabled={disabled||action.busy} onClick={()=>{action.clear();setDone(false);setOpen(true)}}><ArrowDownToLine size={16}/> Xuất dữ liệu</button>
    {done&&<span className="admin-export-status" role="status">Đã chuẩn bị tải xuống</span>}
    {open&&<Modal title={'Xuất '+descriptions[kind]} close={()=>{if(!action.busy)setOpen(false)}}>
      <div className="admin-export-modal">
        <div className="admin-export-info"><FileSpreadsheet size={24}/><div><b>{descriptions[kind]}</b><small>{kind==='analytics'?days+' ngày · số liệu từng ngày':total!==undefined?total.toLocaleString('vi-VN')+' kết quả theo bộ lọc · không chỉ trang hiện tại':'Ảnh chụp số liệu tại thời điểm tải'}</small></div></div>
        <label>Định dạng<select value={format} onChange={e=>setFormat(e.target.value as 'csv'|'xlsx')}><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV (.csv)</option></select></label>
        {(q||filter)&&<p className="admin-export-filter">Bộ lọc đang áp dụng{q?' · '+q:''}{filter?' · '+filter:''}</p>}
        <div className="admin-export-note"><ShieldCheck size={18}/><p>Chỉ System Admin được xuất. Tệp có thể chứa dữ liệu cá nhân; lưu ở nơi an toàn và không chia sẻ công khai.</p></div>
        {action.problem}
        <div className="actions"><button className="soft" disabled={action.busy} onClick={()=>setOpen(false)}>Hủy</button><button className="primary" disabled={action.busy||total!==undefined&&total>20000} onClick={download}><ArrowDownToLine size={17}/> {action.busy?'Đang tạo tệp…':'Tải '+format.toUpperCase()}</button></div>
        {total!==undefined&&total>20000&&<small>Hãy thu hẹp bộ lọc để xuất tối đa 20.000 dòng.</small>}
      </div>
    </Modal>}
  </div>
}
