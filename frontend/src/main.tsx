import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useNavigate, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ArrowRight, Moon, Sun } from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import { session, onExpiry, cache, ApiError, useData } from './api'
import type { Me } from './model'
import { Brand, Secret, Submit, form, Loading, Problem, useAction } from './ui'
import { Landscape } from './scenery'
import { Shell } from './shell'
import { AdminPortal } from './admin'
import './style.css'

function Login({ enter }: { enter: (me: Me) => void }) {
  const [register, set] = useState(false),
    [created, saved] = useState(false)
  const a = useAction()
  function submit(e: FormEvent<HTMLFormElement>) {
    const { fullName, email, password, confirm } = form(e)
    a.run(async () => {
      if (register) {
        if (password !== confirm) throw Error('Mật khẩu nhập lại chưa khớp.')
        if (fullName.trim().length < 2) throw Error('Họ tên cần ít nhất hai ký tự.')
        await session.register(fullName.trim(), email.trim(), password)
        saved(true)
        set(false)
      }
      try {
        enter(await session.signIn(email.trim(), password))
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) throw Error('Email hoặc mật khẩu chưa đúng.')
        throw e
      }
    })
  }
  return (
    <main className="login">
      <div className="auth glass">
        <Brand />
        <h1>{register ? 'Tạo tài khoản' : 'Chào bạn trở lại'}</h1>
        <p>
          {register
            ? 'Bắt đầu làm việc cùng đội của bạn.'
            : created
              ? 'Đã tạo tài khoản. Hãy đăng nhập để tiếp tục.'
              : 'Đăng nhập để mở không gian làm việc.'}
        </p>
        <form onSubmit={submit}>
          {register && (
            <label>
              Họ và tên
              <input
                name="fullName"
                autoComplete="name"
                placeholder="Nguyễn Minh An"
                required
                minLength={2}
                maxLength={100}
              />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              placeholder="ban@example.com"
            />
          </label>
          <Secret current={!register} />
          {register && <Secret name="confirm" label="Nhập lại mật khẩu" />}
          {a.problem}
          <Submit busy={a.busy}>
            {register ? 'Tạo tài khoản' : 'Đăng nhập'}
            <ArrowRight />
          </Submit>
        </form>
        <div className="loginSwitch">
          {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <button
            className="link"
            disabled={a.busy}
            onClick={() => {
              a.clear()
              saved(false)
              set(!register)
            }}
          >
            {register ? 'Đăng nhập' : 'Đăng ký'}
          </button>
        </div>
      </div>
    </main>
  )
}
function Authenticated({ toggle }: { toggle: React.ReactNode }) {
  const loc = useLocation()
  const profile = useData<Me>('/users/me')
  if (!loc.pathname.startsWith('/admin')) return <Shell toggle={toggle} />
  if (profile.error)
    return (
      <div className="glass center">
        <Problem error={profile.error} retry={profile.refetch} />
      </div>
    )
  if (!profile.data)
    return (
      <div className="glass center">
        <Loading />
      </div>
    )
  return <AdminPortal me={profile.data} toggle={toggle} />
}
function App() {
  const [me, set] = useState<Me | null>(),
    [error, failure] = useState<unknown>()
  const [dark, theme] = useState(() => localStorage.getItem('tf-theme') === 'dark')
  const nav = useNavigate()
  function enter(user: Me | null) {
    if (user) cache.setQueryData(['/users/me'], user)
    set(user)
  }
  function resume() {
    failure(null)
    session.resume().then(enter).catch(failure)
  }
  useEffect(() => {
    onExpiry(() => {
      enter(null)
      nav('/', { replace: true })
    })
    resume()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('tf-theme', dark ? 'dark' : 'light')
  }, [dark])
  const toggle = (
    <button
      type="button"
      className="icon glass theme"
      title={dark ? 'Chế độ sáng' : 'Chế độ tối'}
      aria-label="Đổi giao diện"
      onClick={() => theme(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
  return (
    <>
      <Landscape dark={dark} />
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
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
)

import './layout.css'
import './board.css'
import './workbench.css'

import './admin.css'
