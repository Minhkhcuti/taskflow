import {lazy,Suspense} from 'react'
import { useEffect, useRef, useState } from 'react'
import { Camera, Download, File, FileImage, FileText, FileSpreadsheet, Eye, Image, Paperclip, Plus, Search, ArrowUpRight, Trash2, UploadCloud, X, LoaderCircle } from 'lucide-react'
import { api, cache, fileBlob, uploadFile, useData, errorText } from './api'
import { type Me, date } from './model'
import { Avatar, Loading, Problem, Pager, Modal, useAction } from './ui'
import './files.css'

const WordReader=lazy(()=>import('./word-reader'))
const OfficeView=lazy(()=>import('./office-view').then(m=>({default:m.OfficeView})))
const MiB=1024*1024
const types='.png,.jpg,.jpeg,.pdf,.txt,.csv,.docx,.xlsx,.pptx'
type Attachment={id:number;filename:string;mediaType:string;sizeBytes:number;uploaderId:number;uploaderName:string;createdAt:string}
type Listing={items:Attachment[];usedBytes:number;maxBytes:number;maxFiles:number;canWrite:boolean}
const formatSize=(n:number)=>n<1024?n+' B':n<MiB?(n/1024).toFixed(n<10240?1:0)+' KB':(n/MiB).toFixed(1)+' MB'
const extension=(name:string)=>name.split('.').pop()?.toLowerCase()||''
const previewable=(f:Attachment)=>['png','jpg','jpeg','pdf','txt','csv','docx','xlsx','pptx'].includes(extension(f.filename))
const picture=(f:Attachment)=>f.mediaType==='image/jpeg'||f.mediaType==='image/png'
function kind(f:Attachment){
  if(picture(f))return FileImage
  if(['xlsx','csv'].includes(extension(f.filename)))return FileSpreadsheet
  if(['pdf','docx','txt'].includes(extension(f.filename)))return FileText
  return File
}
function validate(file:File,avatar=false){
  if(!file.size||file.size>(avatar?2:10)*MiB)throw Error('Tệp phải có dung lượng từ 1 byte đến '+(avatar?2:10)+' MB.')
  if(avatar?!['png','jpg','jpeg'].includes(extension(file.name)):!types.split(',').includes('.'+extension(file.name)))throw Error('Định dạng tệp không được hỗ trợ.')
}
function useObjectUrl(blob:Blob|undefined){
  const [url,set]=useState('')
  useEffect(()=>{
    if(!blob){set('');return}
    const next=URL.createObjectURL(blob);set(next)
    return()=>URL.revokeObjectURL(next)
  },[blob])
  return url
}
type Preview={path:string;word?:string;id:number;name:string;blob?:Blob;text?:string}
async function loadPreview(path:string,f:Attachment):Promise<Preview>{
  const name=f.filename,ext=extension(name)
  if(ext==='docx'){
    try{
      const {readWord}=await import('./office-view')
      const blob=await fileBlob(path+'/download')
      const basic=await readWord(blob)
      return {path,id:f.id,name,blob:basic.simple?undefined:blob,...basic}
    }catch{
      const data=await api<{text:string}>(path+'/preview')
      return {path,id:f.id,name,text:data.text}
    }
  }
  const blob=await fileBlob(path+'/download')
  if(ext==='txt'||ext==='csv')return {path,id:f.id,name,text:await blob.slice(0,2*MiB).text()+(blob.size>2*MiB?'\n… (chỉ xem 2 MB đầu)':'')}
  return {path,id:f.id,name,blob:new Blob([blob],{type:f.mediaType})}
}
function FilePreview({preview,close}:{preview:Preview;close?:()=>void}){
  const office=['xlsx','pptx'].includes(extension(preview.name))
  const url=useObjectUrl(office||preview.word?undefined:preview.blob)
  const panel=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(close)panel.current?.scrollIntoView({block:'nearest'})},[preview.id])
  return <div ref={panel} className="attachment-preview studio-file-preview">{close&&<header><b>{preview.name}</b><button type="button" className="icon mini" aria-label="Đóng xem trước" onClick={close}><X size={17}/></button></header>}
    {(!preview.word||!preview.blob)&&!location.pathname.startsWith('/reader/')&&<a className="soft reader-link" href={'/reader'+preview.path} target="_blank" rel="noopener">Mở trong tab mới ↗</a>}
    {preview.word&&preview.blob?<Suspense fallback={<Loading/>}><WordReader key={preview.path} blob={preview.blob} path={preview.path} fallback={preview.word}/></Suspense>:preview.word?<article className="tf-word" dangerouslySetInnerHTML={{__html:preview.word}}/>:preview.blob&&office?<Suspense fallback={<span>Đang đọc…</span>}><OfficeView key={preview.id} blob={preview.blob} name={preview.name} taskPath={preview.path.slice(0,preview.path.lastIndexOf("/"))} slides={extension(preview.name)==='pptx'}/></Suspense>:preview.text!==undefined?<><small>{extension(preview.name)==='docx'?'Xem nội dung văn bản Word · không giữ toàn bộ định dạng':'Xem nội dung văn bản'}</small><pre>{preview.text||'Không có văn bản.'}</pre></>:url&&extension(preview.name)==='pdf'?<><iframe title={'Xem PDF '+preview.name} src={url} sandbox=""/><small>Nếu trình duyệt không hiển thị PDF, hãy dùng Tải xuống.</small></>:url?<img src={url} alt={preview.name}/>:null}
  </div>
}
export function AvatarSettings({me}:{me:Me}){
  const input=useRef<HTMLInputElement>(null)
  const [pending,setPending]=useState<File>()
  const [message,setMessage]=useState('')
  const [remove,setRemove]=useState(false)
  const action=useAction()
  const preview=useObjectUrl(pending)
  function select(file?:File){
    if(!file)return
    setMessage('');action.clear()
    try{validate(file,true);setPending(file)}catch(e){setPending(undefined);setMessage(errorText(e))}
  }
  async function update(file?:File){
    const next=file?await uploadFile<Me>('/users/me/avatar',file,'PUT'):await api<Me>('/users/me/avatar','DELETE')
    cache.setQueryData(['/users/me'],next)
    void cache.invalidateQueries({predicate:q=>/^\/(workspaces|projects)(\/|$)/.test(String(q.queryKey[0]))})
    setPending(undefined);setRemove(false);setMessage(file?'Đã cập nhật ảnh đại diện.':'Đã xóa ảnh đại diện.')
  }
  return <div className="avatar-settings">
    <div className="avatar-settings-row">
      <span className="avatar-preview-wrap">{preview?<img className="avatar-preview" src={preview} alt="Ảnh đại diện xem trước"/>:<Avatar id={me.id} revision={me.avatarRevision} name={me.fullName} size={72}/>}<span className="avatar-camera"><Camera size={13}/></span></span>
      <div className="avatar-settings-identity"><h2>{me.fullName}</h2><small>Tham gia {date(me.createdAt,true)}</small><small>JPG hoặc PNG · tối đa 2 MB</small></div>
    </div>
    <input ref={input} type="file" accept=".png,.jpg,.jpeg" aria-label="Chọn ảnh đại diện" className="file-input" tabIndex={-1} disabled={action.busy} onChange={e=>{select(e.target.files?.[0]);e.target.value=''}}/>
    <div className="row wrap">
      <button type="button" className="soft" disabled={action.busy} onClick={()=>input.current?.click()}><Camera size={16}/> Đổi ảnh</button>
      {pending?<><button type="button" className="primary" disabled={action.busy} onClick={()=>action.run(()=>update(pending))}>{action.busy&&<LoaderCircle className="spin" size={15}/>} Lưu ảnh</button><button type="button" className="soft" disabled={action.busy} onClick={()=>setPending(undefined)}>Hủy</button></>:me.avatarRevision&&<button type="button" className="soft red" disabled={action.busy} onClick={()=>setRemove(!remove)}><Trash2 size={15}/> Xóa ảnh</button>}
    </div>
    {remove&&<div className="file-confirm"><span>Xóa ảnh đại diện hiện tại?</span><button type="button" className="soft red" disabled={action.busy} onClick={()=>action.run(()=>update())}>Xác nhận xóa</button><button type="button" className="soft" onClick={()=>setRemove(false)}>Hủy</button></div>}
    {message&&<small role="status">{message}</small>}{action.problem}
  </div>
}
export function Attachments({taskId,locked}:{taskId:number;locked:boolean}){
  const path='/tasks/'+taskId+'/attachments'
  const {data,error,refetch}=useData<Listing>(path)
  const input=useRef<HTMLInputElement>(null)
  const action=useAction()
  const [drag,setDrag]=useState(false)
  const [progress,setProgress]=useState('')
  const [confirm,setConfirm]=useState<number>()
  const [preview,setPreview]=useState<Preview>()
  const canWrite=!!data?.canWrite&&!locked
  const full=!!data&&(data.items.length>=data.maxFiles||data.usedBytes>=data.maxBytes)
  useEffect(()=>{if(preview&&!data?.items.some(x=>x.id===preview.id))setPreview(undefined)},[data,preview])
  function add(files:File[]){
    if(!canWrite||action.busy||full||!files.length)return
    void action.run(async()=>{
      let uploaded=0
      setProgress('')
      try{
        if(files.length>5)throw Error('Chọn tối đa 5 tệp mỗi lượt tải lên.')
        files.forEach(f=>validate(f))
        if(data&&(data.items.length+files.length>data.maxFiles||data.usedBytes+files.reduce((n,f)=>n+f.size,0)>data.maxBytes))throw Error('Vượt giới hạn lưu trữ của công việc.')
        for(const file of files){
          setProgress('Đang tải '+(uploaded+1)+'/'+files.length+' · '+file.name)
          await uploadFile<Attachment>(path,file)
          uploaded++
        }
        setProgress('Đã tải lên '+uploaded+' tệp.')
      }catch(e){setProgress(uploaded?'Đã tải thành công '+uploaded+'/'+files.length+' tệp.':'');throw e}
      finally{void cache.invalidateQueries({predicate:q=>q.queryKey[0]===path||/^\/projects\/\d+\/files\?/.test(String(q.queryKey[0]))})}
    })
  }
  function download(f:Attachment,previewOnly=false){
    void action.run(async()=>{
      if(previewOnly){setPreview(await loadPreview(path+'/'+f.id,f));return}
      const blob=await fileBlob(path+'/'+f.id+'/download')
      saveBlob(blob,f.filename)
    })
  }
  function remove(f:Attachment){
    void action.run(async()=>{
      await api(path+'/'+f.id,'DELETE')
      setConfirm(undefined);if(preview?.id===f.id)setPreview(undefined)
      void cache.invalidateQueries({predicate:q=>q.queryKey[0]===path||/^\/projects\/\d+\/files\?/.test(String(q.queryKey[0]))})
    })
  }
  return <section className="attachment-panel" aria-label="Tệp đính kèm">
    <header className="attachment-heading"><div><h3><Paperclip size={18}/> Tệp đính kèm {data&&<span className="attachment-count">{data.items.length}</span>}</h3><small>Tài liệu và hình ảnh của công việc</small></div>
      {canWrite&&<button type="button" className="soft" disabled={action.busy||full} onClick={()=>input.current?.click()}><Plus size={16}/> Thêm tệp</button>}
    </header>
    {error?<Problem error={error} retry={refetch}/>:!data?<Loading/>:<>
      <div className="attachment-usage"><span>{formatSize(data.usedBytes)} / {formatSize(data.maxBytes)} · {data.items.length}/{data.maxFiles} tệp</span><progress aria-label="Dung lượng tệp công việc" value={data.usedBytes} max={data.maxBytes}/></div>
      {canWrite&&<><input ref={input} type="file" multiple accept={types} className="file-input" tabIndex={-1} aria-label="Chọn tệp đính kèm" disabled={action.busy||full} onChange={e=>{add(Array.from(e.target.files||[]));e.target.value=''}}/>
      <button type="button" className="attachment-drop" data-drag={drag} disabled={action.busy||full} onClick={()=>input.current?.click()} onDragOver={e=>{e.preventDefault();if(!action.busy&&!full)setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);add(Array.from(e.dataTransfer.files))}}><UploadCloud size={23}/><span><b>{full?'Đã đạt giới hạn lưu trữ':'Kéo thả hoặc chọn tệp'}</b><small>PDF, Office, TXT/CSV, JPG/PNG · 10 MB/tệp</small></span></button></>}
      {!data.items.length&&<p className="attachment-empty">Chưa có tệp đính kèm.</p>}
      <div className="attachment-list">{data.items.map(f=>{const Icon=kind(f);return <div key={f.id} className="attachment-item">
        <div className="attachment-row"><span className={'attachment-icon file-'+extension(f.filename)}><Icon size={21}/></span><div className="attachment-name"><button type="button" className="studio-file-name" disabled={action.busy} onClick={()=>download(f,true)}>{f.filename}</button><small>{formatSize(f.sizeBytes)} · {f.uploaderName} · {date(f.createdAt,true)}</small></div>
        {previewable(f)&&<button type="button" className="icon mini" aria-label={(picture(f)?'Xem ảnh ':'Xem trước ')+f.filename} title="Xem trước" disabled={action.busy} onClick={()=>download(f,true)}>{picture(f)?<Image size={17}/>:<Eye size={17}/>}</button>}
        <button type="button" className="icon mini" aria-label={'Tải xuống '+f.filename} title="Tải xuống" disabled={action.busy} onClick={()=>download(f)}><Download size={17}/></button>
        {canWrite&&<button type="button" className="icon mini red" aria-label={'Xóa tệp '+f.filename} title="Xóa tệp" disabled={action.busy} onClick={()=>setConfirm(confirm===f.id?undefined:f.id)}><Trash2 size={16}/></button>}</div>
        {confirm===f.id&&canWrite&&<div className="file-confirm"><span>Xóa tệp này vĩnh viễn?</span><button type="button" className="soft red" disabled={action.busy} onClick={()=>remove(f)}>Xác nhận xóa</button><button type="button" className="soft" onClick={()=>setConfirm(undefined)}>Hủy</button></div>}
      </div>})}</div>
      {preview&&<FilePreview preview={preview} close={()=>setPreview(undefined)}/>}
    </>}
    {progress&&<small className="attachment-progress" role="status">{action.busy&&<LoaderCircle size={13} className="spin"/>}{progress}</small>}
    {action.problem}
  </section>
}

type ProjectFile={file:Attachment;taskId:number;taskTitle:string}
type ProjectFilePage={items:ProjectFile[];total:number;totalBytes:number;matching:number;page:number;size:number}
export function ProjectFiles({projectId,open,createDocument,embedded=false}:{projectId:number;open:(id:number)=>void;createDocument?:(id:number)=>void;embedded?:boolean}){
  const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(0)
  const a=useAction()
  const [preview,setPreview]=useState<Preview>()
  const path='/projects/'+projectId+'/files?'+new URLSearchParams({q:query,page:String(page)})
  const {data,error,refetch}=useData<ProjectFilePage>(path)
  useEffect(()=>{const timer=setTimeout(()=>{setQuery(search.trim());setPage(0)},220);return()=>clearTimeout(timer)},[search])
  useEffect(()=>{if(data&&page>0&&page>=Math.ceil(data.matching/data.size))setPage(Math.max(0,Math.ceil(data.matching/data.size)-1))},[data,page])
  function importDocument(){
    if(!preview?.text||!createDocument)return
    void a.run(async()=>{
      const content=preview.text!.split(/\r?\n/).map(line=>'<p>'+(line?line.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'):'<br/>')+'</p>').join('')
      if(new TextEncoder().encode(content).length>262144)throw Error('Tài liệu quá dài. Hãy tải xuống tệp gốc.')
      const created=await api<{id:number}>('/projects/'+projectId+'/documents','POST',{title:preview.name.replace(/\.[^.]+$/,'').slice(0,200)||'Tài liệu nhập',content})
      void cache.invalidateQueries({queryKey:['/projects/'+projectId+'/documents']})
      setPreview(undefined);createDocument(created.id)
    })
  }
  function download(row:ProjectFile){
    void a.run(async()=>{
      const blob=await fileBlob('/tasks/'+row.taskId+'/attachments/'+row.file.id+'/download')
      saveBlob(blob,row.file.filename)
    })
  }
  return <section className={embedded?"studio-attached project-file-library":"glass project-file-library"} aria-label="Thư viện tệp dự án">
    <header className="project-file-heading"><div><h2><Paperclip size={21}/> {embedded?'Tệp từ công việc':'Tệp dự án'}</h2><p>{data?data.total+' tệp · '+formatSize(data.totalBytes)+' lưu trữ':'Tệp đính kèm trong các công việc'}</p></div>
      <label className="q glass"><Search size={17}/><input type="search" aria-label="Tìm tệp hoặc công việc" value={search} maxLength={180} placeholder="Tìm tệp hoặc công việc…" onChange={e=>setSearch(e.target.value)}/></label>
    </header>
    {error?<Problem error={error} retry={refetch}/>:!data?<Loading/>:<>
      {data.items.length===0?<div className="project-files-empty"><Paperclip size={27}/><b>{query?'Không tìm thấy tệp':'Dự án chưa có tệp'}</b><small>{query?'Thử tìm theo tên tệp hoặc công việc.':'Mở một công việc để thêm tài liệu và hình ảnh.'}</small></div>:<div className="attachment-list">
        {data.items.map(row=>{const f=row.file,Icon=kind(f);return <div key={f.id} className="attachment-item project-file-item"><div className="attachment-row">
          <span className={'attachment-icon file-'+extension(f.filename)}><Icon size={21}/></span>
          <div className="attachment-name">{previewable(f)?<button type="button" className="studio-file-name" disabled={a.busy} title={f.filename} onClick={()=>void a.run(async()=>setPreview(await loadPreview('/tasks/'+row.taskId+'/attachments/'+f.id,f)))}>{f.filename}</button>:<b title={f.filename}>{f.filename}</b>}<small>{formatSize(f.sizeBytes)} · {f.uploaderName} · {date(f.createdAt,true)}</small><button type="button" className="project-file-task" onClick={()=>open(row.taskId)}><ArrowUpRight size={13}/> {row.taskTitle}</button></div>
          <button type="button" className="soft project-file-open" onClick={()=>open(row.taskId)}>Mở công việc</button>
          {previewable(f)&&<button type="button" className="soft project-file-preview-button" disabled={a.busy} aria-label={'Xem trước '+f.filename} onClick={()=>void a.run(async()=>setPreview(await loadPreview('/tasks/'+row.taskId+'/attachments/'+f.id,f)))}><Eye size={17}/><span>Xem trước</span></button>}
          <button type="button" className="icon mini" disabled={a.busy} aria-label={'Tải xuống '+f.filename} onClick={()=>download(row)}><Download size={17}/></button>
        </div></div>})}
      </div>}
      {data.matching>data.size&&<Pager page={page} total={Math.ceil(data.matching/data.size)} go={setPage}/>}
    </>}
    {preview&&<Modal title={preview.name} wide close={()=>setPreview(undefined)}><FilePreview preview={preview}/>{createDocument&&preview.text&&extension(preview.name)!=='csv'&&<div className="studio-import"><small>Tạo bản chỉnh sửa từ nội dung văn bản, giữ nguyên tệp gốc. Không sao chép định dạng Word.</small><button type="button" className="soft" disabled={a.busy} onClick={importDocument}><FileText size={16}/> Tạo bản soạn thảo</button></div>}{a.problem}</Modal>}
    {!preview&&a.problem}
  </section>
}
function saveBlob(blob:Blob,filename:string){
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a');link.href=url;link.download=filename
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function FileReaderPage({task,file}:{task:string;file:string}){
  const path='/tasks/'+task+'/attachments'
  const {data,error,refetch}=useData<Listing>(path)
  const item=data?.items.find(f=>String(f.id)===file)
  const [preview,set]=useState<Preview>(),[problem,warn]=useState('')
  useEffect(()=>{
    if(!item)return
    let active=true
    document.title=item.filename+' · TaskFlow'
    loadPreview(path+'/'+file,item).then(v=>{if(active)set(v)}).catch(e=>{if(active)warn(errorText(e))})
    return()=>{active=false}
  },[item,path,file])
  return <main className="tf-reader"><header><b>TaskFlow</b><strong>{item?.filename}</strong>
    {item&&<button className="soft" onClick={()=>void fileBlob(path+'/'+file+'/download').then(b=>saveBlob(b,item.filename)).catch(e=>warn(errorText(e)))}>Tải bản gốc</button>}</header>
    {error?<Problem error={error} retry={refetch}/>:data&&!item?'Không tìm thấy tệp.':problem|| (preview?<FilePreview preview={preview}/>:<Loading/>)}</main>
}
