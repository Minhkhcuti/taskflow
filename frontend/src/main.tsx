import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useNavigate, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Moon, Sun } from "lucide-react";
import "@fontsource-variable/inter/index.css";
import { session, onExpiry, cache, useData } from "./api";
import type { Me } from "./model";
import { Loading, Problem } from "./ui";
import { Login } from "./auth-screen";
import { Landscape } from "./scenery";
import { Shell } from "./shell";
import "./style.css";
import "./dashboard.css";

const AdminPortal = lazy(() =>
  import("./admin").then((module) => ({ default: module.AdminPortal })),
);

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    const chunkError =
      /Loading chunk|dynamically imported module|Failed to fetch/i.test(
        this.state.error.message,
      );
    return (
      <main className="glass center errorBoundary" role="alert">
        <h2>{chunkError ? "Ứng dụng vừa được cập nhật" : "Đã có lỗi xảy ra"}</h2>
        <p>
          {chunkError
            ? "Phiên bản trang hiện tại đã cũ. Vui lòng tải lại để tiếp tục."
            : "Giao diện gặp sự cố không mong muốn. Bạn có thể tải lại trang."}
        </p>
        <button
          type="button"
          className="primary"
          onClick={() => window.location.reload()}
        >
          Tải lại trang
        </button>
      </main>
    );
  }
}

function Authenticated({ toggle }: { toggle: React.ReactNode }) {
  const loc = useLocation();
  const profile = useData<Me>("/users/me");
  if (!loc.pathname.startsWith("/admin")) return <Shell toggle={toggle} />;
  if (profile.error)
    return (
      <div className="glass center">
        <Problem error={profile.error} retry={profile.refetch} />
      </div>
    );
  if (!profile.data)
    return (
      <div className="glass center">
        <Loading />
      </div>
    );
  return (
    <Suspense
      fallback={
        <div className="glass center">
          <Loading />
        </div>
      }
    >
      <AdminPortal me={profile.data} toggle={toggle} />
    </Suspense>
  );
}
function App() {
  const [me, set] = useState<Me | null>(),
    [error, failure] = useState<unknown>();
  const [dark, theme] = useState(
    () => {
      const saved = localStorage.getItem("tf-theme");
      return saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    },
  );
  const nav = useNavigate();
  function enter(user: Me | null) {
    if (user) cache.setQueryData(["/users/me"], user);
    set(user);
  }
  function resume() {
    failure(null);
    session.resume().then(enter).catch(failure);
  }
  useEffect(() => {
    onExpiry(() => {
      enter(null);
      nav("/", { replace: true });
    });
    resume();
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("tf-theme", dark ? "dark" : "light");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        "content",
        me ? (dark ? "#101526" : "#dfe8ec") : dark ? "#080d16" : "#ccdafa",
      );
    }
  }, [dark, me]);
  useEffect(() => {
    if (me === null) document.title = "Đăng nhập · TaskFlow";
  }, [me]);
  const toggle = (
    <button
      type="button"
      className="icon glass theme celestial-toggle"
      title={dark ? "Chế độ sáng" : "Chế độ tối"}
      aria-label="Đổi giao diện"
      aria-pressed={dark}
      onClick={() => transitionTheme(!dark, theme)}
    >
      <span className="celestial-track" aria-hidden="true">
        <span className="celestial-day"><Sun size={13} /></span>
        <span className="celestial-night"><Moon size={13} /></span>
        <span className="celestial-orb" />
      </span>
    </button>
  );
  return (
    <>
      {(me || me === undefined || error) ? <Landscape dark={dark} /> : null}
      {me ? (
        <Authenticated toggle={toggle} />
      ) : (
        <>
          {toggle}
          {error ? (
            <div className="auth glass center">
              <Problem error={error} retry={resume} />
            </div>
          ) : me === undefined ? (
            <div className="center glass">
              <Loading />
            </div>
          ) : (
            <Login enter={enter} />
          )}
        </>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </QueryClientProvider>,
);

import "./layout.css";
import "./board.css";
import "./workbench.css";

import "./admin.css";

import "./responsive.css";
import "./smooth-motion.css";
import { transitionTheme } from "./theme-motion";
