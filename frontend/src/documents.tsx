import {liveEditor} from './live-editor'
import {DocumentRoom} from './document-room'
import { useEffect, useRef, useState } from 'react'
import { Minus, Maximize2, Subscript, Superscript, Archive, ArrowLeft, Bold, Check, Clock, FileText, Italic, List, ListOrdered, AlignLeft, AlignCenter, AlignRight, AlignJustify, Plus, Printer, Redo2, Save, Search, Strikethrough, Underline, Undo2, Download, RotateCcw, Table2, Paperclip, RemoveFormatting, type LucideIcon } from 'lucide-react'
import { api, ApiError, cache, errorText, fileBlob, useData } from './api'
import { Loading, Problem } from './ui'
import './studio.css'
import { ProjectFiles } from './files'
type Summary={id:number;title:string;version:number;archived:boolean;updatedAt:string;updatedBy:string|null}
type Doc=Summary&{content:string;liveState?:string}
type Draft={title:string;content:string}
const tags=new Set(['p','div','br','h1','h2','h3','ul','ol','li','strong','b','em','i','u','s','strike','sup','sub','blockquote','pre','span','table','tbody','thead','tfoot','tr','td','th'])
const colors=['#172536','#334155','#64748b','#0e7490','#0f766e','#b45309','#b91c1c','#7c3aed','#000000','#ffffff']
const pointSizes=[10,11,12,14,16,18,24]
const sizes=['12px','14px','16px','18px','20px','24px','28px','32px','36px',...pointSizes.map(n=>n+'pt')]
const fontNames=['Arial','Calibri','Times New Roman','Georgia','Verdana','Courier New','Cambria','Tahoma','Garamond','Segoe UI','Trebuchet MS']
const fontFamily=(value:string)=>fontNames.find(n=>n.toLowerCase()===value.replace(/["']/g,'').trim().toLowerCase())?.toLowerCase()||''
const highlights=['#fff2a8','#d1fae5','#dbeafe','#fce7f3','#e9d5ff','#ffffff']
const leading=['1','1.15','1.5','2']
const safeText=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function colorHex(color:string){
  const m=color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/)
  return m?'#'+m.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):color.toLowerCase()
}
// Reconstruct permitted HTML instead of trusting either paste or a server string.
function markup(root:HTMLElement):string{
  function walk(n:Node):string{
    if(n.nodeType===Node.TEXT_NODE)return safeText(n.textContent||'')
    if(!(n instanceof HTMLElement))return ''
    const native=n.tagName.toLowerCase(),tag=native==='font'?'span':native
    if(['script','style','iframe','object','embed','svg','math','img','video','audio'].includes(native))return ''
    const children=Array.from(n.childNodes).map(walk).join('')
    if(!tags.has(tag))return children
    const style:string[]=[]
    const align=n.style.textAlign||n.getAttribute('align')||''
    if(['left','center','right','justify'].includes(align))style.push('text-align:'+align)
    const color=colorHex(n.style.color||n.getAttribute('color')||'')
    if(colors.includes(color))style.push('color:'+color)
    const size=n.style.fontSize||(pointSizes[Number(n.getAttribute('size'))-1]?pointSizes[Number(n.getAttribute('size'))-1]+'pt':'')
    if(sizes.includes(size))style.push('font-size:'+size)
    const family=fontFamily(n.style.fontFamily||n.getAttribute('face')||'')
    if(family)style.push('font-family:'+family)
    const highlight=colorHex(n.style.backgroundColor||'')
    if(highlights.includes(highlight))style.push('background-color:'+highlight)
    if(leading.includes(n.style.lineHeight))style.push('line-height:'+n.style.lineHeight)
    if(['bold','normal','400','700'].includes(n.style.fontWeight))style.push('font-weight:'+n.style.fontWeight)
    if(['italic','normal'].includes(n.style.fontStyle))style.push('font-style:'+n.style.fontStyle)
    const decoration=n.style.textDecorationLine||n.style.textDecoration
    if(['underline','line-through','underline line-through','none'].includes(decoration))style.push('text-decoration:'+decoration)
    return tag==='br'?'<br/>':'<'+tag+(style.length?' style="'+style.join(';')+'"':'')+'>'+children+'</'+tag+'>'
  }
  return Array.from(root.childNodes).map(walk).join('')||'<p><br/></p>'
}
function safeContent(html:string){
  const template=document.createElement('template')
  template.innerHTML=html
  const div=document.createElement('div')
  div.append(template.content.cloneNode(true))
  return markup(div)
}
const stamp=(s:string)=>new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(s))
function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function ProjectDocuments({pid,locked,admin,openFiles,openTask}:{pid:number;locked:boolean;admin:boolean;openFiles:()=>void;openTask:(id:number)=>void}){
  const path='/projects/'+pid+'/documents'
  const library=useData<Summary[]>(path)
  const [selected,setSelected]=useState<Doc>(),[q,setQ]=useState(''),[archived,setArchived]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  async function open(id?:number){
    if(busy)return
    setError('');setBusy(true)
    try{
      const doc=id?await api<Doc>(path+'/'+id):await api<Doc>(path,'POST',{title:'Tài liệu chưa đặt tên',content:'<p><br/></p>'})
      setSelected(doc);void library.refetch()
    }catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  const items=(library.data||[]).filter(d=>d.archived===archived&&d.title.toLocaleLowerCase('vi').includes(q.trim().toLocaleLowerCase('vi')))
  return selected?<DocumentEditor key={selected.id} doc={selected} path={path} locked={locked} admin={admin} back={()=>{setSelected(undefined);void library.refetch()}}/>:
    <div className="studio-library-layout"><section className="glass studio-library"><header className="studio-library-head"><div><h2><FileText size={22}/> Tài liệu dự án</h2><p>Văn bản soạn thảo và tệp đính kèm của dự án.</p></div><div className="studio-library-actions"><button type="button" className="soft" onClick={openFiles}><Paperclip size={17}/> Xem tất cả tệp</button>{!locked&&<button className="primary" disabled={busy} onClick={()=>void open()}><Plus size={18}/> Tạo tài liệu</button>}</div></header>
      <div className="studio-library-tools"><label className="studio-doc-search"><Search size={16}/><input aria-label="Tìm tài liệu" placeholder="Tìm theo tên…" value={q} onChange={e=>setQ(e.target.value)}/></label><div className="segments"><button aria-pressed={!archived} onClick={()=>setArchived(false)}>Đang dùng</button><button aria-pressed={archived} onClick={()=>setArchived(true)}>Lưu trữ</button></div></div>
      {error&&<p className="studio-error" role="alert">{error}</p>}{library.error?<Problem error={library.error} retry={library.refetch}/>:!library.data?<Loading/>:!items.length?<div className="studio-library-empty"><FileText size={32}/><h3>{q?'Không tìm thấy tài liệu':archived?'Không có tài liệu lưu trữ':'Chưa có tài liệu soạn thảo'}</h3>{!q&&!archived&&<p>Tạo văn bản mới hoặc mở tệp đã tải lên trong mục bên dưới.</p>}</div>:<div className="studio-doc-list">{items.map(d=><button key={d.id} className="studio-doc-card" disabled={busy} onClick={()=>void open(d.id)}><span className="studio-doc-icon"><FileText size={24}/></span><span><strong>{d.title}</strong><small>{stamp(d.updatedAt)} {d.updatedBy?'· '+d.updatedBy:''}</small></span><span className="studio-doc-version">v{d.version}</span></button>)}</div>}
    </section><ProjectFiles projectId={pid} open={openTask} embedded createDocument={locked?undefined:id=>void open(id)}/></div>
}
function Tool({icon:Icon,label,command,disabled}:{icon:LucideIcon;label:string;command:()=>void;disabled:boolean}){
  return <button type="button" title={label} aria-label={label} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={command}><Icon size={17}/></button>
}
function DocumentEditor({doc,path,locked,admin,back}:{doc:Doc;path:string;locked:boolean;admin:boolean;back:()=>void}){
  const [base,setBase]=useState(doc),[title,setTitle]=useState(doc.title),[dirty,setDirty]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false),[words,setWords]=useState(0),[,setRevision]=useState(0),[zoom,setZoom]=useState(100)
  const editor=useRef<HTMLDivElement>(null),draft=useRef<Draft>({title:doc.title,content:doc.content}),version=useRef(doc.version),working=useRef(false),alive=useRef(true),live=useRef<ReturnType<typeof liveEditor>|null>(null),savedTitle=useRef(doc.title)
  const typingAt=useRef(0),unsaved=useRef(false)
  const [ribbon,setRibbon]=useState('Soạn thảo'),[rows,setRows]=useState(3),[cols,setCols]=useState(2)
  const [needle,find]=useState(''),[replacement,replace]=useState(''),[notice,setNotice]=useState('')
  const readOnly=locked||base.archived
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  function count(){setWords((editor.current?.innerText||'').trim().split(/\s+/).filter(Boolean).length)}
  function reset(d:Doc){
    if(!editor.current)return
    live.current?.destroy()
    live.current=null
    unsaved.current=false
    const content=safeContent(d.content)
    try{
      live.current=liveEditor(editor.current,content,d.liveState,locked||d.archived,()=>update(draft.current.title))
    }catch{
      setError('Không đọc được trạng thái đồng bộ. Hãy tải lại trang.')
      return
    }
    draft.current={title:d.title,content};savedTitle.current=d.title;version.current=d.version
    setBase(d);setTitle(d.title);setDirty(false);setError('');setConflict(false);count()
  }
  useEffect(()=>{reset(doc);return()=>{live.current?.destroy();live.current=null}},[doc,locked])
  function update(nextTitle:string){
    if(!live.current)return
    unsaved.current=true;typingAt.current=Date.now()
    draft.current={title:nextTitle,content:markup(live.current.content())}
    setDirty(true);setRevision(n=>n+1);count()
  }
  function integrate(next:Doc){
    if(!live.current||next.version<=version.current)return false
    if(!unsaved.current&&(next.archived!==base.archived||!next.liveState)){reset(next);return true}
    if(next.archived||!next.liveState)return false
    if(draft.current.title!==savedTitle.current&&next.title!==savedTitle.current&&next.title!==draft.current.title)return false
    live.current.merge(next.liveState)
    const name=draft.current.title===savedTitle.current?next.title:draft.current.title
    savedTitle.current=next.title
    draft.current={title:name,content:markup(live.current.content())}
    version.current=next.version;setTitle(name);setBase(next);count()
    return true
  }
  useEffect(()=>{
    if(!dirty&&!saving)return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return()=>window.removeEventListener('beforeunload',warn)
  },[dirty,saving])
  async function save(){
    if(working.current||readOnly||conflict)return
    if(!draft.current.title.trim()){setError('Nhập tên tài liệu.');return}
    if(new TextEncoder().encode(draft.current.content).length>262144){setError('Tài liệu vượt quá 256 KB nội dung.');return}
    if(!live.current)return
    const snapshot={...draft.current,liveState:live.current.snapshot()}
    if(snapshot.liveState.length>2097152){setError('Dữ liệu cộng tác vượt 2 MB. Hãy xuất bản nháp HTML.');return}
    working.current=true;setSaving(true);setError('')
    try{
      const next=await api<Doc>(path+'/'+doc.id,'PUT',{...snapshot,version:version.current})
      savedTitle.current=next.title;version.current=next.version
      if(alive.current){setBase(next);unsaved.current=draft.current.title!==snapshot.title||live.current?.snapshot()!==snapshot.liveState;setDirty(unsaved.current)}
      void cache.invalidateQueries({queryKey:[path]})
    }catch(e){
      if(alive.current&&e instanceof ApiError&&e.status===409){
        try{
          const latest=await api<Doc>(path+'/'+doc.id)
          if(alive.current&&integrate(latest)){setRevision(n=>n+1);return}
        }catch{/* Retain the local draft on failure. */}
        setConflict(true)
      }
      if(alive.current)setError(errorText(e))
    }
    finally{working.current=false;if(alive.current)setSaving(false)}
  }
  // Debounced autosave; edits made during an in-flight request are saved on the next cycle.
  useEffect(()=>{
    if(!dirty||saving||error||conflict||readOnly)return
    const timer=setTimeout(()=>void save(),520)
    return()=>clearTimeout(timer)
  },[dirty,saving,error,conflict,readOnly])
  useEffect(()=>{
    const click=(e:MouseEvent)=>{
      if(!dirty&&!saving)return
      const t=e.target as HTMLElement
      if(t.closest('.studio-editor'))return
      const link=t.closest('a[href],.studio-view-nav button,.sidebar button,.dashboard-sidebar button')
      if(link&&!window.confirm('Tài liệu có thay đổi chưa lưu. Rời trang?')){e.preventDefault();e.stopPropagation()}
    }
    document.addEventListener('click',click,true)
    return()=>document.removeEventListener('click',click,true)
  },[dirty,saving])
  function command(name:string,value?:string){if(!readOnly)live.current?.command(name,value)}
  async function receive(v:number){
    if(v<=version.current||working.current)return
    const next=await api<Doc>(path+'/'+doc.id)
    if(alive.current&&!working.current&&next.version>version.current&&!integrate(next)){
      setConflict(true);setError('Tài liệu đã thay đổi. Hãy tải bản nháp trước khi tải lại.')
    }
  }
  function findNext(change=false){
    if(needle)setNotice(live.current?.find(needle,change?replacement:undefined)||'')
  }
  async function refresh(){if(dirty&&!window.confirm('Bỏ thay đổi chưa lưu và tải bản trên máy chủ?'))return;try{reset(await api<Doc>(path+'/'+doc.id))}catch(e){setError(errorText(e))}}
  async function archive(){
    if(dirty||saving||working.current||!window.confirm(base.archived?'Khôi phục tài liệu?':'Chuyển tài liệu vào lưu trữ?'))return
    setSaving(true);working.current=true
    try{reset(await api<Doc>(path+'/'+doc.id+'/archive','PUT',{version:version.current,archived:!base.archived}));void cache.invalidateQueries({queryKey:[path]})}
    catch(e){setError(errorText(e))}finally{setSaving(false);working.current=false}
  }
  function exportHtml(){const body=live.current?markup(live.current.content()):draft.current.content;download(new Blob(['<!doctype html><html lang="vi"><meta charset="utf-8"><title>'+safeText(title)+'</title><body style="font:16px Arial;max-width:750px;margin:48px auto">'+body+'</body></html>'],{type:'text/html;charset=utf-8'}),(title.trim()||'TaskFlow')+'.html')}
  function print(){window.print()}
  async function word(){try{download(await fileBlob(path+'/'+doc.id+'/word'),(base.title.trim()||'TaskFlow')+'.docx')}catch(e){setError(errorText(e))}}
  const tools:[LucideIcon,string,string][]=[[Undo2,'Hoàn tác','undo'],[Redo2,'Làm lại','redo'],[Bold,'In đậm','bold'],[Italic,'In nghiêng','italic'],[Underline,'Gạch chân','underline'],[Strikethrough,'Gạch ngang','strikeThrough'],[Subscript,'Chỉ số dưới','subscript'],[Superscript,'Chỉ số trên','superscript'],[AlignLeft,'Căn trái','justifyLeft'],[AlignCenter,'Căn giữa','justifyCenter'],[AlignRight,'Căn phải','justifyRight'],[AlignJustify,'Căn đều','justifyFull'],[List,'Danh sách dấu đầu dòng','insertUnorderedList'],[ListOrdered,'Danh sách đánh số','insertOrderedList'],[RemoveFormatting,'Xóa định dạng','removeFormat']]
  return <section className="studio-editor glass">
    <header className="studio-editor-head"><button className="icon" aria-label="Về thư viện tài liệu" onClick={()=>{if((!dirty&&!saving)||window.confirm('Rời tài liệu khi chưa lưu xong?'))back()}}><ArrowLeft size={19}/></button><div className="studio-title"><input aria-label="Tên tài liệu" maxLength={200} value={title} readOnly={readOnly} onChange={e=>{setTitle(e.target.value);update(e.target.value)}}/><span role="status">{readOnly?<Archive size={13}/>:saving?<Clock size={13}/>:dirty?<Clock size={13}/>:<Check size={13}/>} {readOnly?'Chỉ xem':saving?'Đang lưu…':dirty?'Chưa lưu':'Đã lưu'} · v{base.version}</span></div><button className="soft" onClick={exportHtml} title="Xuất HTML"><Download size={17}/><span>HTML</span></button><button className="soft" title="Tải Word (.docx)" disabled={dirty||saving} onClick={()=>void word()}><FileText size={17}/><span>Word</span></button><button className="soft" onClick={print} title="In hoặc lưu PDF"><Printer size={17}/><span>PDF</span></button>{!readOnly&&<button className="primary" disabled={!dirty||saving||conflict} onClick={()=>void save()}><Save size={17}/> Lưu</button>}{admin&&!locked&&<button className="icon" title={base.archived?'Khôi phục':'Lưu trữ'} aria-label={base.archived?'Khôi phục tài liệu':'Lưu trữ tài liệu'} disabled={dirty||saving} onClick={()=>void archive()}>{base.archived?<RotateCcw size={18}/>:<Archive size={18}/>}</button>}</header>
    {error&&<div className="studio-error" role="alert">{error} {conflict&&<><button className="soft" onClick={()=>void refresh()}>Tải bản mới</button><button className="soft" onClick={exportHtml}>Tải bản nháp HTML</button></>}{!conflict&&dirty&&<button className="soft" onClick={()=>void save()}>Thử lại</button>}</div>}
    <DocumentRoom live={live} url={path+'/'+doc.id} typingAt={typingAt} receive={receive} version={base.version} clean={safeContent}/>
    {!readOnly&&<div role="navigation" className="doc-ribbon" aria-label="Công cụ tài liệu">{['Soạn thảo','Chèn','Tìm và thay thế','Hiển thị'].map(tab=><button key={tab} aria-pressed={ribbon===tab} onClick={()=>setRibbon(tab)}>{tab}</button>)}</div>}
    {!readOnly&&ribbon==='Chèn'&&<div className="studio-format doc-extra">
      <label>Hàng <input type="number" min={1} max={20} value={rows} onChange={e=>setRows(Math.min(20,Math.max(1,Math.floor(+e.target.value))))}/></label>
      <label>Cột <input type="number" min={1} max={10} value={cols} onChange={e=>setCols(Math.min(10,Math.max(1,Math.floor(+e.target.value))))}/></label>
      <button onClick={()=>command('insertHTML','<table><tbody>'+('<tr>'+'<td><br></td>'.repeat(cols)+'</tr>').repeat(rows)+'</tbody></table><p><br></p>')}>Chèn bảng</button>
      <button onClick={()=>command('insertText',new Date().toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}))}>Ngày hôm nay</button>
      {['✓','→','•','±','©','°'].map(c=><button key={c} onClick={()=>command('insertText',c)}>{c}</button>)}
    </div>}
    {!readOnly&&ribbon==='Tìm và thay thế'&&<div className="studio-format doc-extra"><input aria-label="Từ cần tìm" placeholder="Từ cần tìm" value={needle} onChange={e=>{find(e.target.value);setNotice('')}}/><input aria-label="Thay bằng" placeholder="Thay bằng" value={replacement} onChange={e=>replace(e.target.value)}/><button disabled={!needle} onClick={()=>findNext()}>Tìm tiếp</button><button disabled={!needle} onClick={()=>findNext(true)}>Thay thế</button><small>{notice}</small></div>}
    {!readOnly&&ribbon==='Hiển thị'&&<div className="studio-format doc-extra">{[75,90,100,110,125].map(n=><button key={n} aria-pressed={zoom===n} onClick={()=>setZoom(n)}>{n}%</button>)}<button onClick={()=>window.print()}>In trang</button><small>{words} từ · {editor.current?.innerText.length||0} ký tự</small></div>}
    {!readOnly&&ribbon==='Soạn thảo'&&<div className="studio-format"  role="toolbar" aria-label="Định dạng văn bản"><div className="doc-group"><select aria-label="Kiểu đoạn" defaultValue="" onChange={e=>{command('formatBlock',e.target.value);e.target.value=''}}><option value="" disabled>Kiểu đoạn</option><option value="p">Văn bản</option><option value="h1">Tiêu đề 1</option><option value="h2">Tiêu đề 2</option><option value="h3">Tiêu đề 3</option><option value="blockquote">Trích dẫn</option></select><select aria-label="Phông chữ" defaultValue="" onChange={e=>{command('fontName',e.target.value);e.target.value=''}}><option value="" disabled>Phông chữ</option>{fontNames.map(n=><option key={n} value={n}>{n}</option>)}</select><select aria-label="Cỡ chữ" defaultValue="" onChange={e=>{command('fontSize',e.target.value);e.target.value=''}}><option value="" disabled>Cỡ chữ</option>{pointSizes.map((n,i)=><option key={n} value={i+1}>{n} pt</option>)}</select></div><div className="doc-group"><select aria-label="Màu chữ" defaultValue="" onChange={e=>{command('foreColor',e.target.value);e.target.value=''}}><option value="" disabled>Màu chữ</option>{['Mực đen','Xám đậm','Xám','Xanh biển','Xanh ngọc','Cam','Đỏ','Tím'].map((x,i)=><option key={x} value={colors[i]}>{x}</option>)}</select><select aria-label="Tô sáng" defaultValue="" onChange={e=>{command('backColor',e.target.value);e.target.value=''}}><option value="" disabled>Tô sáng</option>{['Vàng','Xanh lá','Xanh dương','Hồng','Tím','Không tô'].map((n,i)=><option key={n} value={highlights[i]}>{n}</option>)}</select><select aria-label="Giãn dòng" defaultValue="" onChange={e=>{command('lineHeight',e.target.value);e.target.value=''}}><option value="" disabled>Giãn dòng</option>{leading.map(n=><option key={n} value={n}>{n}</option>)}</select></div><div className="doc-group"><Tool icon={Table2} label="Chèn bảng 3 × 2" disabled={false} command={()=>command('insertHTML','<table><tbody><tr><td>Tiêu đề 1</td><td>Tiêu đề 2</td></tr><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>')}/>{tools.map(([Icon,label,c])=><Tool key={c} icon={Icon} label={label} command={()=>command(c)} disabled={false}/>)}</div></div>}
    <div className="studio-paper-zone"><div className="studio-ruler" aria-hidden="true"></div><div style={{zoom:zoom/100}} ref={editor} className="studio-paper" onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();void save()}}}/></div>
    <footer className="studio-editor-foot">
      <span><strong>{words}</strong> từ · v{base.version}</span>
      <div className="document-scale">
        <button type="button" aria-label="Thu nhỏ trang" disabled={zoom<=50} onClick={()=>setZoom(Math.max(50,zoom-5))}><Minus size={15}/></button>
        <input type="range" min={50} max={175} step={5} value={zoom} aria-label="Thu phóng văn bản" onChange={e=>setZoom(+e.target.value)}/>
        <button type="button" aria-label="Phóng to trang" disabled={zoom>=175} onClick={()=>setZoom(Math.min(175,zoom+5))}><Plus size={15}/></button>
        <button type="button" title="Đặt lại 100%" onClick={()=>setZoom(100)}>{zoom}%</button>
        {document.fullscreenEnabled&&<button type="button" title="Chế độ tập trung" onClick={e=>void (document.fullscreenElement?document.exitFullscreen():e.currentTarget.closest('.studio-editor')?.requestFullscreen())?.catch(()=>{})}><Maximize2 size={15}/></button>}
      </div>
      <span>{base.updatedBy?base.updatedBy+' · ':''}{stamp(base.updatedAt)}</span></footer>
  </section>
}
