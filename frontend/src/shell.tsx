import { useState, useEffect, type ReactNode } from 'react'
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
} from 'react-router-dom'
import {
  Archive,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings2,
  UsersRound,
  ListChecks,
  UserRound,
  CornerDownLeft,
  Compass,
  ShieldCheck,
} from 'lucide-react'
import { EntityForm } from './entity-form'
import { session, useData } from './api'
import { type Space, type Project, type Me, type Invite, roles, writable } from './model'
import {
  Avatar,
  Brand,
  Modal,
  Loading,
  Problem,
  Empty,
  ProjectIcon,
  useAction,
  refreshAll,
} from './ui'
import { Context } from './context'
import { Account, Inbox, Team, Preferences, ProjectSettings } from './people'
import { Overview, Projects, MyWork } from './overview'
import { ProjectView } from './project'

export function Shell({ toggle }: { toggle: ReactNode }) {
  const self = useData<Me>('/users/me'),
    spaces = useData<Space[]>('/workspaces'),
    inbox = useData<Invite[]>('/invitations')
  const nav = useNavigate(),
    loc = useLocation()
  const [popup, set] = useState(''),
    [search, find] = useState('')
  const match = useMatch('/w/:wid/*')
  const me = self.data
  const all = spaces.data || []
  const last = Number(localStorage.getItem('tf-space-' + me?.id))
  const w =
    all.find((s) => s.id === Number(match?.params.wid)) ||
    all.find((s) => s.id === last) ||
    all.find((s) => s.status === 'ACTIVE') ||
    all[0]
  const base = '/w/' + w?.id,
    projects = useData<Project[]>('/workspaces/' + w?.id + '/projects', !!w)
  const items = projects.data || [],
    active = items.filter((p) => p.status === 'ACTIVE')
  const current = items.find(
    (p) =>
      loc.pathname === base + '/p/' + p.id || loc.pathname === base + '/p/' + p.id + '/settings',
  )
  const inviteCount = inbox.data?.filter((i) => i.status === 'PENDING').length
  const close = () => set('')
  useEffect(() => {
    if (w && me) localStorage.setItem('tf-space-' + me.id, String(w.id))
  }, [me, w])
  useEffect(() => {
    close()
    window.scrollTo(0, 0)
  }, [loc.pathname])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) {
          find('')
          set('search')
        }
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const out = useAction()
  if (!me || !spaces.data)
    return (
      <div className="glass center">
        {self.error || spaces.error ? (
          <Problem error={self.error || spaces.error} retry={refreshAll} />
        ) : (
          <Loading />
        )}
      </div>
    )
  const links = w
    ? [
        { to: base, icon: LayoutGrid, title: 'Tổng quan' },
        { to: base + '/mine', icon: ListChecks, title: 'Việc của tôi' },
        { to: base + '/projects', icon: FolderKanban, title: 'Dự án' },
        { to: base + '/people', icon: UsersRound, title: 'Thành viên' },
        { to: base + '/settings', icon: Settings2, title: 'Cài đặt' },
      ]
    : []
  const page =
    loc.pathname === '/account'
      ? 'Tài khoản'
      : loc.pathname === '/inbox'
        ? 'Lời mời'
        : current?.name || links.find((i) => i.to === loc.pathname)?.title || 'Tổng quan'
  const sidebar = (
    <>
      <Brand />
      <button className="workspace" onClick={() => set('spaces')}>
        <span className="tile">{w?.name.slice(0, 1).toUpperCase() || '+'}</span>
        <span className="grow crop">
          {w?.name || 'Tạo không gian'}
          <small>
            {w ? (w.status === 'ARCHIVED' ? 'Đã lưu trữ' : roles[w.myRole]) : 'Không gian làm việc'}
          </small>
        </span>
        <ChevronDown size={16} />
      </button>
      <nav>
        {links.map((l) => (
          <NavLink to={l.to} end key={l.to}>
            <l.icon />
            {l.title}
          </NavLink>
        ))}
        {me.systemRole === 'ADMIN' && (
          <NavLink to="/admin">
            <ShieldCheck />
            Quản trị hệ thống
          </NavLink>
        )}
        <NavLink to="/inbox">
          <Bell />
          Lời mời{!!inviteCount && <b className="badge">{inviteCount}</b>}
        </NavLink>
      </nav>
      {w && (
        <>
          <div className="cap">
            Dự án{' '}
            {writable(w) && (
              <button className="icon mini" aria-label="Thêm dự án" onClick={() => set('project')}>
                <Plus />
              </button>
            )}
          </div>
          <nav className="shortcuts">
            {active.map((p) => (
              <NavLink key={p.id} to={base + '/p/' + p.id}>
                <ProjectIcon id={p.id} />
                <span className="crop">{p.name}</span>
              </NavLink>
            ))}
            {!active.length && <small>Chưa có dự án đang mở</small>}
          </nav>
        </>
      )}
      <div className="profile row">
        <NavLink to="/account" className="row grow">
          <Avatar id={me.id} name={me.fullName} size={38} />
          <span className="crop">
            {me.fullName}
            <small>Tài khoản cá nhân</small>
          </span>
        </NavLink>
        <button
          className="icon mini"
          aria-label="Đăng xuất"
          title="Đăng xuất"
          onClick={() => set('logout')}
        >
          <LogOut />
        </button>
      </div>
    </>
  )
  const results = [
    ...links,
    ...items.map((p) => ({ to: base + '/p/' + p.id, title: p.name, icon: FolderKanban })),
    { to: '/inbox', title: 'Lời mời', icon: Bell },
    { to: '/account', title: 'Tài khoản', icon: UserRound },
  ].filter((x) => x.title.toLowerCase().includes(search.toLowerCase().trim()))
  const scope = w ? { me, w, base, projects: items, createProject: () => set('project') } : null
  return (
    <Context.Provider value={scope}>
      <div className="app">
        <aside className="glass side">{sidebar}</aside>
        <main className="content">
          <header className="top row">
            <button className="icon glass mobile" aria-label="Menu" onClick={() => set('menu')}>
              <Menu />
            </button>
            <div className="crumb row grow">
              {w && (
                <>
                  <Link to={base} className="crop">
                    {w.name}
                  </Link>
                  <ChevronRight />
                </>
              )}
              <strong className="crop">{page}</strong>
            </div>
            <button
              className="glass jump"
              aria-label="Tìm trang và dự án"
              onClick={() => {
                find('')
                set('search')
              }}
            >
              <Search />
              <span>Tìm nhanh</span>
              <kbd>Ctrl K</kbd>
            </button>
            {toggle}
            <Link to="/inbox" aria-label="Lời mời" className="glass icon notify">
              <Bell />
              {!!inviteCount && <i />}
            </Link>
            <Link to="/account" className="smallUser">
              <Avatar id={me.id} name={me.fullName} size={38} />
            </Link>
          </header>
          {w?.status === 'ARCHIVED' && match && (
            <div className="banner glass">
              <Archive /> Không gian đã lưu trữ · Chỉ xem
            </div>
          )}
          <Routes>
            <Route path="/account" element={<Account me={me} />} />
            <Route path="/inbox" element={<Inbox />} />
            {w && (
              <>
                <Route path={base} element={<Overview key={base} />} />
                <Route path={base + '/mine'} element={<MyWork key={base} />} />
                <Route path={base + '/people'} element={<Team key={base} />} />
                <Route path={base + '/settings'} element={<Preferences key={base} />} />
                <Route path={base + '/projects'} element={<Projects key={base} />} />
                <Route
                  path={base + '/p/:id/*'}
                  element={
                    projects.isPending ? (
                      <Loading />
                    ) : current ? (
                      loc.pathname.endsWith('/settings') ? (
                        <ProjectSettings project={current} key={current.id} />
                      ) : (
                        <ProjectView project={current} key={current.id} />
                      )
                    ) : (
                      <div className="panel glass">
                        <Empty title="Dự án không khả dụng">
                          <Link className="soft" to={base}>
                            Quay về tổng quan
                          </Link>
                        </Empty>
                      </div>
                    )
                  }
                />
              </>
            )}
            <Route
              path="*"
              element={
                w ? (
                  <Navigate to={base} replace />
                ) : (
                  <div className="glass panel welcome">
                    <Empty title={'Chào ' + me.fullName + '!'} icon={<Compass />}>
                      <p>Tạo không gian cho nhóm của bạn hoặc mở lời mời để tham gia.</p>
                      <button className="primary" onClick={() => set('space')}>
                        <Plus />
                        Tạo không gian
                      </button>
                      <Link to="/inbox" className="link">
                        Xem lời mời
                      </Link>
                    </Empty>
                  </div>
                )
              }
            />
          </Routes>
          {w && <Problem error={projects.error} retry={() => projects.refetch()} />}
        </main>
        {popup === 'menu' && (
          <Modal title="Điều hướng" close={close}>
            <div
              className="mobileNav"
              onClick={(e) => {
                if ((e.target as Element).closest('a')) close()
              }}
            >
              {sidebar}
            </div>
          </Modal>
        )}
        {popup === 'spaces' && (
          <Modal title="Không gian làm việc" close={close}>
            <div className="options">
              {all.map((s) => (
                <Link key={s.id} to={'/w/' + s.id} onClick={close} className="option">
                  <span className="tile">{s.name[0].toUpperCase()}</span>
                  <span className="grow crop">
                    {s.name}
                    <small>
                      {roles[s.myRole]}
                      {s.status === 'ARCHIVED' ? ' · Lưu trữ' : ''}
                    </small>
                  </span>
                  {s.id === w?.id && <Check />}
                </Link>
              ))}
            </div>
            <button className="primary" onClick={() => set('space')}>
              <Plus />
              Tạo không gian
            </button>
          </Modal>
        )}
        {popup === 'space' && <EntityForm close={close} created={(x) => nav('/w/' + x.id)} />}
        {popup === 'project' && w && (
          <EntityForm space={w} close={close} created={(x) => nav(base + '/p/' + x.id)} />
        )}
        {popup === 'logout' && (
          <Modal close={close} title="Đăng xuất?">
            <p>Bạn sẽ đăng xuất khỏi phiên làm việc trên trình duyệt này.</p>
            {out.problem}
            <div className="actions">
              <button className="soft" onClick={close}>
                Hủy
              </button>
              <button
                disabled={out.busy}
                className="primary"
                onClick={() => out.run(session.logout)}
              >
                Đăng xuất
              </button>
            </div>
          </Modal>
        )}
        {popup === 'search' && (
          <Modal title="Tìm nhanh" close={close}>
            <input
              type="search"
              value={search}
              placeholder="Nhập tên dự án hoặc trang…"
              aria-label="Tìm nhanh"
              onChange={(e) => find(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results.length) {
                  nav(results[0].to)
                  close()
                }
              }}
            />
            <div className="options">
              {results.map((r) => (
                <Link className="option" key={r.to} to={r.to} onClick={close}>
                  <r.icon />
                  <span className="grow crop">{r.title}</span>
                  <CornerDownLeft />
                </Link>
              ))}
              {!results.length && <Empty title="Không có kết quả" />}
            </div>
          </Modal>
        )}
      </div>
    </Context.Provider>
  )
}
