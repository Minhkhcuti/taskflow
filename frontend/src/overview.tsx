import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Plus,
  ArrowUpRight,
  ArrowRight,
  CheckCircle2,
  Clock3,
  ListChecks,
  FolderKanban,
  Sunrise,
  Boxes,
} from 'lucide-react'
import { query, useData } from './api'
import { useSpace } from './context'
import {
  type Dashboard,
  type Page,
  type Project,
  type Progress,
  statuses,
  states,
  type Task,
  late,
  writable,
  today,
} from './model'
import { Loading, Problem, Empty, ProjectIcon, PriorityTag, Due, State, Done } from './ui'

function ProjectCard({ p }: { p: Project }) {
  const { base } = useSpace()
  const { data } = useData<Progress>('/projects/' + p.id + '/progress')
  return (
    <Link to={base + '/p/' + p.id} className="projectCard glass panel">
      <div className="row">
        <ProjectIcon id={p.id} />
        <h3 className="grow crop">{p.name}</h3>
        <ArrowUpRight />
      </div>
      <p>{p.description || 'Chưa có mô tả'}</p>
      <div className="row">
        <small className="grow">
          {p.status === 'ARCHIVED'
            ? 'Đã lưu trữ'
            : data
              ? data.completedTasks + ' / ' + data.totalTasks + ' hoàn tất'
              : 'Tiến độ'}
        </small>
        <b>{data ? Math.round(data.progressPercent) + '%' : '—'}</b>
      </div>
      <div className="progress">
        <i style={{ width: (data?.progressPercent || 0) + '%' }} />
      </div>
    </Link>
  )
}
function NewProject() {
  const { w, createProject } = useSpace()
  return writable(w) ? (
    <button className="primary" onClick={createProject}>
      <Plus />
      Tạo dự án
    </button>
  ) : null
}
export function Projects() {
  const { projects } = useSpace()
  const [archive, toggle] = useState(false),
    [q, find] = useState('')
  const filtered = projects.filter(
    (p) =>
      p.status === (archive ? 'ARCHIVED' : 'ACTIVE') &&
      p.name.toLowerCase().includes(q.toLowerCase().trim()),
  )
  return (
    <>
      <div className="heading">
        <h1>Dự án</h1>
        <NewProject />
      </div>
      <div className="filters">
        <div className="segments glass">
          {['Đang mở', 'Đã lưu trữ'].map((s, i) => (
            <button key={s} aria-pressed={archive === !!i} onClick={() => toggle(!!i)}>
              {s}
            </button>
          ))}
        </div>
        <input
          type="search"
          placeholder="Tìm dự án…"
          aria-label="Tìm dự án"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      {filtered.length ? (
        <div className="projectGrid">
          {filtered.map((p) => (
            <ProjectCard p={p} key={p.id} />
          ))}
        </div>
      ) : (
        <div className="glass panel">
          <Empty
            title={q ? 'Không có kết quả' : archive ? 'Chưa lưu trữ dự án nào' : 'Chưa có dự án'}
          />
        </div>
      )}
    </>
  )
}
function Ring({ d }: { d: Dashboard }) {
  let start = 0
  const slices = statuses.map((status) => {
    const n = d.tasksByStatus[status] || 0
    const portion = d.totalTasks ? (n / d.totalTasks) * 100 : 0
    const before = start
    start += portion
    return (
      <circle
        className={status}
        key={status}
        cx="64"
        cy="64"
        r="53"
        fill="none"
        stroke="var(--status)"
        strokeWidth="11"
        pathLength="100"
        strokeDasharray={
          Math.max(0, portion - (portion === 100 ? 0 : Math.min(0.65, portion / 4))) + ' 100'
        }
        strokeDashoffset={-before}
      />
    )
  })
  return (
    <section className="panel glass">
      <h2>Tiến độ công việc</h2>
      <div className="ringLayout">
        <div className="ring">
          <svg viewBox="0 0 128 128" aria-hidden="true">
            <circle cx="64" cy="64" r="53" stroke="var(--line)" strokeWidth="11" fill="none" />
            {slices}
          </svg>
          <div>
            <strong>{Math.round(d.progressPercent)}%</strong>
            <small>hoàn tất</small>
          </div>
        </div>
        <div className="legend">
          {statuses.map((s) => (
            <div key={s} className="row">
              <State value={s} />
              <b>{d.tasksByStatus[s] || 0}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
function WorkList({ compact = false }: { compact?: boolean }) {
  const { base, me, projects, w } = useSpace()
  const [project, pick] = useState(''),
    [filter, choose] = useState('open'),
    [q, search] = useState(''),
    [pages, more] = useState(1)
  const list =
    w.status === 'ARCHIVED'
      ? []
      : projects.filter((p) => p.status === 'ACTIVE' && (!project || project === String(p.id)))
  const requests = useQueries({
    queries: list.flatMap((p) =>
      Array.from({ length: pages }, (_, page) =>
        query<Page>(
          '/projects/' +
            p.id +
            '/tasks?assigneeId=' +
            me.id +
            '&sortBy=dueDate&direction=asc&size=100&page=' +
            page,
        ),
      ),
    ),
  })
  const tasks = requests
    .flatMap((x) => x.data?.items || [])
    .filter(
      (t) =>
        (filter === 'all' ||
          (filter === 'open'
            ? t.status !== 'DONE'
            : filter === 'late'
              ? late(t)
              : filter === 'today'
                ? t.dueDate === today()
                : filter === t.status)) &&
        t.title.toLowerCase().includes(q.toLowerCase().trim()),
    )
  tasks.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || b.id - a.id)
  const error = requests.find((x) => x.error)
  const haveMore = requests.some((x) => (x.data?.totalPages || 0) > pages)
  return (
    <>
      {!compact && (
        <div className="filters">
          <input
            type="search"
            aria-label="Tìm việc của tôi"
            placeholder="Tìm theo tiêu đề…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select aria-label="Dự án" value={project} onChange={(e) => pick(e.target.value)}>
            <option value="">Tất cả dự án đang mở</option>
            {projects
              .filter((p) => p.status === 'ACTIVE')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          <select
            aria-label="Lọc việc của tôi"
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="open">Chưa hoàn tất</option>
            <option value="today">Đến hạn hôm nay</option>
            <option value="late">Quá hạn</option>
            <option value="all">Mọi trạng thái</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {states[s]}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="panel glass">
        {compact && (
          <div className="row">
            <h2 className="grow">Việc cần làm</h2>
            <Link className="link" to={base + '/mine'}>
              Xem tất cả <ArrowRight />
            </Link>
          </div>
        )}
        {error && <Problem error={error.error} retry={() => error.refetch()} />}
        {requests.some((x) => x.isPending) ? (
          <Loading />
        ) : !tasks.length ? (
          <Empty
            title={compact ? 'Chưa có việc đang chờ' : 'Không có công việc phù hợp'}
            icon={<CheckCircle2 />}
          >
            <p>
              {compact
                ? 'Các việc được giao cho bạn sẽ xuất hiện ở đây.'
                : 'Thử thay đổi bộ lọc hoặc kiểm tra các dự án đang mở.'}
            </p>
          </Empty>
        ) : (
          tasks.slice(0, compact ? 5 : undefined).map((t) => <WorkRow key={t.id} t={t} />)
        )}
        {haveMore && (
          <button className="soft" onClick={() => more(pages + 1)}>
            Tải thêm công việc
          </button>
        )}
      </div>
    </>
  )
}
function WorkRow({ t }: { t: Task }) {
  const { projects, base } = useSpace()
  return (
    <Link className="line workRow" to={base + '/p/' + t.projectId + '?task=' + t.id}>
      <Done yes={t.status === 'DONE'} />
      <div className="grow crop">
        {t.title}
        <small>{projects.find((p) => p.id === t.projectId)?.name}</small>
      </div>
      <PriorityTag t={t} />
      <Due t={t} />
      <State value={t.status} />
    </Link>
  )
}
export function MyWork() {
  return (
    <>
      <div className="heading">
        <h1>Việc của tôi</h1>
      </div>
      <WorkList />
    </>
  )
}
export function Overview() {
  const { me, w, projects, base } = useSpace()
  const stats = useData<Dashboard>('/dashboard?workspaceId=' + w.id)
  const d = stats.data
  const active = projects.filter((p) => p.status === 'ACTIVE')
  const cards = d
    ? [
        { label: 'Dự án đang mở', value: d.activeProjects, Icon: FolderKanban },
        { label: 'Việc của tôi còn lại', value: d.myOpenTasks, Icon: ListChecks },
        { label: 'Đã hoàn tất', value: d.completedTasks, Icon: CheckCircle2 },
        { label: 'Việc quá hạn', value: d.overdueTasks, Icon: Clock3 },
      ]
    : []
  return (
    <>
      <div className="heading">
        <div>
          <span className="eyebrow">
            <Sunrise />
            {new Date().toLocaleDateString('vi-VN', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </span>
          <h1>Chào {me.fullName.trim().split(/\s+/).at(-1)}!</h1>
        </div>
        <NewProject />
      </div>
      {!d ? (
        stats.error ? (
          <Problem error={stats.error} retry={() => stats.refetch()} />
        ) : (
          <Loading />
        )
      ) : (
        <>
          <div className="stats">
            {cards.map(({ label, value, Icon }, i) => (
              <div className="glass metric" key={label}>
                <span className={'projectIcon c' + [1, 2, 4, 5][i]}>
                  <Icon />
                </span>
                <div>
                  <strong>{value}</strong>
                  <small>{label}</small>
                </div>
              </div>
            ))}
          </div>
          {!active.length ? (
            <section className="panel glass">
              <Empty icon={<Boxes />} title="Chưa có dự án đang mở">
                <p>
                  {writable(w)
                    ? 'Tạo dự án đầu tiên để lập bảng và giao việc cho nhóm.'
                    : 'Các dự án bạn tham gia sẽ xuất hiện ở đây.'}
                </p>
                <Link className="soft" to={base + '/projects'}>
                  Xem dự án <ArrowRight />
                </Link>
              </Empty>
            </section>
          ) : (
            <>
              <div className="sectionTitle">
                <h2>Dự án đang mở</h2>
                <Link className="link" to={base + '/projects'}>
                  Tất cả dự án <ArrowRight />
                </Link>
              </div>
              <div className="projectGrid">
                {active.slice(0, 3).map((p) => (
                  <ProjectCard key={p.id} p={p} />
                ))}
              </div>
            </>
          )}
          <div className="overviewGrid">
            <WorkList compact />
            <Ring d={d} />
          </div>
        </>
      )}
    </>
  )
}
