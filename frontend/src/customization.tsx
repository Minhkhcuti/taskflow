import { useState } from 'react'
import { CalendarDays, CheckSquare, ChevronRight, ClipboardList, Hash, Layers3, ListChecks, Plus, Save, SlidersHorizontal, TextCursorInput, Trash2 } from 'lucide-react'
import { api, cache, useData } from './api'
import { Loading, Modal, Problem, Submit, useAction, form } from './ui'
import './customization.css'

type Kind = 'TEXT'|'NUMBER'|'DATE'|'SELECT'|'CHECKBOX'
type Field = {id:number;name:string;kind:Kind;options:string[];version:number}
type Value = {fieldId:number;value:string|null;version:number}
type Definitions = {fields:Field[];canManage:boolean}
type TaskFields = {fields:Field[];values:Value[];canEdit:boolean}
export type Template = {id:number;name:string;description:string|null;taskCount:number;fieldCount:number;labelCount:number}
const kinds = {TEXT:{label:'Văn bản',Icon:TextCursorInput},NUMBER:{label:'Số',Icon:Hash},DATE:{label:'Ngày',Icon:CalendarDays},SELECT:{label:'Lựa chọn',Icon:ListChecks},CHECKBOX:{label:'Checkbox',Icon:CheckSquare}}
export const templatesPath=(wid:number)=>'/workspaces/'+wid+'/project-templates'
const projectPath=(pid:number)=>'/projects/'+pid+'/custom-fields'
const taskPath=(tid:number)=>'/tasks/'+tid+'/custom-fields'
async function refreshFields(pid:number) {
  await cache.invalidateQueries({predicate:q=>q.queryKey[0]===projectPath(pid)||/^\/tasks\/\d+\/custom-fields$/.test(String(q.queryKey[0]))||String(q.queryKey[0]).includes('/activity')})
}
function FieldDefinition({field,pid,editable}:{field:Field;pid:number;editable:boolean}) {
  const a=useAction(), [draft,setDraft]=useState<{name:string;version:number}>()
  const Icon=kinds[field.kind].Icon
  return <div className="customDefinition">
    <span className="customIcon"><Icon size={17}/></span>
    <div className="customDefinitionBody">
      {draft?<form className="customInline" onSubmit={e=>{e.preventDefault();a.run(async()=>{await api(projectPath(pid)+'/'+field.id,'PUT',draft);setDraft(undefined);await refreshFields(pid)})}}>
        <input aria-label={'Tên trường '+field.name} maxLength={60} required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
        <Submit busy={a.busy}>Lưu</Submit><button type="button" className="soft" onClick={()=>setDraft(undefined)} disabled={a.busy}>Hủy</button>
      </form>:<><b>{field.name}</b><small>{kinds[field.kind].label}{field.options.length?' · '+field.options.join(', '):''}</small></>}
      {a.problem}
    </div>
    {editable&&!draft&&<div className="row"><button className="soft" onClick={()=>setDraft({name:field.name,version:field.version})}>Đổi tên</button><button className="icon" aria-label={'Xóa trường '+field.name} disabled={a.busy} onClick={()=>{if(window.confirm('Xóa trường "'+field.name+'" và toàn bộ giá trị của trường này?')) a.run(async()=>{await api(projectPath(pid)+'/'+field.id+'?version='+field.version,'DELETE');await refreshFields(pid)})}}><Trash2 size={16}/></button></div>}
  </div>
}
export function CustomizationDialog({pid,wid,name,close,locked}:{pid:number;wid:number;name:string;close:()=>void;locked:boolean}) {
  const q=useData<Definitions>(projectPath(pid)), a=useAction(), save=useAction()
  const [kind,setKind]=useState<Kind>('TEXT'),[tab,setTab]=useState<'fields'|'template'>('fields'),[created,setCreated]=useState('')
  const editable=!!q.data?.canManage&&!locked
  return <Modal title="Tùy chỉnh dự án" close={()=>{if(!a.busy&&!save.busy)close()}} wide>
    <div className="segments glass customTabs" aria-label="Tùy chỉnh"><button aria-pressed={tab==='fields'} onClick={()=>setTab('fields')}><SlidersHorizontal size={16}/> Trường tùy chỉnh</button><button aria-pressed={tab==='template'} onClick={()=>setTab('template')}><Layers3 size={16}/> Mẫu dự án</button></div>
    {q.isPending?<Loading/>:q.error?<Problem error={q.error} retry={q.refetch}/>:tab==='fields'?<>
      <div className="customHeader"><div><h3>Trường công việc</h3><small>Thêm dữ liệu riêng cho mọi công việc trong dự án.</small></div><span className="customCount">{q.data?.fields.length||0}/20</span></div>
      <div className="customList">{q.data?.fields.length?q.data.fields.map(f=><FieldDefinition key={f.id} field={f} pid={pid} editable={editable}/>):<div className="customEmpty">Chưa có trường tùy chỉnh.</div>}</div>
      {editable&&<form className="customCreate" onSubmit={e=>{const target=e.currentTarget,v=form(e);a.run(async()=>{await api(projectPath(pid),'POST',{name:v.name,kind,options:kind==='SELECT'?v.options.split('\n').map(s=>s.trim()).filter(Boolean):[]});target.reset();setKind('TEXT');await refreshFields(pid)})}}>
        <h3><Plus size={17}/> Thêm trường</h3>
        <label>Tên trường<input name="name" required maxLength={60} placeholder="Ví dụ: Story points"/></label>
        <div className="customKinds" role="group" aria-label="Kiểu dữ liệu">{Object.entries(kinds).map(([key,v])=><button type="button" className="soft" key={key} aria-pressed={kind===key} onClick={()=>setKind(key as Kind)}><v.Icon size={18}/>{v.label}</button>)}</div>
        {kind==='SELECT'&&<label>Lựa chọn (mỗi dòng một giá trị)<textarea name="options" required rows={3} maxLength={1600} placeholder={'Thiết kế\nPhát triển\nKiểm thử'}/></label>}
        {a.problem}<div className="actions"><Submit busy={a.busy} disabled={(q.data?.fields.length||0)>=20}>Thêm trường</Submit></div>
      </form>}
    </>:<div className="customTemplateSave">
      <span className="customIcon large"><Layers3 size={25}/></span><h3>Lưu dự án thành mẫu</h3>
      <p>Khởi tạo dự án mới nhanh hơn với các trường, nhãn, công việc và checklist hiện có.</p>
      <div className="customIncludes"><div><CheckSquare size={16}/> Sao chép tiêu đề, mô tả, ưu tiên và nhãn</div><div><CheckSquare size={16}/> Sao chép định nghĩa trường và checklist chưa hoàn thành</div><div><ChevronRight size={16}/> Tất cả công việc mới ở trạng thái Cần làm</div></div>
      <small>Không sao chép thành viên, thời hạn, giá trị trường, tệp, bình luận, phụ thuộc, cột mốc, timer hay tự động hóa. Mẫu chỉ thuộc không gian làm việc này.</small>
      {editable?<form onSubmit={e=>{const v=form(e);save.run(async()=>{const t=await api<Template>('/projects/'+pid+'/project-templates','POST',{name:v.name});setCreated(t.name);await cache.invalidateQueries({queryKey:[templatesPath(wid)]})})}}>
        <label>Tên mẫu<input name="name" maxLength={100} required defaultValue={(name+' – Mẫu').slice(0,100)} /></label>
        {save.problem}{created&&<p role="status" className="customSuccess">Đã lưu mẫu “{created}”. Chọn mẫu khi tạo dự án mới.</p>}
        <div className="actions"><Submit busy={save.busy}><Save size={16}/> Lưu mẫu</Submit></div>
      </form>:<p>Chỉ quản trị viên workspace có thể lưu mẫu khi dự án đang mở.</p>}
    </div>}
  </Modal>
}
function ValueEditor({field,value,tid,pid,editable}:{field:Field;value?:Value;tid:number;pid:number;editable:boolean}) {
  const a=useAction(), [draft,setDraft]=useState<{value:string;version:number}>()
  const current=value?.value??'', text=draft?.value??current, version=value?.version??0
  const stale=!!draft&&draft.version!==version
  const Icon=kinds[field.kind].Icon
  const change=(v:string)=>setDraft({value:v,version:draft?.version??version})
  const label=field.name
  return <div className="customValue">
    <div className="customValueLabel"><Icon size={16}/><b>{label}</b></div>
    {!editable?<span className="customReadValue">{current===''?'—':field.kind==='CHECKBOX'?(current==='true'?'Có':'Không'):current}</span>:<div className="customValueEdit">
      {field.kind==='SELECT'||field.kind==='CHECKBOX'?<select aria-label={label} value={text} onChange={e=>change(e.target.value)} disabled={a.busy}><option value="">Chưa đặt</option>{field.kind==='SELECT'?field.options.map(o=><option key={o} value={o}>{o}</option>):<><option value="true">Có</option><option value="false">Không</option></>}</select>:<input aria-label={label} type={field.kind==='DATE'?'date':'text'} inputMode={field.kind==='NUMBER'?'decimal':undefined} maxLength={1000} value={text} onChange={e=>change(e.target.value)} disabled={a.busy} placeholder={field.kind==='NUMBER'?'0':'Chưa đặt'}/>}
      {draft&&<div className="row"><button className="soft" disabled={a.busy} onClick={()=>setDraft(undefined)}>Hủy</button><button className="primary" disabled={a.busy||stale} aria-label={'Lưu '+label} onClick={()=>a.run(async()=>{
        const result=await api<Value>(taskPath(tid)+'/'+field.id,'PUT',{value:text||null,version:draft.version})
        cache.setQueryData<TaskFields>([taskPath(tid)],old=>old&&({...old,values:[...old.values.filter(v=>v.fieldId!==field.id),result]}))
        setDraft(undefined);await refreshFields(pid)
      })}>Lưu</button></div>}
      {stale&&<small role="alert">Giá trị đã thay đổi. Hủy bản nháp để tải dữ liệu mới.</small>}{a.problem}
    </div>}
  </div>
}
export function TaskCustomFields({pid,tid,locked}:{pid:number;tid:number;locked:boolean}) {
  const q=useData<TaskFields>(taskPath(tid))
  return <section className="customTaskPanel"><div className="customHeader"><div><h3><SlidersHorizontal size={17}/> Trường tùy chỉnh</h3></div></div>
    {q.isPending?<Loading/>:q.error?<Problem error={q.error} retry={q.refetch}/>:q.data?.fields.length?q.data.fields.map(f=><ValueEditor key={tid+':'+f.id} field={f} value={q.data?.values.find(v=>v.fieldId===f.id)} tid={tid} pid={pid} editable={!!q.data?.canEdit&&!locked}/>):<small>Chưa có trường. Quản lý tại Tùy chỉnh dự án.</small>}
  </section>
}
export function TemplatePicker({wid,selected,change,disabled}:{wid:number;selected:number|null;change:(t:Template|null)=>void;disabled:boolean}) {
  const q=useData<Template[]>(templatesPath(wid)),a=useAction()
  return <section className="customTemplatePicker">
    <div className="customHeader"><div><h3><Layers3 size={17}/> Khởi tạo dự án</h3><small>Chọn mẫu hoặc bắt đầu với dự án trống.</small></div></div>
    <button type="button" className="customTemplateChoice" aria-pressed={selected===null} disabled={disabled||a.busy} onClick={()=>change(null)}><span className="customIcon"><Plus size={18}/></span><span><b>Dự án trống</b><small>Bắt đầu từ đầu</small></span></button>
    {q.isPending?<Loading/>:q.error?<Problem error={q.error} retry={q.refetch}/>:<div className="customTemplates">{q.data?.map(t=><div className="customTemplateRow" key={t.id}>
      <button type="button" className="customTemplateChoice" aria-pressed={selected===t.id} disabled={disabled||a.busy} onClick={()=>change(t)}><span className="customIcon"><ClipboardList size={18}/></span><span><b>{t.name}</b><small>{t.taskCount} việc · {t.fieldCount} trường · {t.labelCount} nhãn</small></span></button>
      <button type="button" className="icon" aria-label={'Xóa mẫu '+t.name} disabled={disabled||a.busy} onClick={()=>{if(window.confirm('Xóa mẫu "'+t.name+'"? Dự án đã tạo từ mẫu không bị ảnh hưởng.'))a.run(async()=>{await api(templatesPath(wid)+'/'+t.id,'DELETE');if(selected===t.id)change(null);await q.refetch()})}}><Trash2 size={16}/></button>
    </div>)}</div>}
    {a.problem}
  </section>
}
