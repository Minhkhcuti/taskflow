import { FileReaderPage } from "./files";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  lazy,
  Suspense,
  type ReactNode,
} from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
} from "react-router-dom";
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
  ChevronLeft,
  Star,
  Layers3,
  Compass,
  ShieldCheck,
  History,
  ChartNoAxesCombined,
  Timer,
  Download,
} from "lucide-react";
import { EntityForm } from "./entity-form";
import { session, useData } from "./api";
import {
  type Space,
  type Project,
  type Me,
  type Invite,
  roles,
  writable,
} from "./model";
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
} from "./ui";
import { Context } from "./context";
import { Account, Inbox, Team, Preferences, ProjectSettings } from "./people";
import { Overview, Projects, MyWork } from "./overview";
import {
  CommandPalette,
  normalizeSearch,
  type Destination,
} from "./navigation";
import { SidebarGlass } from "./sidebar-glass";
import { ViewMotion } from "./view-motion";
import { useCollaboration } from "./collaboration";
import {
  NotificationBell,
  NotificationCenter,
  SyncIndicator,
  type NotificationInbox,
} from "./notifications";
import { WorkspaceActivity } from "./activity";
import { TimeIndicator } from "./time-tracking";

// Board, task editor and drag-and-drop are loaded only when opening a project.
const ProjectView = lazy(() =>
  import("./project").then((module) => ({ default: module.ProjectView })),
);
const Reports = lazy(() =>
  import("./reports").then((module) => ({ default: module.Reports })),
);
const DataExports = lazy(() =>
  import("./data-exports").then((module) => ({ default: module.DataExports })),
);
const Timesheet = lazy(() =>
  import("./timesheet").then((module) => ({ default: module.Timesheet })),
);
const emptyProjects: Project[] = [];

export function Shell({ toggle }: { toggle: ReactNode }) {
  const self = useData<Me>("/users/me"),
    spaces = useData<Space[]>("/workspaces"),
    inbox = useData<Invite[]>("/invitations");
  const nav = useNavigate(),
    loc = useLocation();
  const [popup, set] = useState("");
  const [workspaceQuery, setWorkspaceQuery] = useState("");
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("tf-sidebar") === "collapsed",
  );
  const [pinRevision, setPinRevision] = useState(0);
  const match = useMatch("/w/:wid/*");
  const me = self.data;
  const sync = useCollaboration(me?.id);
  const notificationInbox = useData<NotificationInbox>("/notifications", !!me);
  const all = spaces.data || [];
  const last = Number(localStorage.getItem("tf-space-" + me?.id));
  const w =
    all.find((s) => s.id === Number(match?.params.wid)) ||
    all.find((s) => s.id === last) ||
    all.find((s) => s.status === "ACTIVE") ||
    all[0];
  const base = "/w/" + w?.id,
    projects = useData<Project[]>("/workspaces/" + w?.id + "/projects", !!w);
  const items = projects.data || emptyProjects,
    active =
      w?.status === "ACTIVE" ? items.filter((p) => p.status === "ACTIVE") : [];
  const current = items.find(
    (p) =>
      loc.pathname === base + "/p/" + p.id ||
      loc.pathname === base + "/p/" + p.id + "/settings",
  );
  const inviteCount = inbox.data?.filter((i) => i.status === "PENDING").length;
  const pinKey = "tf-pins-" + me?.id + "-" + w?.id;
  const pinned = (() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(pinKey) || "[]");
      return Array.isArray(raw)
        ? raw.filter((id): id is number => typeof id === "number")
        : [];
    } catch {
      return [];
    }
  })();
  // The revision causes a render after a local preference is updated.
  void pinRevision;
  function togglePin(id: number) {
    const next = pinned.includes(id)
      ? pinned.filter((p) => p !== id)
      : [...pinned, id];
    localStorage.setItem(pinKey, JSON.stringify(next));
    setPinRevision((n) => n + 1);
  }
  function toggleSide() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("tf-sidebar", next ? "collapsed" : "expanded");
  }
  const ordered = [...active].sort(
    (a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)),
  );
  function openSpaces() {
    setWorkspaceQuery("");
    set("spaces");
  }
  const close = () => set("");
  useEffect(() => {
    if (w && me) localStorage.setItem("tf-space-" + me.id, String(w.id));
  }, [me, w]);
  useLayoutEffect(() => {
    set("");
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) {
          set("search");
        }
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const out = useAction();
  const createProject = useCallback(() => set("project"), []);
  const scope = useMemo(
    () =>
      w && me
        ? {
            me,
            w,
            base,
            projects: items,
            projectsPending: projects.isPending,
            createProject,
          }
        : null,
    [w, me, base, items, projects.isPending, createProject],
  );
  const links = w
    ? [
        { to: base, icon: LayoutGrid, title: "Tổng quan" },
        { to: base + "/mine", icon: ListChecks, title: "Việc của tôi" },
        { to: base + "/projects", icon: FolderKanban, title: "Dự án" },
        { to: base + "/people", icon: UsersRound, title: "Thành viên" },
        { to: base + "/activity", icon: History, title: "Hoạt động" },
        { to: base + "/timesheet", icon: Timer, title: "Timesheet" },
        { to: base + "/reports", icon: ChartNoAxesCombined, title: "Báo cáo" },
        { to: base + "/exports", icon: Download, title: "Xuất dữ liệu" },
        { to: base + "/settings", icon: Settings2, title: "Cài đặt" },
      ]
    : [];
  const page =
    loc.pathname === "/notifications"
      ? "Thông báo"
      : loc.pathname === "/account"
        ? "Tài khoản"
        : loc.pathname === "/inbox"
          ? "Lời mời"
          : current?.name ||
            links.find((i) => i.to === loc.pathname)?.title ||
            "Tổng quan";
  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  useEffect(() => {
    document.title = w
      ? `${page} · ${w.name} · TaskFlow`
      : `${page} · TaskFlow`;
  }, [page, w]);

  if (!me || !spaces.data)
    return (
      <div className="glass center">
        {self.error || spaces.error ? (
          <Problem error={self.error || spaces.error} retry={refreshAll} />
        ) : (
          <Loading />
        )}
      </div>
    );
  const sidebar = (
    <>
      <div className="sideBrand">
        <Link to={w ? base : "/"} aria-label="TaskFlow">
          <Brand />
        </Link>
        <button
          type="button"
          className="icon sideCollapse"
          aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          aria-expanded={!collapsed}
          onClick={toggleSide}
        >
          {collapsed ? <ChevronRight /> : <ChevronLeft />}
        </button>
      </div>
      <button
        className="workspace"
        title={w?.name || "Tạo không gian"}
        aria-label="Chuyển không gian làm việc"
        onClick={openSpaces}
      >
        <span className="tile">{w?.name.slice(0, 1).toUpperCase() || "+"}</span>
        <span className="grow crop">
          {w?.name || "Tạo không gian"}
          <small>
            {w
              ? w.status === "ARCHIVED"
                ? "Đã lưu trữ"
                : roles[w.myRole]
              : "Không gian làm việc"}
          </small>
        </span>
        <ChevronDown size={16} />
      </button>
      <nav aria-label="Điều hướng chính">
        {links.map((l) => (
          <NavLink
            to={l.to}
            end
            key={l.to}
            title={l.title}
            aria-label={l.title}
          >
            <l.icon />
            <span className="navLabel">{l.title}</span>
          </NavLink>
        ))}
        {me.systemRole === "ADMIN" && (
          <NavLink
            to="/admin"
            title="Quản trị hệ thống"
            aria-label="Quản trị hệ thống"
          >
            <ShieldCheck />
            <span className="navLabel">Quản trị hệ thống</span>
          </NavLink>
        )}
        <NavLink to="/inbox" title="Lời mời" aria-label="Lời mời">
          <Bell />
          <span className="navLabel">Lời mời</span>
          {!!inviteCount && <b className="badge">{inviteCount}</b>}
        </NavLink>
      </nav>
      {w && (
        <>
          <div className="cap">
            Dự án{" "}
            {writable(w) && (
              <button
                className="icon mini"
                aria-label="Thêm dự án"
                onClick={() => set("project")}
              >
                <Plus />
              </button>
            )}
          </div>
          <nav className="shortcuts" aria-label="Dự án đang mở">
            {ordered.map((p) => (
              <div className="sideProject" key={p.id}>
                <NavLink
                  to={base + "/p/" + p.id}
                  title={p.name}
                  aria-label={p.name}
                >
                  <ProjectIcon id={p.id} />
                  <span className="crop">{p.name}</span>
                </NavLink>
                <button
                  type="button"
                  className="icon pinProject"
                  aria-label={
                    (pinned.includes(p.id) ? "Bỏ ghim " : "Ghim ") + p.name
                  }
                  title={pinned.includes(p.id) ? "Bỏ ghim dự án" : "Ghim dự án"}
                  aria-pressed={pinned.includes(p.id)}
                  onClick={() => togglePin(p.id)}
                >
                  <Star size={14} />
                </button>
              </div>
            ))}
            {!active.length && <small>Chưa có dự án đang mở</small>}
          </nav>
        </>
      )}
      <div className="profile row">
        <NavLink
          to="/account"
          className="row grow"
          title="Tài khoản cá nhân"
          aria-label="Tài khoản cá nhân"
        >
          <Avatar
            revision={me.avatarRevision}
            id={me.id}
            name={me.fullName}
            size={38}
          />
          <span className="crop">
            {me.fullName}
            <small>Tài khoản cá nhân</small>
          </span>
        </NavLink>
        <button
          className="icon mini"
          aria-label="Đăng xuất"
          title="Đăng xuất"
          onClick={() => set("logout")}
        >
          <LogOut />
        </button>
      </div>
    </>
  );
  const destinations: Destination[] = [
    ...links.map((l) => ({
      id: l.to,
      title: l.title,
      group: "Điều hướng",
      icon: l.icon,
      run: () => nav(l.to),
    })),
    {
      id: "/notifications",
      title: "Thông báo",
      group: "Điều hướng",
      icon: Bell,
      run: () => nav("/notifications"),
    },
    {
      id: "/inbox",
      title: "Lời mời",
      group: "Điều hướng",
      icon: Bell,
      run: () => nav("/inbox"),
    },
    {
      id: "/account",
      title: "Tài khoản",
      group: "Điều hướng",
      icon: UserRound,
      run: () => nav("/account"),
    },
    ...(me.systemRole === "ADMIN"
      ? [
          {
            id: "/admin",
            title: "Quản trị hệ thống",
            group: "Điều hướng",
            icon: ShieldCheck,
            run: () => nav("/admin"),
          },
        ]
      : []),
    ...items.map((p) => ({
      id: "project-" + p.id,
      title: p.name,
      detail: p.status === "ARCHIVED" ? "Đã lưu trữ" : w?.name,
      group: "Dự án",
      icon: FolderKanban,
      run: () => nav(base + "/p/" + p.id),
    })),
    ...all.map((s) => ({
      id: "space-" + s.id,
      title: s.name,
      detail: s.status === "ARCHIVED" ? "Đã lưu trữ" : roles[s.myRole],
      group: "Không gian làm việc",
      icon: Layers3,
      run: () => nav("/w/" + s.id),
    })),
    ...(w && writable(w)
      ? [
          {
            id: "new-project",
            title: "Tạo dự án",
            group: "Hành động",
            icon: Plus,
            run: () => set("project"),
          },
        ]
      : []),
    {
      id: "new-space",
      title: "Tạo không gian",
      group: "Hành động",
      icon: Plus,
      run: () => set("space"),
    },
  ];
  const reader = loc.pathname.match(
    /^\/reader\/tasks\/(\d+)\/attachments\/(\d+)$/,
  );
  if (reader)
    return (
      <Context.Provider value={scope}>
        <FileReaderPage task={reader[1]} file={reader[2]} />
      </Context.Provider>
    );
  return (
    <Context.Provider value={scope}>
      <div className="app dashboardShell" data-collapsed={collapsed}>
        <a className="skipMain" href="#workspace-content">
          Đến nội dung
        </a>
        <div className="workspaceAtmosphere" aria-hidden="true" />
        <aside className="glass side" aria-label="Thanh điều hướng">
          <SidebarGlass route={loc.pathname}>{sidebar}</SidebarGlass>
        </aside>
        <main className="content" id="workspace-content" tabIndex={-1}>
          <header className="top row">
            <button
              className="icon glass mobile"
              aria-label="Menu"
              onClick={() => set("menu")}
            >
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
                set("search");
              }}
            >
              <Search />
              <span>Tìm nhanh</span>
              <kbd>{isMac ? "⌘ K" : "Ctrl K"}</kbd>
            </button>
            <TimeIndicator />
            {toggle}
            <SyncIndicator status={sync} />
            <NotificationBell
              count={notificationInbox.data?.unreadCount || 0}
              open={() => set("notifications")}
            />
            <Link
              to="/account"
              className="smallUser"
              aria-label="Tài khoản cá nhân"
            >
              <Avatar
                revision={me.avatarRevision}
                id={me.id}
                name={me.fullName}
                size={38}
              />
            </Link>
          </header>
          {w?.status === "ARCHIVED" && match && (
            <div className="banner glass">
              <Archive /> Không gian đã lưu trữ · Chỉ xem
            </div>
          )}
          <ViewMotion scene={loc.pathname}>
            <Routes>
              <Route path="/account" element={<Account me={me} />} />
              <Route path="/inbox" element={<Inbox />} />
              <Route
                path="/notifications"
                element={
                  <div className="notification-page">
                    <div className="heading">
                      <h1>Thông báo</h1>
                    </div>
                    <div className="glass panel">
                      <NotificationCenter status={sync} />
                    </div>
                  </div>
                }
              />
              {w && (
                <>
                  <Route path={base} element={<Overview key={base} />} />
                  <Route
                    path={base + "/mine"}
                    element={<MyWork key={base} />}
                  />
                  <Route
                    path={base + "/people"}
                    element={<Team key={base} />}
                  />
                  <Route
                    path={base + "/activity"}
                    element={<WorkspaceActivity key={base} />}
                  />
                  <Route
                    path={base + "/timesheet"}
                    element={
                      <Suspense fallback={<Loading />}>
                        <Timesheet key={base} />
                      </Suspense>
                    }
                  />
                  <Route
                    path={base + "/reports"}
                    element={
                      <Suspense fallback={<Loading />}>
                        <Reports key={base} />
                      </Suspense>
                    }
                  />
                  <Route
                    path={base + "/exports"}
                    element={
                      <Suspense fallback={<Loading />}>
                        <DataExports key={base} />
                      </Suspense>
                    }
                  />
                  <Route
                    path={base + "/settings"}
                    element={<Preferences key={base} />}
                  />
                  <Route
                    path={base + "/projects"}
                    element={<Projects key={base} />}
                  />
                  <Route
                    path={base + "/p/:id/*"}
                    element={
                      projects.isPending ? (
                        <Loading />
                      ) : current ? (
                        loc.pathname.endsWith("/settings") ? (
                          <ProjectSettings project={current} key={current.id} />
                        ) : (
                          <Suspense fallback={<Loading />}>
                            <ProjectView project={current} key={current.id} />
                          </Suspense>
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
                      <Empty
                        title={"Chào " + me.fullName + "!"}
                        icon={<Compass />}
                      >
                        <p>
                          Tạo không gian cho nhóm của bạn hoặc mở lời mời để
                          tham gia.
                        </p>
                        <button
                          className="primary"
                          onClick={() => set("space")}
                        >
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
          </ViewMotion>
          {w && (
            <Problem error={projects.error} retry={() => projects.refetch()} />
          )}
        </main>
        {popup === "notifications" && (
          <Modal title="Thông báo" close={close}>
            <NotificationCenter compact close={close} status={sync} />
            <Link className="notification-all" to="/inbox" onClick={close}>
              Xem lời mời tham gia{inviteCount ? " (" + inviteCount + ")" : ""}
            </Link>
          </Modal>
        )}
        {popup === "menu" && (
          <Modal title="Điều hướng" close={close}>
            <div
              className="mobileNav"
              onClick={(e) => {
                if ((e.target as Element).closest("a")) close();
              }}
            >
              {sidebar}
            </div>
          </Modal>
        )}
        {popup === "spaces" && (
          <Modal title="Không gian làm việc" close={close}>
            <input
              aria-label="Tìm không gian"
              type="search"
              placeholder="Tìm không gian…"
              value={workspaceQuery}
              onChange={(e) => setWorkspaceQuery(e.target.value)}
            />
            <div className="options spaceOptions">
              {!all.filter((s) =>
                normalizeSearch(s.name).includes(
                  normalizeSearch(workspaceQuery),
                ),
              ).length && <p>Không tìm thấy không gian phù hợp.</p>}
              {all
                .filter((s) =>
                  normalizeSearch(s.name).includes(
                    normalizeSearch(workspaceQuery),
                  ),
                )
                .map((s) => (
                  <Link
                    key={s.id}
                    to={"/w/" + s.id}
                    onClick={close}
                    className="option"
                  >
                    <span className="tile">{s.name[0].toUpperCase()}</span>
                    <span className="grow crop">
                      {s.name}
                      <small>
                        {roles[s.myRole]}
                        {s.status === "ARCHIVED" ? " · Lưu trữ" : ""}
                      </small>
                    </span>
                    {s.id === w?.id && <Check aria-label="Đang chọn" />}
                  </Link>
                ))}
            </div>
            <button className="primary" onClick={() => set("space")}>
              <Plus />
              Tạo không gian
            </button>
          </Modal>
        )}
        {popup === "space" && (
          <EntityForm close={close} created={(x) => nav("/w/" + x.id)} />
        )}
        {popup === "project" && w && (
          <EntityForm
            space={w}
            close={close}
            created={(x) => nav(base + "/p/" + x.id)}
          />
        )}
        {popup === "logout" && (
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
        {popup === "search" && (
          <CommandPalette
            entries={destinations}
            spaces={all}
            open={nav}
            close={close}
          />
        )}
      </div>
    </Context.Provider>
  );
}
