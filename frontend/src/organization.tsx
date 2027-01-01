import { createContext, useContext, useState, type FormEvent } from 'react'
import { Check, CheckSquare, ListChecks, Pencil, Plus, Tag, Trash2, X } from 'lucide-react'
import { api, cache, useData } from './api'
import { Loading, Modal, Problem, Submit, useAction } from './ui'
import './organization.css'

const colors = {SLATE:'Xám',BLUE:'Xanh dương',CYAN:'Xanh ngọc',GREEN:'Xanh lá',AMBER:'Vàng',ROSE:'Hồng',VIOLET:'Tím',ORANGE:'Cam'} as const
type Color=keyof typeof colors
export type Label={id:number;name:string;color:Color;version:number}
type Subtask={id:number;title:string;done:boolean;version:number}
type Summary={labelIds:number[];total:number;completed:number}
export type Organization={labels:Label[];tasks:Record<string,Summary>;canManage:boolean}
type TaskOrganization={labels:Label[];labelIds:number[];subtasks:Subtask[];canEdit:boolean}
export const OrganizationContext=createContext<Organization|undefined>(undefined)
export const organizationPath=(pid:number)=>'/projects/'+pid+'/organization'
const taskPath=(tid:number)=>'/tasks/'+tid
async function refresh(pid:number,tid?:number) {
  await cache.invalidateQueries({predicate:q=>{
    const key=String(q.queryKey[0])
    return key===organizationPath(pid)||key.startsWith('/projects/'+pid+'/tasks?')||
      (tid ? key===taskPath(tid)+'/organization' : /^\/tasks\/\d+\/organization$/.test(key))||
      /\/activity(?:\?|$)/.test(key)
  }})
}
function Chip({label}:{label:Label}) {
  return <span className="org-chip" data-color={label.color}><i/>{label.name}</span>
}
function Progress({done,total,compact=false}:{done:number;total:number;compact?:boolean}) {
  if(!total)return null
  return <span className={'org-progress '+(compact?'org-progress-compact':'')} title={done+' / '+total+' việc con hoàn thành'}>
    <ListChecks size={14}/><span className="org-progress-track"><span style={{width:Math.round(100*done/total)+'%'}}/></span><span>{done}/{total}</span>
  </span>
}
export function TaskDecorations({id}:{id:number}) {
  const org=useContext(OrganizationContext), row=org?.tasks[String(id)]
  if(!row||!org)return null
  const labels=org.labels.filter(l=>row.labelIds.includes(l.id))
  return <span className="org-card-details">{labels.length>0&&<span className="org-chips">{labels.slice(0,3).map(l=><Chip key={l.id} label={l}/>)}{labels.length>3&&<span className="org-more">+{labels.length-3}</span>}</span>}
    <Progress done={row.completed} total={row.total} compact/></span>
}
function ColorPicker({value,change,disabled}:{value:Color;change:(v:Color)=>void;disabled:boolean}) {
  return <div className="org-colors" role="group" aria-label="Màu nhãn">{Object.entries(colors).map(([key,name])=><button disabled={disabled} className="org-swatch" data-color={key} type="button" key={key} title={name} aria-label={name} aria-pressed={value===key} onClick={()=>change(key as Color)}>{value===key&&<Check size={15}/>}</button>)}</div>
}
export function LabelManager({pid,close}:{pid:number;close:()=>void}) {
  const org=useData<Organization>(organizationPath(pid)), a=useAction()
  const [name,setName]=useState(''),[color,setColor]=useState<Color>('CYAN'),[edit,setEdit]=useState<Label>(),[remove,setRemove]=useState<number>()
  const manage=!!org.data?.canManage
  const clear=()=>{setName('');setColor('CYAN');setEdit(undefined);setRemove(undefined);a.clear()}
  function submit(e:FormEvent) {
    e.preventDefault()
    if(!name.trim()||!manage)return
    a.run(async()=>{
      await api('/projects/'+pid+'/labels'+(edit?'/'+edit.id:''),edit?'PUT':'POST',{name:name.trim(),color,...(edit?{version:edit.version}:{})})
      clear();await refresh(pid)
    })
  }
  return <Modal title="Nhãn dự án" close={close}>
    <div className="org-manager"><Problem error={org.error} retry={org.refetch}/>
      {!org.data&&!org.error&&<Loading/>}
      {org.data&&<>
        <p className="org-description">Dùng nhãn màu để phân loại và lọc công việc trong dự án.</p>
        {manage&&<form className="org-label-form" onSubmit={submit}>
          <b>{edit?'Chỉnh sửa nhãn':'Tạo nhãn mới'}</b>
          <label>Tên nhãn<input aria-label="Tên nhãn" required maxLength={40} value={name} onChange={e=>setName(e.target.value)} placeholder="Ví dụ: Frontend"/></label>
          <ColorPicker value={color} change={setColor} disabled={a.busy}/>
          <div className="org-form-bottom"><Chip label={{id:0,version:0,name:name.trim()||'Xem trước',color}}/><span className="grow"/>
            {edit&&<button className="soft" type="button" disabled={a.busy} onClick={clear}>Hủy sửa</button>}
            <Submit busy={a.busy} disabled={!name.trim()||(!edit&&org.data.labels.length>=50)}>{edit?'Lưu nhãn':'Tạo nhãn'}</Submit>
          </div>
        </form>}
        {a.problem}
        <div className="org-section-heading"><b>Nhãn hiện có</b><small>{org.data.labels.length}/50</small></div>
        {!org.data.labels.length&&<p className="org-empty">Chưa có nhãn nào trong dự án.</p>}
        <div className="org-label-list">{org.data.labels.map(l=><div className="org-label-row" key={l.id}>
          <Chip label={l}/><span className="grow"/>
          {manage&&<>{remove===l.id?<><small>Gỡ khỏi mọi công việc?</small><button type="button" className="soft" disabled={a.busy} onClick={()=>setRemove(undefined)}>Hủy</button><button type="button" className="dangerButton" disabled={a.busy} onClick={()=>a.run(async()=>{await api('/projects/'+pid+'/labels/'+l.id+'?version='+l.version,'DELETE');clear();await refresh(pid)})}>Xóa</button></>:<>
          <button type="button" className="icon mini" aria-label={'Sửa nhãn '+l.name} disabled={a.busy} onClick={()=>{setEdit(l);setName(l.name);setColor(l.color);setRemove(undefined);a.clear()}}><Pencil size={15}/></button>
          <button type="button" className="icon mini red" aria-label={'Xóa nhãn '+l.name} disabled={a.busy} onClick={()=>setRemove(l.id)}><Trash2 size={15}/></button></>}</>}
        </div>)}</div>
      </>}
    </div>
  </Modal>
}

export function TaskOrganizationPanel({pid,tid,locked}:{pid:number;tid:number;locked:boolean}) {
  const path=taskPath(tid),org=useData<TaskOrganization>(path+'/organization'),a=useAction()
  const [title,setTitle]=useState(''),[edit,setEdit]=useState<Subtask>(),[draft,setDraft]=useState(''),[remove,setRemove]=useState<number>()
  const data=org.data, canEdit=!!data?.canEdit&&!locked
  const [showLabels,setShowLabels]=useState(false)
  const assigned=data?.labels.filter(l=>data.labelIds.includes(l.id))||[]
  const done=data?.subtasks.filter(s=>s.done).length||0,total=data?.subtasks.length||0
  function mutate(url:string,method:string,body?:unknown,after?:()=>void) {
    a.run(async()=>{await api(url,method,body);after?.();await refresh(pid,tid)})
  }
  function update(s:Subtask,title:string,done:boolean) {
    mutate(path+'/subtasks/'+s.id,'PUT',{title,done,version:s.version},()=>{setEdit(undefined);setDraft('')})
  }
  return <section className="org-task" aria-label="Nhãn và công việc con">
    {org.error?<Problem error={org.error} retry={org.refetch}/>:!data?<Loading/>:<>
      <div className="org-task-section">
        <div className="org-section-heading"><h3><Tag size={17}/> Nhãn</h3>{canEdit&&<button type="button" className="soft org-small" aria-expanded={showLabels} onClick={()=>setShowLabels(!showLabels)}>{showLabels?<X size={14}/>:<Plus size={14}/>} {showLabels?'Đóng':'Chọn nhãn'}</button>}</div>
        <div className="org-chips">{assigned.map(l=><Chip key={l.id} label={l}/>)}{!assigned.length&&<small>Chưa gắn nhãn.</small>}</div>
        {canEdit&&showLabels&&<div className="org-label-picker">{!data.labels.length?<small>Hãy tạo nhãn trong mục Nhãn dự án trước.</small>:data.labels.map(l=>{
          const active=data.labelIds.includes(l.id)
          return <button key={l.id} type="button" className="org-label-choice" aria-label={l.name} aria-pressed={active} disabled={a.busy||(!active&&assigned.length>=12)} onClick={()=>mutate(path+'/labels/'+l.id,active?'DELETE':'PUT')}><Chip label={l}/>{active&&<Check size={15}/>}</button>
        })}</div>}
      </div>
      <div className="org-task-section">
        <div className="org-section-heading"><h3><CheckSquare size={17}/> Công việc con</h3><small>{done}/{total} hoàn thành</small></div>
        <Progress done={done} total={total}/>
        {!total&&<p className="org-empty">Chưa có công việc con.</p>}
        <div className="org-subtasks">{data.subtasks.map(s=><div className={'org-subtask '+(s.done?'is-done':'')} key={s.id}>
          <input type="checkbox" aria-label={'Hoàn thành '+s.title} checked={s.done} disabled={!canEdit||a.busy||!!edit} onChange={e=>update(s,s.title,e.target.checked)}/>
          {edit?.id===s.id?<form className="org-edit-inline" onSubmit={e=>{e.preventDefault();if(draft.trim())update(edit,draft.trim(),edit.done)}}><input aria-label="Sửa tiêu đề việc con" value={draft} maxLength={200} required onChange={e=>setDraft(e.target.value)}/><button type="submit" className="icon mini" aria-label="Lưu việc con" disabled={a.busy||!draft.trim()}><Check size={16}/></button><button className="icon mini" type="button" aria-label="Hủy sửa việc con" onClick={()=>setEdit(undefined)}><X size={16}/></button></form>:<span className="org-subtask-title">{s.title}</span>}
          {canEdit&&edit?.id!==s.id&&(remove===s.id?<><button type="button" className="soft org-small" onClick={()=>setRemove(undefined)}>Hủy</button><button className="dangerButton org-small" type="button" disabled={a.busy} onClick={()=>mutate(path+'/subtasks/'+s.id+'?version='+s.version,'DELETE',undefined,()=>setRemove(undefined))}>Xóa</button></>:<>
            <button type="button" className="icon mini" aria-label={'Sửa việc con '+s.title} disabled={a.busy||!!edit} onClick={()=>{setEdit(s);setDraft(s.title);setRemove(undefined);a.clear()}}><Pencil size={15}/></button>
            <button type="button" className="icon mini red" aria-label={'Xóa việc con '+s.title} disabled={a.busy||!!edit} onClick={()=>setRemove(s.id)}><Trash2 size={15}/></button>
          </>)}
        </div>)}</div>
        {canEdit&&total<100&&<form className="org-add-subtask" onSubmit={e=>{e.preventDefault();if(title.trim())mutate(path+'/subtasks','POST',{title:title.trim()},()=>setTitle(''))}}>
          <input aria-label="Tên việc con" placeholder="Thêm một bước thực hiện…" maxLength={200} required value={title} onChange={e=>setTitle(e.target.value)}/><button type="submit" className="soft" disabled={a.busy||!title.trim()}><Plus size={16}/> Thêm</button>
        </form>}
      </div>
      {a.problem}
    </>}
  </section>
}
