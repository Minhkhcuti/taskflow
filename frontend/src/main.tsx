import { useEffect, useState } from "react";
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
import { AdminPortal } from "./admin";
import "./style.css";
import "./dashboard.css";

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
  return <AdminPortal me={profile.data} toggle={toggle} />;
}
function App() {
  const [me, set] = useState<Me | null>(),
    [error, failure] = useState<unknown>();
  const [dark, theme] = useState(
    () => localStorage.getItem("tf-theme") === "dark",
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
  }, [dark]);
  const toggle = (
    <button
      type="button"
      className="icon glass theme"
      title={dark ? "Chế độ sáng" : "Chế độ tối"}
      aria-label="Đổi giao diện"
      onClick={() => theme(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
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
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);

import "./layout.css";
import "./board.css";
import "./workbench.css";

import "./admin.css";
