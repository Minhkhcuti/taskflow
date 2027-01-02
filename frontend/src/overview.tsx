import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Plus,
  ArrowUpRight,
  ArrowRight,
  CheckCircle2,
  ListChecks,
  FolderKanban,
  CalendarDays,
  RefreshCw,
  ChevronRight,
  CircleAlert,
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
import { Loading, Problem, Empty, ProjectIcon, PriorityTag, Due, State, Done, refreshAll } from './ui'
import { normalizeSearch } from './navigation'

function ProjectCard({ p }: { p: Project }) {
  const { base } = useSpace()
  const { data, isError } = useData<Progress>('/projects/' + p.id + '/progress')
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
              : isError ? 'Không tải được tiến độ' : 'Đang tải tiến độ…'}
        </small>
        <b>{data ? Math.round(data.progressPercent) + '%' : '—'}</b>
      </div>
      <div className="progress" role="progressbar" aria-label={'Tiến độ '+p.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={data ? Math.max(0,Math.min(100,data.progressPercent)) : undefined}>
        <i style={{ width: Math.max(0,Math.min(100,data?.progressPercent || 0)) + '%' }} />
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
  const { projects, projectsPending } = useSpace()
  const [archive, toggle] = useState(false),
    [q, find] = useState('')
  const filtered = projects.filter(
    (p) =>
      p.status === (archive ? 'ARCHIVED' : 'ACTIVE') &&
      normalizeSearch(p.name).includes(normalizeSearch(q)),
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
      {projectsPending ? <Loading/> : filtered.length ? (
        <div className="projectGrid">
          {filtered.map((p) => (
            <ProjectCard p={p} key={p.id} />
          ))}
        </div>
      ) : (
        <div className="glass panel">
          <Empty
            title={q ? 'Không có kết quả' : archive ? 'Chưa lưu trữ dự án nào' : 'Chưa có dự án'}
          >
            {!q && !archive && <NewProject />}
          </Empty>
        </div>
      )}
    </>
  )
}
function Ring({ d }: { d: Dashboard }) {
  const percent = Math.round(Math.min(100, Math.max(0, d.progressPercent)))
  return (
    <section className="panel glass dashProgress" aria-label="Tiến độ công việc">
      <div className="dashPanelTitle"><div><h2>Tiến độ công việc</h2><small>Toàn bộ dự án bạn có quyền xem</small></div><ListChecks /></div>
      <div className="progressHero">
        <div className="progressDial" role="img" aria-label={percent + '% hoàn tất'}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="49" stroke="var(--line)" strokeWidth="9" fill="none" />
            {percent > 0 && <circle cx="60" cy="60" r="49" stroke="var(--dash-accent)" strokeWidth="9" fill="none" pathLength="100"
              strokeDasharray={percent + ' 100'} strokeLinecap={percent === 100 ? undefined : 'round'} />}
          </svg>
          <div><strong>{percent}%</strong><small>Hoàn tất</small></div>
        </div>
        <div className="progressTotals"><strong>{d.completedTasks}<span> / {d.totalTasks}</span></strong><small>Công việc hoàn thành</small></div>
      </div>
      <div className="dashDistribution" role="img" aria-label={statuses.map(s=>states[s]+': '+(d.tasksByStatus[s]||0)).join(', ')}>
        {statuses.map(s=><span key={s} className={s} style={{flexGrow:d.tasksByStatus[s]||0,display:d.tasksByStatus[s]?'block':'none'}} />)}
      </div>
      <div className="dashLegend">
        {statuses.map(s=><div key={s} className="row"><State value={s}/><b>{d.tasksByStatus[s]||0}</b></div>)}
      </div>
    </section>
  )
}

const workFilters = ['open', 'today', 'late', 'all', ...statuses]
function WorkList({ compact = false }: { compact?: boolean }) {
  const { base, me, projects, w, projectsPending } = useSpace()
  const [params,setParams] = useSearchParams()
  const [project, pick] = useState(''),
    [compactFilter, setCompactFilter] = useState('open'),
    [q, search] = useState(''),
    [pages, more] = useState(1)
  const requested = params.get('filter') || 'open'
  const filter = compact ? compactFilter : workFilters.includes(requested) ? requested : 'open'
  const choose = (value:string) => {
    if (compact) setCompactFilter(value)
    else setParams(current=>{const next=new URLSearchParams(current); if(value==='open')next.delete('filter');else next.set('filter',value);return next})
  }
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
  const needle = normalizeSearch(q)
  const day = today()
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
                ? t.dueDate === day && t.status !== 'DONE'
                : filter === t.status)) &&
        (!needle || normalizeSearch(t.title).includes(needle)),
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
      <section className={'panel glass ' + (compact ? 'dashWork' : 'myWorkList')}>
        {compact && <>
          <div className="dashPanelTitle">
            <div><h2>Việc của tôi</h2><small>Công việc được giao trong dự án đang mở</small></div>
            <Link className="link" to={base+'/mine'+(filter==='open'?'':'?filter='+filter)}>Xem tất cả <ArrowRight/></Link>
          </div>
          <div className="dashWorkTabs" role="group" aria-label="Lọc công việc trên dashboard">
            {[['open','Chưa xong'],['today','Hôm nay'],['late','Quá hạn']].map(([id,label])=>
              <button type="button" key={id} aria-pressed={filter===id} onClick={()=>choose(id)}>{label}</button>)}
          </div>
        </>}
        {error && <Problem error={error.error} retry={() => error.refetch()} />}
        {projectsPending || requests.some((x) => x.isPending) ? (
          <Loading />
        ) : !tasks.length ? (
          <Empty
            title={compact ? (filter==='today'?'Không có việc đến hạn hôm nay':filter==='late'?'Không có việc quá hạn':'Chưa có việc đang chờ') : 'Không có công việc phù hợp'}
            icon={<CheckCircle2 />}
          >
            <p>
              {compact
                ? haveMore ? 'Còn dữ liệu ở các trang tiếp theo. Mở Việc của tôi để xem thêm.' : 'Các việc được giao phù hợp sẽ xuất hiện ở đây.'
                : 'Thử thay đổi bộ lọc hoặc kiểm tra các dự án đang mở.'}
            </p>
          </Empty>
        ) : (
          tasks.slice(0, compact ? 5 : undefined).map((t) => <WorkRow key={t.id} t={t} compact={compact}/>)
        )}
        {haveMore && (
          <button className="soft loadMoreWork" onClick={() => more(pages + 1)}>
            Tải thêm công việc
          </button>
        )}
      </section>
    </>
  )
}
function WorkRow({ t, compact=false }: { t: Task; compact?:boolean }) {
  const { projects, base } = useSpace()
  return (
    <Link className="line workRow" to={base + '/p/' + t.projectId + '?task=' + t.id}>
      <Done yes={t.status === 'DONE'} />
      <div className="grow crop">
        <b className="crop">{t.title}</b>
        <small className="crop">{projects.find((p) => p.id === t.projectId)?.name}{compact && ' · '+states[t.status]}</small>
      </div>
      <PriorityTag t={t} />
      <Due t={t} />
      <State value={t.status} />
      <ChevronRight className="workArrow" size={15}/>
    </Link>
  )
}
export function MyWork() {
  return (
    <>
      <div className="heading">
        <div><h1>Việc của tôi</h1><p>Quản lý các công việc được giao trong không gian này.</p></div>
      </div>
      <WorkList />
    </>
  )
}
export function Overview() {
  const { me, w, projects, base, projectsPending } = useSpace()
  const stats = useData<Dashboard>('/dashboard?workspaceId=' + w.id)
  const [refreshing,setRefreshing] = useState(false)
  const d = stats.data
  const active = w.status === 'ACTIVE' ? projects.filter(p=>p.status==='ACTIVE') : []
  const cards = d ? [
    {label:'Dự án đang mở', value:d.activeProjects, Icon:FolderKanban, note:'Dự án bạn có quyền xem', to:base+'/projects', tone:'neutral'},
    {label:'Việc của tôi', value:d.myOpenTasks, Icon:ListChecks, note:'Chờ bạn hoàn thành', to:base+'/mine', tone:'accent'},
    {label:'Đã hoàn thành', value:d.completedTasks, Icon:CheckCircle2, note:'Trên '+d.totalTasks+' công việc', to:base+'/reports', tone:'good'},
    {label:'Quá hạn', value:d.overdueTasks, Icon:CircleAlert, note:'Tất cả dự án đang mở', to:base+'/reports', tone:d.overdueTasks?'warning':'neutral'},
  ] : []
  async function refresh() {setRefreshing(true);try{await refreshAll()}finally{setRefreshing(false)}}
  const hour = new Date().getHours()
  const greeting = hour<12?'Chào buổi sáng':hour<18?'Chào buổi chiều':'Chào buổi tối'
  return (
    <div className="dashboardHome">
      <div className="dashHeading">
        <div>
          <div className="dashDate"><CalendarDays size={15}/>{new Date().toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
          <h1>{greeting}, {me.fullName.trim().split(/\s+/).at(-1)}.</h1>
          <p>{w.name} · Tổng quan công việc và dự án</p>
        </div>
        <div className="dashActions">
          <button type="button" className="soft" disabled={refreshing||stats.isFetching} onClick={refresh}><RefreshCw className={refreshing||stats.isFetching?'spin':''}/> Cập nhật</button>
          <NewProject/>
        </div>
      </div>
      <Problem error={stats.error} retry={()=>stats.refetch()}/>
      {!d ? stats.isPending && <div className="dashSkeleton" aria-label="Đang tải tổng quan"><Loading/></div> : <>
        <div className="dashMetrics" aria-label="Thống kê không gian làm việc">
          {cards.map(({label,value,Icon,note,to,tone})=>{
            const content=<><div className="dashMetricTop"><Icon size={18}/><span>{label}</span>{to && <ArrowUpRight className="dashMetricArrow" size={15}/>}</div><strong>{value.toLocaleString('vi-VN')}</strong><small>{note}</small></>
            return to ? <Link className="dashMetric" data-tone={tone} key={label} to={to}>{content}</Link> : <div className="dashMetric" data-tone={tone} key={label}>{content}</div>
          })}
        </div>
        <div className="dashMainGrid">
          <WorkList compact />
          <Ring d={d}/>
        </div>
      </>}
      <div className="sectionTitle dashSectionTitle"><h2>Dự án đang mở <span>{active.length}</span></h2><Link className="link" to={base+'/projects'}>Tất cả dự án <ArrowRight/></Link></div>
      {projectsPending ? <Loading/> : !active.length ? <section className="panel glass"><Empty icon={<Boxes/>} title="Chưa có dự án đang mở"><p>{writable(w)?'Tạo dự án đầu tiên để lập bảng và giao việc cho nhóm.':'Các dự án bạn tham gia sẽ xuất hiện ở đây.'}</p>
        <Link className="soft" to={base+'/projects'}>Xem dự án <ArrowRight/></Link>
      </Empty></section> : <div className="projectGrid dashProjects">
        {active.slice(0,6).map(p=><ProjectCard key={p.id} p={p}/>)}
      </div>}
    </div>
  )
}
