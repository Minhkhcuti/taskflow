import { useState, type FormEvent } from 'react'
import { api, useData } from './api'
import { type Space, type Member, type Me, writable } from './model'
import { Modal, form, useAction, Submit, refreshAll, Loading, Problem } from './ui'
import { TemplatePicker, templatesPath, type Template } from './customization'
import { MemberChoices, addProjectMembers } from './project-members'

export function EntityForm({
  close,
  space,
  entity,
  created,
}: {
  close: () => void
  space?: Space
  entity?: Space
  created?: (w: Space) => void
}) {
  const a = useAction()
  const noun = space ? 'dự án' : 'không gian'
  const picking = !!space && !entity && writable(space)
  const candidates = useData<Member[]>('/workspaces/' + (space?.id || 0) + '/members', picking)
  const me = useData<Me>('/users/me', picking)
  const available = (candidates.data || []).filter(m => m.userId !== me.data?.id)
  const [template, setTemplate] = useState<Template|null>(null)
  const [nameDraft, setNameDraft] = useState(entity?.name??'')
  const [descriptionDraft, setDescriptionDraft] = useState(entity?.description??'')
  function selectTemplate(next:Template|null) {
    if (!nameDraft || nameDraft===template?.name) setNameDraft(next?.name??'')
    if (!descriptionDraft || descriptionDraft===template?.description) setDescriptionDraft(next?.description??'')
    setTemplate(next)
  }
  const [selected, select] = useState<number[]>([])
  const [project, setProject] = useState<Space>()
  const [remaining, setRemaining] = useState<number[]>([])
  function finish(result: Space) { created?.(result); close() }
  function dismiss() { if (a.busy) return; if (project) finish(project); else close() }
  async function add(result: Space, ids: number[]) {
    const batch = await addProjectMembers(result.id, ids)
    setRemaining(batch.failed.map(f => f.id))
    await refreshAll()
    if (batch.failed.length) throw Error('Dự án đã được tạo. Chưa thêm được: ' + batch.failed.map(f => (available.find(m => m.userId === f.id)?.fullName || '#' + f.id) + ' (' + f.message + ')').join(' · '))
    finish(result)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    const { name, description } = form(e)
    a.run(async () => {
      if (!name.trim()) throw Error('Hãy nhập tên ' + noun + '.')
      const url = space
        ? entity
          ? '/projects/' + entity.id
          : '/workspaces/' + space.id + '/projects'
        : '/workspaces' + (entity ? '/' + entity.id : '')
      const result = await api<Space>(template && picking ? templatesPath(space!.id)+'/'+template.id+'/instantiate' : url, entity ? 'PUT' : 'POST', {
        name: name.trim(),
        description: description.trim() || null,
      })
      if (picking) {
        setProject(result)
        await add(result, selected)
      } else {
        await refreshAll()
        finish(result)
      }
    })
  }
  return (
    <Modal title={(entity ? 'Chỉnh sửa ' : 'Tạo ') + noun} close={dismiss}>
      {project ? <div className="member-project-create">
        <p role="status">Dự án đã được tạo: <strong>{project.name}</strong>.</p>
        {a.problem}
        <div className="actions">
          <button type="button" className="soft" disabled={a.busy} onClick={()=>finish(project)}>Mở dự án</button>
          {!!remaining.length && <button type="button" className="primary" disabled={a.busy} onClick={()=>a.run(()=>add(project,remaining))}>Thử thêm lại</button>}
        </div>
      </div> : <form onSubmit={submit}>
        {picking && <TemplatePicker wid={space!.id} selected={template?.id??null} change={selectTemplate} disabled={a.busy}/>}
        <label>
          Tên {noun}
          <input
            name="name"
            required
            maxLength={100}
            value={nameDraft} onChange={e=>setNameDraft(e.target.value)}
            placeholder={space ? 'Ví dụ, Website mùa hè' : 'Ví dụ, Studio Thiết kế'}
          />
        </label>
        <label>
          Mô tả
          <textarea
            name="description"
            maxLength={space ? 2000 : 1000}
            value={descriptionDraft} onChange={e=>setDescriptionDraft(e.target.value)}
            placeholder="Mục tiêu và cách cả nhóm làm việc…"
            rows={4}
          />
        </label>
        {picking && <div className="member-project-create">
          <b>Thành viên dự án (tùy chọn)</b>
          <p>Người tạo được thêm tự động. Chọn thêm người từ không gian làm việc.</p>
          <Problem error={candidates.error || me.error} retry={()=>{void candidates.refetch(); void me.refetch()}}/>
          {candidates.isPending || me.isPending ? <Loading/> : candidates.data && me.data && <MemberChoices members={available} selected={selected} change={select} disabled={a.busy}/>}
        </div>}
        {a.problem}
        <div className="actions">
          <button type="button" className="soft" disabled={a.busy} onClick={dismiss}>
            Hủy
          </button>
          <Submit busy={a.busy}>{entity ? 'Lưu thay đổi' : 'Tạo ' + noun}</Submit>
        </div>
      </form>}
    </Modal>
  )
}
