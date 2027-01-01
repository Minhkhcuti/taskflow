import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  ArrowDown,
  ArrowUp,
  List,
  Columns3,
  Plus,
  Search,
  SlidersHorizontal,
  Settings2,
  RefreshCw,
  Archive,
  AlignLeft,
  CheckCircle2,
  UserRoundPlus,
  CalendarDays,
  CalendarRange,
  ChartGantt,
  Paperclip,
  History,
  Tag,
  Repeat2,
  Trash2,
  Flag,
  Zap,
} from 'lucide-react'
import { api, cache, useData } from './api'
import {
  type Board,
  type Project,
  type Task,
  type Member,
  type Page,
  type Status,
  states,
  priorities,
  byId,
  writable,
} from './model'
import { useSpace } from './context'
import {
  Loading,
  Problem,
  Empty,
  Avatar,
  Dot,
  PriorityTag,
  Due,
  State,
  Pager,
  Modal,
  useAction,
} from './ui'
import { Details, Editor, Options } from './tasks'
import { AddProjectMembers, Person } from './project-members'
import { Schedule } from './schedule'
import { ProjectFiles } from './files'
import { ProjectActivity } from './activity'
import { ProjectAutomation } from './automation'
import { ProjectRecurring } from './recurring'
import { ProjectTrash } from './trash'
import { CustomizationDialog } from './customization'
import { OrganizationContext, TaskDecorations, LabelManager, organizationPath, type Organization } from './organization'
import { PlanningContext, usePlanIndex, planningPath, DependencyBadge, ProjectPlanning, type Plan } from './planning'
import { currentDay, validDay, type ScheduleView, type CalendarMode } from './schedule-dates'

type Move = (t: Task, status: Status, index: number) => void
type Open = (id: number) => void
function Column({
  status,
  size,
  create,
  children,
}: {
  status: Status
  size: number
  create?: () => void
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      className={'column glass ' + status + (isOver ? ' over' : '')}
      data-status={status}
    >
      <header className="row">
        <Dot status={status} />
        <h3>{states[status]}</h3>
        <span className="count">{size}</span>
        <span className="grow" />
        {create && (
          <button onClick={create} className="icon mini" aria-label={'Thêm vào ' + states[status]}>
            <Plus />
          </button>
        )}
      </header>
      {size === 0 && <div className="kanbanEmpty">Chưa có công việc</div>}
      {children}
      {create ? (
        <button className="addTask" onClick={create}>
          <Plus />
          Thêm việc
        </button>
      ) : null}
    </section>
  )
}
function TaskContent({ t, members }: { t: Task; members: Member[] }) {
  return (
    <>
      <span className="row">
        <PriorityTag t={t} />
        <span className="grow" />
        <span className="taskNum">#{t.id}</span>
      </span>
      <b className="cardTitle">{t.title}</b>
      <TaskDecorations id={t.id}/><DependencyBadge id={t.id}/>
      <span className="row taskInfo">
        <Due t={t} />
        {t.description && <AlignLeft size={14} />}
        {t.status === 'DONE' && <CheckCircle2 size={15} className="green" />}
        <span className="grow" />
        <Avatar revision={members.find(m=>m.userId===t.assigneeId)?.avatarRevision} name={byId(members, t.assigneeId)} id={t.assigneeId} size={27} />
      </span>
    </>
  )
}
function Tile({
  t,
  members,
  open,
  move,
  i,
  n,
}: {
  t: Task
  members: Member[]
  open: Open
  move?: Move
  i: number
  n: number
}) {
  const enabled = !!move && t.canEdit
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: t.id, disabled: !enabled })
  return (
    <article
      ref={setNodeRef}
      data-card={t.id}
      className={'tileWrap ' + (isDragging ? 'dragging' : '')}
    >
      <button
        className={'taskCard ' + (enabled ? 'draggable' : '')}
        aria-label={'Mở ' + t.title}
        onClick={() => open(t.id)}
        {...listeners}
      >
        <TaskContent t={t} members={members} />
      </button>
      {enabled && n > 1 && (
        <span className="reorder">
          <button
            className="mini icon"
            title="Lên một vị trí"
            aria-label="Lên một vị trí"
            disabled={i === 0}
            onClick={() => move(t, t.status, i - 1)}
          >
            <ArrowUp />
          </button>
          <button
            className="mini icon"
            title="Xuống một vị trí"
            aria-label="Xuống một vị trí"
            disabled={i === n - 1}
            onClick={() => move(t, t.status, i + 1)}
          >
            <ArrowDown />
          </button>
        </span>
      )}
    </article>
  )
}
function Kanban({
  board: incomingBoard,
  members,
  open,
  create,
  filter,
  locked,
}: {
  board: Board
  members: Member[]
  open: Open
  create: (s: Status) => void
  filter?: (t: Task) => boolean
  locked: boolean
}) {
  const [drag, set] = useState<Task>()
  const frozen = useRef<Board | undefined>(undefined)
  const board = drag && frozen.current ? frozen.current : incomingBoard
  const snapshot = useRef(board.revision)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 240, tolerance: 7 } }),
  )
  const a = useAction()
  const path = '/projects/' + board.projectId + '/board'
  const move: Move = (t, targetStatus, targetIndex) => {
    const col = board.columns.find((c) => c.status === t.status)
    if (targetStatus === t.status && col?.tasks.findIndex((x) => x.id === t.id) === targetIndex)
      return
    a.run(async () => {
      const next = await api<Board>(path + '/move', 'POST', {
        taskId: t.id,
        version: t.version,
        boardRevision: drag ? snapshot.current : board.revision,
        targetStatus,
        targetIndex,
      })
      cache.setQueryData([path], next)
      void cache.invalidateQueries({ predicate: (q) => q.queryKey[0] !== path })
    })
  }
  function finish({ over, active }: DragEndEvent) {
    set(undefined)
    if (!over || !drag || locked || filter) return
    const target = over.id as Status
    const nodes = document.querySelectorAll<HTMLElement>(
      '[data-status="' + target + '"] [data-card]',
    )
    const box = active.rect.current.translated
    if (!box) return
    // Count cards before the drop point in the destination AFTER removing the source.
    const index = Array.from(nodes).filter((el) => {
      const r = el.getBoundingClientRect()
      return Number(el.dataset.card) !== drag.id && r.top + r.height / 2 < box.top + box.height / 2
    }).length
    move(drag, target, index)
  }
  return (
    <>
      {a.problem}
      {filter && !locked && (
        <small className="hint">
          Bỏ bộ lọc để kéo thả. Bạn vẫn có thể đổi trạng thái trong chi tiết công việc.
        </small>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={({ active }) => {
          frozen.current = incomingBoard
          snapshot.current = board.revision
          set(board.columns.flatMap((c) => c.tasks).find((t) => t.id === active.id))
        }}
        onDragCancel={() => set(undefined)}
        onDragEnd={finish}
      >
        <div className="kanban">
          {board.columns.map((c) => {
            const rows = filter ? c.tasks.filter(filter) : c.tasks
            return (
              <Column
                key={c.status}
                status={c.status}
                size={rows.length}
                create={locked ? undefined : () => create(c.status)}
              >
                {rows.map((t, i) => (
                  <Tile
                    key={t.id}
                    t={t}
                    members={members}
                    open={open}
                    move={!locked && !filter && !a.busy ? move : undefined}
                    i={i}
                    n={rows.length}
                  />
                ))}
              </Column>
            )
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {drag && (
            <div className="taskCard ghost">
              <TaskContent t={drag} members={members} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </>
  )
}
function TaskList({ path, members, open }: { path: string; members: Member[]; open: Open }) {
  const [page, set] = useState(0)
  const { data, error, refetch } = useData<Page>(path + '&page=' + page + '&size=20')
  useEffect(() => {
    if (data && page > 0 && page >= data.totalPages) set(Math.max(0, data.totalPages - 1))
  }, [page, data])
  return (
    <section className="glass panel">
      {error ? (
        <Problem error={error} retry={refetch} />
      ) : !data ? (
        <Loading />
      ) : !data.items.length ? (
        <Empty title="Không có công việc phù hợp" />
      ) : (
        <>
          <h2>
            Danh sách <span className="pill">{data.totalElements}</span>
          </h2>
          {data.items.map((t) => (
            <button key={t.id} className="line workRow" onClick={() => open(t.id)}>
              <span className="taskNum">#{t.id}</span>
              <span className="grow org-list-title"><b className="crop">{t.title}</b><TaskDecorations id={t.id}/><DependencyBadge id={t.id}/></span>
              <PriorityTag t={t} />
              <Due t={t} />
              <State value={t.status} />
              <Avatar revision={members.find(m=>m.userId===t.assigneeId)?.avatarRevision} id={t.assigneeId} name={byId(members, t.assigneeId)} />
            </button>
          ))}
          <Pager page={page} total={data.totalPages} go={set} />
        </>
      )}
    </section>
  )
}
export function ProjectView({ project: p }: { project: Project }) {
  const { base, w } = useSpace()
  const [params, set] = useSearchParams()
  const id = Number(params.get('task'))
  const rawView = params.get('view')
  const view = rawView === 'list' || rawView === 'calendar' || rawView === 'timeline' || rawView === 'gantt' || rawView === 'files' || rawView === 'activity' || rawView === 'planning' || rawView === 'automation' || rawView === 'recurring' || (rawView === 'trash' && w.myRole !== 'MEMBER') ? rawView : 'board'
  const list = view === 'list'
  const files = view === 'files'
  const activity = view === 'activity'
  const planning = view === 'planning'
  const automation = view === 'automation'
  const recurring = view === 'recurring'
  const trash = view === 'trash'
  const calendarDay = params.get('date')
  const day = validDay(calendarDay) ? calendarDay : currentDay()
  const periodMode = params.get('period')
  const mode:CalendarMode = periodMode==='day'||periodMode==='week'?periodMode:'month'
  const ganttWeeks = params.get('weeks')==='2'?2:4
  function changeScheduleOption(key:string,value:string) {
    const next=new URLSearchParams(params)
    next.set(key,value)
    set(next,{replace:true,preventScrollReset:true})
  }
  const [create, setCreate] = useState<{status:Status;date?:string}>()
  function newTask(status?:Status, date?:string) { setCreate(status ? {status,date} : undefined) }
  function changeDay(date:string) {
    if(!validDay(date)) return
    const next=new URLSearchParams(params)
    next.set('date',date)
    set(next,{replace:true,preventScrollReset:true})
  }
  const [showMembers, setShowMembers] = useState(false)
  const [showLabels, setShowLabels] = useState(false)
  const [customizing, setCustomizing] = useState(false)
  const [label, setLabel] = useState('')
  const [filters, toggle] = useState(false),
    [priority, prio] = useState(''),
    [person, pick] = useState(''),
    [status, choose] = useState('')
  const [q, search] = useState(''),
    [term, apply] = useState(''),
    [sort, order] = useState('updatedAt'),
    [asc, dir] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => apply(q.trim()), 250)
    return () => clearTimeout(timer)
  }, [q])
  const path = '/projects/' + p.id
  const members = useData<Member[]>(path + '/members'),
    people = members.data || []
  const board = useData<Board>(path + '/board', !list && !files && !activity && !planning && !automation && !recurring && !trash)
  const organization = useData<Organization>(organizationPath(p.id))
  const plan = useData<Plan>(planningPath(p.id))
  const planIndex=usePlanIndex(plan.data)
  useEffect(()=>{ if(label && organization.data && !organization.data.labels.some(l=>String(l.id)===label)) setLabel('') },[label,organization.data])
  const locked =
    p.status === 'ARCHIVED' || w.status === 'ARCHIVED' || (!list && !!board.data?.readOnly)
  const settings = base + '/p/' + p.id + '/settings'
  function open(task: number) {
    const next = new URLSearchParams(params)
    if (task) next.set('task', String(task))
    else next.delete('task')
    set(next, { replace: !task, preventScrollReset: true })
  }
  const query = new URLSearchParams({ sortBy: sort, direction: asc ? 'asc' : 'desc' })
  if (priority) query.set('priority', priority)
  if (status) query.set('status', status)
  if (person)
    query.set(person === 'none' ? 'unassigned' : 'assigneeId', person === 'none' ? 'true' : person)
  if (term) query.set('q', term)
  if(label) query.set('labelId',label)
  const filtered = !!(priority || person || status || term || label)
  const match = (t: Task) =>
    (!label || !!organization.data?.tasks[String(t.id)]?.labelIds.includes(Number(label))) &&
    (!priority || priority === t.priority) &&
    (!status || status === t.status) &&
    (!person || (person === 'none' ? !t.assigneeId : String(t.assigneeId) === person)) &&
    (!term || [t.title, t.description].some((s) => s?.toLowerCase().includes(term.toLowerCase())))
  const uri = path + '/tasks?' + query.toString()
  const clearFilters = () => { choose(''); prio(''); pick(''); search(''); apply(''); setLabel('') }
  const switchView = (nextView: 'board'|'list'|'files'|'activity'|'planning'|'automation'|'recurring'|'trash'|ScheduleView) => {
    const next = new URLSearchParams(params)
    if (nextView !== 'board') next.set('view',nextView)
    else next.delete('view')
    set(next,{preventScrollReset:true})
  }
  const reload = useAction()
  return (
    <PlanningContext.Provider value={{index:plan.error?undefined:planIndex,error:plan.error,retry:()=>void plan.refetch()}}><OrganizationContext.Provider value={organization.data}><div className="projectView">
      <div className="heading">
        <div className="projectTitle">
          <h1>{p.name}</h1>
          {p.description && <p title={p.description}>{p.description}</p>}
        </div>
        <div className="row projectActions">
          <button type="button" className="soft glass project-member-count" aria-label="Thành viên dự án" onClick={()=>setShowMembers(true)}>
            <span className="stack">
              {people.slice(0, 3).map(m=><Avatar revision={m.avatarRevision} name={m.fullName} key={m.userId} id={m.userId}/>)}
            </span>
            <span className="member-number">{members.data ? people.length : '…'} thành viên</span>
          </button>
          {writable(w) && !locked && <button type="button" className="soft glass" title="Thêm thành viên dự án" onClick={()=>setShowMembers(true)}><UserRoundPlus size={17}/> Thêm thành viên</button>}
          <button type="button" className="soft glass" aria-label="Nhãn dự án" onClick={()=>setShowLabels(true)}><Tag size={17}/> Nhãn</button>
          <button className="soft glass" onClick={()=>setCustomizing(true)}><SlidersHorizontal size={17}/> Tùy chỉnh</button>
          <Link
            to={settings}
            className="icon glass"
            title="Cài đặt dự án"
            aria-label="Cài đặt dự án"
          >
            <Settings2 />
          </Link>
          {!locked && (
            <button className="primary" onClick={() => newTask('TODO')}>
              <Plus />
              Thêm việc
            </button>
          )}
        </div>
      </div>
      {p.status === 'ARCHIVED' && (
        <div className="banner glass">
          <Archive /> Dự án đã lưu trữ · Chỉ xem
        </div>
      )}
      <div className="filters boardTools">
        <div className="segments glass project-view-tabs" aria-label="Chế độ xem dự án">
          {([
            ['board','Bảng',Columns3],
            ['list','Danh sách',List],
            ['calendar','Lịch',CalendarDays],
            ['timeline','Timeline',CalendarRange],
            ['gantt','Gantt',ChartGantt],
            ['planning','Cột mốc',Flag],
            ['files','Tệp',Paperclip],
            ['activity','Hoạt động',History],
            ['automation','Tự động hóa',Zap],
            ['recurring','Định kỳ',Repeat2],
            ['trash','Thùng rác',Trash2],
          ] as const).filter(([key])=>key!=='trash'||w.myRole!=='MEMBER').map(([key,label,Icon])=><button key={key} type="button" aria-pressed={view===key} onClick={()=>switchView(key)}>
            <Icon size={17}/>{label}
          </button>)}
        </div>
        <span className="grow" />
        {!files && !activity && !planning && !automation && !recurring && !trash && <><label className="q glass">
          <Search />
          <input
            aria-label="Tìm công việc"
            placeholder="Tìm công việc…"
            type="search"
            maxLength={200}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          className={'soft glass ' + (filtered ? 'selected' : '')}
          aria-expanded={filters}
          onClick={() => toggle(!filters)}
        >
          <SlidersHorizontal />
          Bộ lọc
        </button></>}
        <button
          title="Làm mới"
          aria-label="Làm mới"
          disabled={reload.busy}
          className="glass icon"
          onClick={() =>
            reload.run(async () => {
              await cache.invalidateQueries()
            })
          }
        >
          <RefreshCw className={reload.busy ? 'spin' : ''} />
        </button>
      </div>
      {!files && !activity && !planning && !automation && !recurring && !trash && filtered && !filters && (
        <div className="boardActiveFilters" role="status">
          <span>Đang lọc công việc</span>
          <button className="link" onClick={clearFilters}>Xóa lọc</button>
        </div>
      )}
      {!files && !activity && !planning && !automation && !recurring && !trash && filters && (
        <div className="filters subFilters glass">
          <select
            aria-label="Lọc trạng thái"
            value={status}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Mọi trạng thái</option>
            <Options values={states} />
          </select>
          <select aria-label="Lọc ưu tiên" value={priority} onChange={(e) => prio(e.target.value)}>
            <option value="">Mọi ưu tiên</option>
            <Options values={priorities} />
          </select>
          <select
            aria-label="Người phụ trách"
            value={person}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Mọi thành viên</option>
            <option value="none">Chưa giao</option>
            {people.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName}
              </option>
            ))}
          </select>
          {organization.data && <select aria-label="Lọc nhãn" value={label} onChange={e=>setLabel(e.target.value)}><option value="">Mọi nhãn</option>{organization.data.labels.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          {list && (
            <>
              <select aria-label="Sắp xếp" value={sort} onChange={(e) => order(e.target.value)}>
                <Options
                  values={{
                    updatedAt: 'Cập nhật',
                    createdAt: 'Ngày tạo',
                    dueDate: 'Hạn hoàn thành',
                    priority: 'Độ ưu tiên',
                  }}
                />
              </select>
              <button className="soft" onClick={() => dir(!asc)}>
                {asc ? <ArrowUp /> : <ArrowDown />}
                {asc ? 'Tăng' : 'Giảm'}
              </button>
            </>
          )}
          <button
            className="link"
            onClick={clearFilters}
          >
            Xóa lọc
          </button>
        </div>
      )}
      <Problem error={members.error} retry={members.refetch} />
      {trash ? <ProjectTrash key={p.id} pid={p.id} open={open}/> : recurring ? <ProjectRecurring pid={p.id} people={people} open={open} locked={locked}/> : automation ? <ProjectAutomation pid={p.id} people={people} open={open} locked={locked}/> : planning ? <ProjectPlanning pid={p.id} open={open} locked={locked}/> : activity ? <ProjectActivity projectId={p.id} open={open}/> : files ? <ProjectFiles projectId={p.id} open={open}/> : list ? (
        <TaskList key={uri} path={uri} members={people} open={open} />
      ) : board.error ? (
        <Problem error={board.error} retry={board.refetch} />
      ) : board.data ? view !== 'board' ? (
        <Schedule view={view} tasks={board.data.columns.flatMap(c=>c.tasks).filter(match)} members={people}
          day={day} mode={mode} ganttWeeks={ganttWeeks} changeMode={m=>changeScheduleOption('period',m)} changeWeeks={n=>changeScheduleOption('weeks',String(n))} changeDay={changeDay} open={open} create={locked?undefined:d=>newTask('TODO',d)}/>
      ) : (
        <Kanban
          board={board.data}
          members={people}
          open={open}
          create={newTask}
          locked={locked}
          filter={filtered ? match : undefined}
        />
      ) : (
        <Loading />
      )}
      {customizing && <CustomizationDialog pid={p.id} wid={w.id} name={p.name} locked={locked} close={()=>setCustomizing(false)}/>}
      {showLabels && <LabelManager pid={p.id} close={()=>setShowLabels(false)}/>}
      {showMembers && <Modal title="Thành viên dự án" close={()=>setShowMembers(false)}>
        <Problem error={members.error} retry={members.refetch}/>
        {members.isPending ? <Loading/> : <div className="member-dialog-list">
          {people.map(m=><div className="member-option" key={m.userId}><Person member={m}/></div>)}
          {!people.length && <p>Chưa có thành viên dự án.</p>}
        </div>}
        {writable(w) && !locked && members.data && <AddProjectMembers pid={p.id} wid={w.id} members={people}/>}
        <Link to={settings} onClick={()=>setShowMembers(false)} className="link">Quản lý thành viên trong cài đặt dự án</Link>
      </Modal>}
      {create && (
        <Modal title="Tạo công việc" close={() => newTask(undefined)}>
          <Editor
            members={people}
            pid={p.id}
            initial={create.status}
            initialDate={create.date}
            saved={() => newTask(undefined)}
            close={() => newTask(undefined)}
          />
        </Modal>
      )}
      {id > 0 && Number.isSafeInteger(id) && (
        <Details
          key={id}
          pid={p.id}
          id={id}
          locked={locked}
          members={people}
          close={() => open(0)}
          openTask={open}
        />
      )}
    </div></OrganizationContext.Provider></PlanningContext.Provider>
  )
}
