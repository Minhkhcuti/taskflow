import { useEffect, useState, type FormEvent } from 'react'
import { Check, MessageSquare, Send, Pencil, Trash2, CalendarDays, Copy, UserRoundPlus } from 'lucide-react'
import { api, cache, ApiError, useData } from './api'
import { useSpace } from './context'
import {
  type Member,
  type Status,
  type Note,
  type Task,
  priorities,
  states,
  date,
  byId,
  writable,
} from './model'
import {
  Modal,
  Action,
  Problem,
  Loading,
  Avatar,
  Submit,
  State,
  PriorityTag,
  refreshAll,
  form,
  useAction,
} from './ui'
import { AddProjectMembers, MemberPicker } from './project-members'
import { Attachments } from './files'
import { TaskActivity } from './activity'
import { TaskOrganizationPanel } from './organization'
import { TaskTimePanel } from './time-tracking'
import { TaskPlanningPanel } from './planning'
import { TaskCustomFields } from './customization'

export function Options({ values }: { values: Record<string, string> }) {
  return (
    <>
      {Object.entries(values).map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </>
  )
}
export function Editor({
  pid,
  initial,
  initialDate,
  members,
  task,
  close,
  saved,
}: {
  pid: number
  initial?: Status
  initialDate?: string
  members: Member[]
  task?: Task
  close: () => void
  saved: () => void
}) {
  const { w } = useSpace()
  const a = useAction()
  const [start, set] = useState(task ? task.startDate || '' : initialDate || '')
  const [assignee, setAssignee] = useState('')
  const [adding, setAdding] = useState(false)
  const [addingBusy, setAddingBusy] = useState(false)
  function submit(e: FormEvent<HTMLFormElement>) {
    const v = form(e)
    if (addingBusy) return
    a.run(async () => {
      if (!v.title.trim()) throw Error('Hãy nhập tiêu đề.')
      const body = {
        title: v.title.trim(),
        description: v.description.trim() || null,
        status: v.status,
        priority: v.priority,
        startDate: v.startDate || null,
        dueDate: v.dueDate || null,
      }
      const result = task
        ? await api<Task>('/tasks/' + task.id, 'PUT', { ...body, version: task.version })
        : await api<Task>('/projects/' + pid + '/tasks', 'POST', {
            ...body,
            ...(v.assigneeId ? { assigneeId: Number(v.assigneeId) } : {}),
          })
      cache.setQueryData(['/tasks/' + result.id], result)
      saved()
      void refreshAll()
    })
  }
  const conflict = a.error instanceof ApiError && a.error.status === 409
  return (
    <form onSubmit={submit}>
      <label>
        Tiêu đề
        <input
          name="title"
          required
          placeholder="Việc cần hoàn thành…"
          maxLength={200}
          defaultValue={task?.title}
        />
      </label>
      <label>
        Mô tả
        <textarea
          rows={4}
          name="description"
          maxLength={10000}
          placeholder="Nội dung chi tiết, kết quả mong muốn…"
          defaultValue={task?.description || ''}
        />
      </label>
      <div className="pair">
        <label>
          Trạng thái
          <select name="status" defaultValue={task?.status || initial || 'TODO'}>
            <Options values={states} />
          </select>
        </label>
        <label>
          Độ ưu tiên
          <select name="priority" defaultValue={task?.priority || 'MEDIUM'}>
            <Options values={priorities} />
          </select>
        </label>
      </div>
      <div className="pair">
        <label>
          Ngày bắt đầu
          <input type="date" name="startDate" value={start} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          Hạn hoàn thành
          <input
            type="date"
            name="dueDate"
            min={start || undefined}
            defaultValue={task ? task.dueDate || '' : initialDate || ''}
          />
        </label>
      </div>
      {!task && writable(w) && (
        <div className="member-assignment">
          <b>Giao cho</b>
          <MemberPicker members={members} value={assignee} change={setAssignee} name="assigneeId" disabled={a.busy || addingBusy}/>
          <small>Chỉ thành viên của dự án mới nhận được công việc.</small>
          <button type="button" className="soft member-quick-add" aria-expanded={adding} disabled={a.busy || addingBusy} onClick={()=>setAdding(!adding)}>
            <UserRoundPlus size={16}/> {adding ? 'Ẩn thêm thành viên' : 'Thêm thành viên dự án'}
          </button>
          {adding && <AddProjectMembers pid={pid} wid={w.id} members={members} onBusy={setAddingBusy} onAdded={added=>{if(added.length===1)setAssignee(String(added[0].userId))}}/>}
        </div>
      )}
      {a.problem}
      {conflict && (
        <p>
          Dữ liệu đã thay đổi. Bản nháp vẫn ở đây để bạn sao chép. Bấm “Xem bản mới” để bỏ bản nháp
          và xem dữ liệu hiện tại.
        </p>
      )}
      <div className="actions">
        <button type="button" className="soft" onClick={close}>
          {conflict ? 'Xem bản mới' : 'Hủy'}
        </button>
        {!conflict && <Submit busy={a.busy} disabled={addingBusy}>{task ? 'Lưu thay đổi' : 'Tạo công việc'}</Submit>}
      </div>
    </form>
  )
}
function CommentForm({ path, note, done }: { path: string; note?: Note; done?: () => void }) {
  const a = useAction()
  const [value, set] = useState(note?.content || '')
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    a.run(async () => {
      await api(path, note ? 'PUT' : 'POST', { content: value.trim() })
      set('')
      done?.()
      void cache.invalidateQueries({
        queryKey: [note ? path.slice(0, path.lastIndexOf('/')) : path],
      })
    })
  }
  return (
    <form onSubmit={submit} className="commentForm">
      <textarea
        aria-label="Nội dung bình luận"
        placeholder="Viết bình luận…"
        rows={2}
        value={value}
        maxLength={5000}
        required
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') e.currentTarget.form?.requestSubmit()
        }}
      />
      {a.problem}
      <div className="actions">
        {done && (
          <button type="button" className="soft" onClick={done}>
            Hủy
          </button>
        )}
        <Submit busy={a.busy} disabled={!value.trim()}>
          {note ? 'Lưu' : 'Gửi'}
          <Send />
        </Submit>
      </div>
    </form>
  )
}
function Comments({ id, locked }: { id: number; locked: boolean }) {
  const path = '/tasks/' + id + '/comments'
  const notes = useData<Note[]>(path)
  const [edit, set] = useState<number>()
  return (
    <section className="comments">
      <h3>
        <MessageSquare />
        Bình luận {notes.data?.length ?? ''}
      </h3>
      <Problem error={notes.error} retry={notes.refetch} />
      {notes.isPending && <Loading />}
      {notes.data?.map((c) => (
        <div className="note" key={c.id}>
          <Avatar id={c.authorId} name={c.authorName} />
          <div className="grow">
            <div className="row wrap">
              <b>{c.authorName}</b>
              <small>
                {date(c.createdAt, true)} ·{' '}
                {new Date(c.createdAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </div>
            {edit === c.id ? (
              <CommentForm path={path + '/' + c.id} note={c} done={() => set(undefined)} />
            ) : (
              <div className="prose">{c.content}</div>
            )}
          </div>
          {!locked && c.canEdit && (
            <button
              className="icon mini"
              title="Sửa bình luận"
              aria-label="Sửa bình luận"
              onClick={() => set(c.id)}
            >
              <Pencil />
            </button>
          )}
          {!locked && c.canDelete && (
            <Action
              path={path + '/' + c.id}
              method="DELETE"
              className="icon mini red"
              label="Xóa bình luận"
              confirm="Xóa bình luận này?"
            >
              <Trash2 />
            </Action>
          )}
        </div>
      ))}
      {!locked && <CommentForm path={path} />}
    </section>
  )
}
function Assignment({
  t,
  members,
  busy,
  save,
}: {
  t: Task
  members: Member[]
  busy: boolean
  save: (id: number | null) => void
}) {
  const [user, pick] = useState(String(t.assigneeId ?? ''))
  const { w } = useSpace()
  const [adding, setAdding] = useState(false)
  const [addingBusy, setAddingBusy] = useState(false)
  return (
    <div className="member-assignment">
      <MemberPicker members={members} value={user} change={pick} disabled={busy || addingBusy}/>
      {writable(w) && <button type="button" className="soft member-quick-add" disabled={busy || addingBusy} aria-expanded={adding} onClick={()=>setAdding(!adding)}><UserRoundPlus size={16}/> {adding?'Ẩn thêm thành viên':'Thêm thành viên dự án'}</button>}
      {adding && <AddProjectMembers pid={t.projectId} wid={w.id} members={members} onBusy={setAddingBusy} onAdded={added=>{if(added.length===1)pick(String(added[0].userId))}}/>}
      {user !== String(t.assigneeId ?? '') && (
        <button className="soft" disabled={busy || addingBusy} onClick={() => save(user ? Number(user) : null)}>
          Lưu phân công
        </button>
      )}
    </div>
  )
}
export function Details({
  pid,
  id,
  locked,
  members,
  close,
  openTask,
}: {
  pid: number
  id: number
  locked: boolean
  members: Member[]
  close: () => void
  openTask: (id:number)=>void
}) {
  const path = '/tasks/' + id
  const { data: t, error, refetch } = useData<Task>(path)
  const [draft, set] = useState<Task>()
  const [copied, copy] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => copy(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  const a = useAction()
  const person = t && byId(members, t.assigneeId)
  function change(update: { status: string } | { assigneeId: number | null }) {
    a.run(async () => {
      const state = 'status' in update
      await cache.cancelQueries({ queryKey: [path] })
      const next = await api<Task>(
        path + (state ? '/status' : '/assignee'),
        state ? 'PATCH' : 'PUT',
        { ...update, version: t?.version },
      )
      cache.setQueryData([path], next)
      void refreshAll()
    })
  }
  return (
    <Modal title={(draft ? 'Sửa công việc' : 'Công việc') + ' #' + id} close={close} wide>
      {draft ? (
        <Editor
          pid={pid}
          members={members}
          task={draft}
          close={() => set(undefined)}
          saved={() => set(undefined)}
        />
      ) : error ? (
        <Problem error={error} retry={refetch} />
      ) : !t ? (
        <Loading />
      ) : t.projectId !== pid ? (
        <p>Công việc không thuộc dự án này.</p>
      ) : (
        <>
          <h2 className="taskTitle">{t.title}</h2>
          <div className="row wrap">
            <PriorityTag t={t} />
            {t.canEdit && !locked ? (
              <select
                className="compact"
                disabled={a.busy}
                value={t.status}
                onChange={(e) => change({ status: e.target.value })}
                aria-label="Trạng thái nhanh"
              >
                <Options values={states} />
              </select>
            ) : (
              <State value={t.status} />
            )}
            <span className="grow" />
            <button
              className="icon"
              title={copied ? 'Đã sao chép liên kết' : 'Sao chép liên kết'}
              aria-label={copied ? 'Đã sao chép liên kết' : 'Sao chép liên kết'}
              onClick={() =>
                a.run(async () => {
                  await navigator.clipboard.writeText(location.href)
                  copy(true)
                })
              }
            >
              {copied ? <Check /> : <Copy />}
            </button>
            {t.canEdit && !locked && (
              <button disabled={a.busy} className="soft" onClick={() => set(t)}>
                <Pencil />
                Sửa
              </button>
            )}
            {t.canDelete && !locked && (
              <Action
                disabled={a.busy}
                className="icon red"
                label="Xóa công việc"
                confirm={'Chuyển “' + t.title + '” vào thùng rác? Có thể khôi phục trong 30 ngày. Liên kết phụ thuộc và cột mốc sẽ bị gỡ.'}
                path={path + '?version=' + t.version}
                method="DELETE"
                after={close}
              >
                <Trash2 />
              </Action>
            )}
          </div>
          {a.problem}
          <div className="meta">
            <div>
              <small>Người phụ trách</small>
              {t.canAssign && !locked ? (
                <Assignment
                  busy={a.busy}
                  save={(assigneeId) => change({ assigneeId })}
                  t={t}
                  members={members}
                  key={t.version}
                />
              ) : (
                <span className="row">
                  <Avatar revision={members.find(m=>m.userId===t.assigneeId)?.avatarRevision} name={person} id={t.assigneeId} />
                  {person || 'Chưa giao'}
                </span>
              )}
            </div>
            <div>
              <small>Thời gian</small>
              <span className="row">
                <CalendarDays />
                {t.startDate ? date(t.startDate, true) : '—'} →{' '}
                {t.dueDate ? date(t.dueDate, true) : 'Chưa đặt hạn'}
              </span>
            </div>
          </div>
          <h3>Mô tả</h3>
          <p className="prose">{t.description || 'Chưa có mô tả.'}</p>
          <small>
            Tạo bởi {byId(members, t.creatorId) || 'thành viên #' + t.creatorId} ·{' '}
            {date(t.createdAt, true)}
          </small>
          <TaskCustomFields pid={pid} tid={id} locked={locked || !t.canEdit}/>
          <TaskOrganizationPanel pid={pid} tid={id} locked={locked || !t.canEdit}/>
          <TaskPlanningPanel pid={pid} tid={id} locked={locked || !t.canEdit} open={openTask}/>
          <TaskTimePanel key={id} taskId={id} locked={locked || !t.canEdit}/>
          <Attachments taskId={id} locked={locked || !t.canEdit}/>
          <Comments id={id} locked={locked} />
          <TaskActivity taskId={id}/>
        </>
      )}
    </Modal>
  )
}
