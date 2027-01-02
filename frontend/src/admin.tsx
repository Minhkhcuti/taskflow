import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  ShieldCheck,
  UsersRound,
  LayoutDashboard,
  FolderKanban,
  Layers3,
  ClipboardList,
  Activity,
  ArrowLeft,
  LogOut,
  Search,
  RefreshCw,
  UserRoundCheck,
  KeyRound,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  LockKeyhole,
  Menu,
  ExternalLink,
  Database,
} from 'lucide-react'
import { api, session, cache, useData } from './api'
import { Avatar, Brand, Empty, Loading, Modal, Pager, Problem, useAction } from './ui'
import type { Me } from './model'
import { SidebarGlass } from './sidebar-glass'
import { AdminDistribution, AdminTrend } from './admin-charts'
import { AdminExportButton } from './admin-export'

const sections = [
  { route: '', title: 'Tổng quan', Icon: LayoutDashboard },
  { route: 'users', title: 'Tài khoản', Icon: UsersRound },
  { route: 'workspaces', title: 'Không gian làm việc', Icon: Layers3 },
  { route: 'projects', title: 'Dự án', Icon: FolderKanban },
  { route: 'audit', title: 'Nhật ký quản trị', Icon: ClipboardList },
  { route: 'health', title: 'Trạng thái hệ thống', Icon: Activity },
] as const
type Section = (typeof sections)[number]['route']
type UserRow = {
  id: number
  fullName: string
  email: string
  systemRole: 'ADMIN' | 'USER'
  enabled: boolean
  memberships: number
  sessions: number
  createdAt: string
}
type SpaceRow = {
  id: number
  name: string
  status: string
  createdBy: string
  members: number
  projects: number
  createdAt: string
}
type ProjectRow = {
  id: number
  name: string
  status: string
  workspaceName: string
  tasks: number
  completedTasks: number
  createdAt: string
}
type AuditRow = {
  id: number
  actor: string
  target: string
  action: string
  previousValue: string | null
  newValue: string | null
  reason: string
  createdAt: string
}
type Row = UserRow | SpaceRow | ProjectRow | AuditRow
type Page = { items: Row[]; page: number; size: number; totalElements: number; totalPages: number }
export type AdminStats = {
  users: number
  enabledUsers: number
  admins: number
  newUsers: number
  workspaces: number
  activeWorkspaces: number
  projects: number
  tasks: number
  completedTasks: number
  activeSessions: number
}
type Action = 'LOCK' | 'UNLOCK' | 'PROMOTE' | 'DEMOTE' | 'REVOKE'
const actionTitle: Record<Action, string> = {
  LOCK: 'Khóa tài khoản',
  UNLOCK: 'Mở khóa tài khoản',
  PROMOTE: 'Cấp quyền System Admin',
  DEMOTE: 'Gỡ quyền System Admin',
  REVOKE: 'Thu hồi mọi phiên',
}
const auditTitle: Record<string, string> = {
  BOOTSTRAP_ADMIN: 'Khởi tạo quản trị viên',
  CHANGE_ROLE: 'Thay đổi quyền',
  LOCK_USER: 'Khóa tài khoản',
  UNLOCK_USER: 'Mở khóa tài khoản',
  REVOKE_SESSIONS: 'Thu hồi phiên',
}
function when(v: string) {
  return v
    ? new Date(v).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Ho_Chi_Minh',
      })
    : '—'
}
function number(v: number) {
  return new Intl.NumberFormat('vi-VN').format(v)
}
function Tag({ good, children }: { good: boolean; children: ReactNode }) {
  return (
    <span className={'adminTag ' + (good ? 'ok' : 'neutral')}>
      <i />
      {children}
    </span>
  )
}
function Stat({
  title,
  value,
  detail,
  icon,
}: {
  title: string
  value: number
  detail: string
  icon: ReactNode
}) {
  return (
    <div className="glass panel adminStat">
      <div className="row">
        <span>{title}</span>
        <span className="grow" />
        {icon}
      </div>
      <strong>{number(value)}</strong>
      <small>{detail}</small>
    </div>
  )
}
function Progress({ value, total }: { value: number; total: number }) {
  return (
    <div className="adminProgress">
      <div className="row">
        <span>
          {number(value)} / {number(total)}
        </span>
        <span className="grow" />
        <b>{total ? Math.round((value / total) * 100) : 0}%</b>
      </div>
      <div className="adminTrack">
        <i style={{ width: (total ? (value / total) * 100 : 0) + '%' }} />
      </div>
    </div>
  )
}
function Overview() {
  const q = useData<AdminStats>('/admin/overview')
  if (q.error) return <Problem error={q.error} retry={q.refetch} />
  if (!q.data) return <Loading />
  const d = q.data
  return (
    <>
      <div className="adminStats">
        <Stat
          title="Tổng tài khoản"
          value={d.users}
          detail={'+' + number(d.newUsers) + ' đăng ký trong 7 ngày'}
          icon={<UsersRound />}
        />
        <Stat
          title="Tài khoản hoạt động"
          value={d.enabledUsers}
          detail={number(d.users - d.enabledUsers) + ' tài khoản bị khóa'}
          icon={<UserRoundCheck />}
        />
        <Stat
          title="Không gian làm việc"
          value={d.workspaces}
          detail={number(d.activeWorkspaces) + ' đang hoạt động'}
          icon={<Layers3 />}
        />
        <Stat
          title="Dự án"
          value={d.projects}
          detail={number(d.tasks) + ' công việc'}
          icon={<FolderKanban />}
        />
      </div>
      <div className="adminOverview">
        <section className="glass panel adminPanel">
          <div className="adminPanelTitle">
            <h2>Tình trạng hệ thống</h2>
            <Link to="/admin/health">
              Chi tiết <ChevronRight size={15} />
            </Link>
          </div>
          <div className="adminSummaryRow">
            <div className="adminSummaryIcon">
              <KeyRound />
            </div>
            <div className="grow">
              <b>Phiên đăng nhập hiệu lực</b>
              <small>Phiên chưa hết hạn hoặc thu hồi</small>
            </div>
            <strong>{number(d.activeSessions)}</strong>
          </div>
          <div className="adminSummaryRow">
            <div className="adminSummaryIcon">
              <ShieldCheck />
            </div>
            <div className="grow">
              <b>Quản trị viên hoạt động</b>
              <small>Quyền cấp hệ thống</small>
            </div>
            <strong>{number(d.admins)}</strong>
          </div>
          <div className="adminSummaryRow">
            <div className="adminSummaryIcon">
              <CheckCircle2 />
            </div>
            <div className="grow">
              <b>Công việc hoàn thành</b>
              <small>Trên toàn bộ dự án</small>
            </div>
            <strong>{number(d.completedTasks)}</strong>
          </div>
          <div className="adminCompletion">
            <Progress total={d.tasks} value={d.completedTasks} />
          </div>
        </section>
        <AdminDistribution stats={d} />
      </div>
      <AdminTrend />
      <section className="glass panel adminPanel">
        <div className="adminPanelTitle">
          <h2>Nhật ký gần đây</h2>
          <Link to="/admin/audit">
            Xem tất cả <ChevronRight size={15} />
          </Link>
        </div>
        <RecentAudit />
      </section>
    </>
  )
}
function RecentAudit() {
  const q = useData<Page>('/admin/audit?size=5')
  return q.error ? (
    <Problem error={q.error} retry={q.refetch} />
  ) : !q.data ? (
    <Loading />
  ) : q.data.items.length ? (
    <AuditTable items={q.data.items as AuditRow[]} />
  ) : (
    <Empty title="Chưa có thao tác quản trị" />
  )
}
function AuditTable({ items }: { items: AuditRow[] }) {
  return (
    <div className="adminTableWrap">
      <table className="adminTable">
        <thead>
          <tr>
            <th>Thời gian</th>
            <th>Thao tác</th>
            <th>Người thực hiện</th>
            <th>Đối tượng</th>
            <th>Lý do</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td className="adminDate">{when(a.createdAt)}</td>
              <td>
                <b>{auditTitle[a.action] || a.action}</b>
                {a.previousValue !== null && (
                  <small>
                    {a.previousValue} → {a.newValue}
                  </small>
                )}
              </td>
              <td>{a.actor}</td>
              <td>{a.target}</td>
              <td className="adminReason">{a.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function UserTable({ items, me, edit }: { items: UserRow[]; me: Me; edit: (u: UserRow) => void }) {
  return (
    <div className="adminTableWrap">
      <table className="adminTable">
        <thead>
          <tr>
            <th>Người dùng</th>
            <th>Vai trò</th>
            <th>Trạng thái</th>
            <th>Không gian</th>
            <th>Phiên</th>
            <th>Ngày đăng ký</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((u) => (
            <tr key={u.id}>
              <td>
                <div className="row">
                  <Avatar id={u.id} name={u.fullName} size={36} />
                  <div>
                    <b>
                      {u.fullName}
                      {u.id === me.id ? ' (Bạn)' : ''}
                    </b>
                    <small>
                      {u.email} · #{u.id}
                    </small>
                  </div>
                </div>
              </td>
              <td>
                <span className={'adminRole ' + (u.systemRole === 'ADMIN' ? 'elevated' : '')}>
                  {u.systemRole}
                </span>
              </td>
              <td>
                <Tag good={u.enabled}>{u.enabled ? 'Hoạt động' : 'Đã khóa'}</Tag>
              </td>
              <td>{u.memberships}</td>
              <td>{u.sessions}</td>
              <td className="adminDate">{when(u.createdAt)}</td>
              <td>
                <button type="button" className="soft" onClick={() => edit(u)}>
                  Chi tiết
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function SpaceTable({ items }: { items: SpaceRow[] }) {
  return (
    <div className="adminTableWrap">
      <table className="adminTable">
        <thead>
          <tr>
            <th>Không gian</th>
            <th>Người tạo</th>
            <th>Trạng thái</th>
            <th>Thành viên</th>
            <th>Dự án</th>
            <th>Ngày tạo</th>
          </tr>
        </thead>
        <tbody>
          {items.map((w) => (
            <tr key={w.id}>
              <td>
                <b>{w.name}</b>
                <small>#{w.id}</small>
              </td>
              <td>{w.createdBy}</td>
              <td>
                <Tag good={w.status === 'ACTIVE'}>
                  {w.status === 'ACTIVE' ? 'Hoạt động' : 'Lưu trữ'}
                </Tag>
              </td>
              <td>{w.members}</td>
              <td>{w.projects}</td>
              <td className="adminDate">{when(w.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function ProjectTable({ items }: { items: ProjectRow[] }) {
  return (
    <div className="adminTableWrap">
      <table className="adminTable">
        <thead>
          <tr>
            <th>Dự án</th>
            <th>Không gian</th>
            <th>Trạng thái</th>
            <th>Tiến độ công việc</th>
            <th>Ngày tạo</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td>
                <b>{p.name}</b>
                <small>#{p.id}</small>
              </td>
              <td>{p.workspaceName}</td>
              <td>
                <Tag good={p.status === 'ACTIVE'}>
                  {p.status === 'ACTIVE' ? 'Hoạt động' : 'Lưu trữ'}
                </Tag>
              </td>
              <td>
                <Progress value={p.completedTasks} total={p.tasks} />
              </td>
              <td className="adminDate">{when(p.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function UserDetail({ u, me, close }: { u: UserRow; me: Me; close: () => void }) {
  const [action, setAction] = useState<Action>(),
    [reason, setReason] = useState('')
  const op = useAction()
  const available: Action[] = [u.enabled ? 'LOCK' : 'UNLOCK']
  if (u.systemRole === 'ADMIN') available.push('DEMOTE')
  else if (u.enabled) available.push('PROMOTE')
  available.push('REVOKE')
  return (
    <Modal title="Chi tiết tài khoản" close={close} wide>
      <div className="adminIdentity row">
        <Avatar id={u.id} name={u.fullName} size={56} />
        <div className="grow">
          <h2>{u.fullName}</h2>
          <small>{u.email}</small>
          <small>
            #{u.id} · Đăng ký {when(u.createdAt)}
          </small>
        </div>
        <span className="adminRole elevated">{u.systemRole}</span>
      </div>
      <div className="adminDetailGrid">
        <div>
          <small>Trạng thái</small>
          <Tag good={u.enabled}>{u.enabled ? 'Hoạt động' : 'Đã khóa'}</Tag>
        </div>
        <div>
          <small>Không gian tham gia</small>
          <b>{u.memberships}</b>
        </div>
        <div>
          <small>Phiên hiện tại</small>
          <b>{u.sessions}</b>
        </div>
      </div>
      {u.id === me.id ? (
        <p className="adminNotice">
          Bạn không thể tự khóa, đổi quyền hoặc thu hồi phiên của chính mình tại trang này.
        </p>
      ) : (
        <>
          <h3>Thao tác quản trị</h3>
          <div className="adminActions">
            {available.map((a) => (
              <button
                className={action === a ? 'soft selected' : 'soft'}
                key={a}
                onClick={() => {
                  setAction(a)
                  setReason('')
                }}
              >
                {actionTitle[a]}
              </button>
            ))}
          </div>
          {action && (
            <form
              className="adminConfirm"
              onSubmit={(e) => {
                e.preventDefault()
                op.run(async () => {
                  await api('/admin/users/' + u.id + '/actions', 'POST', {
                    action,
                    reason: reason.trim(),
                  })
                  await cache.invalidateQueries()
                  close()
                })
              }}
            >
              <p>
                {actionTitle[action]} sẽ thu hồi các phiên hiện tại của tài khoản. Thao tác được ghi
                vào nhật ký.
              </p>
              <label>
                Lý do
                <textarea
                  required
                  maxLength={500}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Nhập lý do quản trị…"
                />
              </label>
              {op.problem}
              <button
                type="submit"
                className={action === 'LOCK' || action === 'DEMOTE' ? 'dangerButton' : 'primary'}
                disabled={op.busy || !reason.trim()}
              >
                {op.busy ? 'Đang xử lý…' : 'Xác nhận ' + actionTitle[action].toLowerCase()}
              </button>
            </form>
          )}
        </>
      )}
    </Modal>
  )
}
function Listing({ kind, me }: { kind: 'users' | 'workspaces' | 'projects' | 'audit'; me: Me }) {
  const [q, setQ] = useState(''),
    [term, setTerm] = useState(''),
    [filter, setFilter] = useState(''),
    [page, setPage] = useState(0)
  const [user, setUser] = useState<UserRow>()
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim())
      setPage(0)
    }, 250)
    return () => clearTimeout(t)
  }, [q])
  const path =
    '/admin/' +
    kind +
    '?' +
    new URLSearchParams({ q: term, filter, page: String(page), size: '20' })
  const list = useData<Page>(path)
  useEffect(() => {
    if (list.data && page >= list.data.totalPages && page > 0)
      setPage(Math.max(0, list.data.totalPages - 1))
  }, [list.data, page])
  const filters =
    kind === 'users'
      ? [
          ['ACTIVE', 'Hoạt động'],
          ['LOCKED', 'Đã khóa'],
          ['ADMIN', 'System Admin'],
          ['USER', 'User'],
        ]
      : [
          ['ACTIVE', 'Hoạt động'],
          ['ARCHIVED', 'Đã lưu trữ'],
        ]
  return (
    <section className="glass panel adminPanel adminListing">
      <div className="adminTableControls">
        <div className="row adminSearch">
          <Search size={17} />
          <input
            aria-label="Tìm kiếm quản trị"
            value={q}
            maxLength={254}
            placeholder={
              kind === 'users'
                ? 'Tìm tên hoặc email…'
                : kind === 'audit'
                  ? 'Tìm theo email…'
                  : 'Tìm theo tên…'
            }
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {kind !== 'audit' && (
          <select
            aria-label="Lọc"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">Tất cả</option>
            {filters.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        )}
        <button className="soft" onClick={() => list.refetch()}>
          <RefreshCw size={16} />
          Làm mới
        </button>
        <AdminExportButton kind={kind} q={q.trim()} filter={filter} total={list.data?.totalElements} disabled={!list.data||!!list.error||q.trim()!==term||list.isFetching}/>
        <span className="grow" />
        <small>{list.data ? number(list.data.totalElements) + ' kết quả' : ''}</small>
      </div>
      {list.error ? (
        <Problem error={list.error} retry={list.refetch} />
      ) : !list.data ? (
        <Loading />
      ) : !list.data.items.length ? (
        <Empty title="Không tìm thấy dữ liệu" />
      ) : kind === 'users' ? (
        <UserTable items={list.data.items as UserRow[]} me={me} edit={setUser} />
      ) : kind === 'workspaces' ? (
        <SpaceTable items={list.data.items as SpaceRow[]} />
      ) : kind === 'projects' ? (
        <ProjectTable items={list.data.items as ProjectRow[]} />
      ) : (
        <AuditTable items={list.data.items as AuditRow[]} />
      )}
      {list.data && <Pager page={page} total={list.data.totalPages} go={setPage} />}
      {user && <UserDetail u={user} me={me} close={() => setUser(undefined)} />}
    </section>
  )
}
function Health() {
  const h = useData<{ backend: string; database: string; schemaVersion: string }>('/admin/health')
  return (
    <section className="glass panel adminPanel">
      <div className="adminPanelTitle">
        <h2>Kiểm tra kết nối</h2>
        <div className="row adminHeadingActions"><AdminExportButton kind="health" disabled={!h.data||!!h.error}/><button className="soft" onClick={() => h.refetch()}>
          <RefreshCw size={16} />
          Kiểm tra lại
        </button></div>
      </div>
      {h.error ? (
        <Problem error={h.error} retry={h.refetch} />
      ) : !h.data ? (
        <Loading />
      ) : (
        <>
          <div className="adminSummaryRow">
            <Activity />
            <div className="grow">
              <b>Spring Boot API</b>
              <small>Phản hồi yêu cầu đã xác thực</small>
            </div>
            <Tag good={h.data.backend === 'UP'}>{h.data.backend}</Tag>
          </div>
          <div className="adminSummaryRow">
            <Database />
            <div className="grow">
              <b>PostgreSQL</b>
              <small>Flyway schema version {h.data.schemaVersion}</small>
            </div>
            <Tag good={h.data.database === 'UP'}>{h.data.database}</Tag>
          </div>
          <small>
            Kiểm tra tại thời điểm tải trang. Không hiển thị cấu hình, mật khẩu hoặc token.
          </small>
        </>
      )}
    </section>
  )
}
export function AdminPortal({ me, toggle }: { me: Me; toggle: ReactNode }) {
  const loc = useLocation(),
    [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(() => localStorage.getItem('tf-sidebar') === 'collapsed'),
    out = useAction()
  const section =
    sections.find(
      (s) => '/admin' + (s.route ? '/' + s.route : '') === loc.pathname.replace(/\/$/, ''),
    ) || sections[0]
  useEffect(() => {
    setMobile(false)
  }, [loc.pathname])
  useEffect(() => {
    document.title = `${section.title} · Quản trị · TaskFlow`
  }, [section.title])
  if (me.systemRole !== 'ADMIN')
    return (
      <div className="glass center">
        <LockKeyhole />
        <h2>Không có quyền quản trị hệ thống</h2>
        <p>Bạn cần tài khoản System Admin để truy cập.</p>
        <Link className="soft" to="/">
          Quay lại TaskFlow
        </Link>
      </div>
    )
  const desc: Record<Section, string> = {
    '': 'Theo dõi tài khoản, hoạt động và dữ liệu toàn hệ thống.',
    users: 'Quản lý quyền, trạng thái tài khoản và phiên đăng nhập.',
    workspaces: 'Theo dõi thông tin chung của các không gian làm việc.',
    projects: 'Theo dõi trạng thái và tiến độ dự án.',
    audit: 'Lịch sử các thay đổi quyền và trạng thái tài khoản.',
    health: 'Kiểm tra khả năng phản hồi của các dịch vụ.',
  }
  function collapse() {
    const next = !collapsed
    setCollapsed(next)
    localStorage.setItem('tf-sidebar', next ? 'collapsed' : 'expanded')
  }
  const sidebar = <>
    <div className="sideBrand"><Brand /></div>
    <div className="workspace row adminArea">
      <span className="tile"><ShieldCheck size={19}/></span>
      <div className="grow crop"><b>System Admin</b><small>Quản trị hệ thống</small></div>
    </div>
    <nav aria-label="Điều hướng quản trị">
      {sections.map(s => <NavLink end key={s.route} to={'/admin' + (s.route ? '/' + s.route : '')} aria-label={s.title} title={s.title}>
        <s.Icon/><span className="navLabel">{s.title}</span>
      </NavLink>)}
    </nav>
    <div className="adminSideBottom">
      <Link to="/" className="soft adminBack" aria-label="Về TaskFlow" title="Về TaskFlow"><ArrowLeft size={17}/><span className="navLabel">Về TaskFlow</span></Link>
      <div className="profile row">
        <Avatar revision={me.avatarRevision} id={me.id} name={me.fullName}/>
        <div className="grow crop">{me.fullName}<small>System Admin</small></div>
        <button aria-label="Đăng xuất" title="Đăng xuất" className="icon" onClick={() => out.run(session.logout)}><LogOut/></button>
      </div>
      {out.problem}
    </div>
  </>
  return (
    <div className="app dashboardShell adminApp" data-collapsed={collapsed}>
      <a className="skipMain" href="#admin-content">Đến nội dung</a>
      <div className="workspaceAtmosphere" aria-hidden="true"/>
      <aside className="glass side adminSide" aria-label="Thanh điều hướng quản trị">
        <SidebarGlass route={loc.pathname}>{sidebar}</SidebarGlass>
        <button type="button" className="icon sideCollapse" aria-label={collapsed?'Mở rộng thanh bên':'Thu gọn thanh bên'} title={collapsed?'Mở rộng thanh bên':'Thu gọn thanh bên'} aria-expanded={!collapsed} onClick={collapse}>{collapsed?<ChevronRight/>:<ChevronLeft/>}</button>
      </aside>
      <main className="content adminContent" id="admin-content" tabIndex={-1}>
        <header className="top row">
          <button
            aria-label="Menu quản trị"
            className="icon glass mobile adminMenu"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <div className="crumb row grow">
            <ShieldCheck size={17} />
            <Link to="/admin">Quản trị</Link>
            <ChevronRight size={14} />
            <strong className="crop">{section.title}</strong>
          </div>
          {toggle}
          <Link className="icon glass" title="Về TaskFlow" aria-label="Về TaskFlow" to="/">
            <ExternalLink size={18} />
          </Link>
        </header>
        <div className="adminHeading dashHeading">
          <div>
            <h1>{section.title}</h1>
            <p>{desc[section.route]}</p>
          </div>
          {section.route === '' && (
            <div className="row adminHeadingActions"><AdminExportButton kind="overview"/><button className="soft" onClick={()=>void cache.invalidateQueries({predicate:q=>String(q.queryKey[0]).startsWith('/admin/')})}><RefreshCw size={16}/> Cập nhật</button><Link to="/admin/users" className="primary"><UsersRound size={16}/> Quản lý tài khoản</Link></div>
          )}
        </div>
        {section.route === '' ? (
          <Overview />
        ) : section.route === 'health' ? (
          <Health />
        ) : (
          <Listing key={section.route} kind={section.route} me={me} />
        )}
      </main>
      {mobile && <Modal title="Điều hướng quản trị" close={()=>setMobile(false)}><div className="mobileNav adminMobileNav" onClick={e=>{if((e.target as HTMLElement).closest?.('nav a'))setMobile(false)}}>{sidebar}</div></Modal>}
    </div>
  )
}
