import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Flag,
  LoaderCircle,
  UserRound,
  X,
  Eye,
  EyeOff,
  Layers3,
  FolderOpen,
  PenTool,
  Blocks,
  Rocket,
  PanelsTopLeft,
} from 'lucide-react'
import { api, ApiError, cache, errorText, fileBlob } from './api'
import { useQuery } from '@tanstack/react-query'
import { date, initials, late, priorities, states, type Task, type Status } from './model'

export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" alt="" />
      TaskFlow
    </span>
  )
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={21} /> Đang tải…
    </div>
  )
}
export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  return error ? (
    <div className="problem" role="alert">
      <AlertTriangle size={17} />
      <span>{errorText(error)}</span>
      {retry && (
        <button type="button" onClick={retry}>
          Thử lại
        </button>
      )}
    </div>
  ) : null
}
export function Empty({
  title,
  children,
  icon = <FolderOpen />,
}: {
  title: string
  children?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="emptyIcon">{icon}</span>
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modalContent">
        <header className="row">
          <h2 className="grow">{title}</h2>
          <button type="button" className="icon" aria-label="Đóng" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Submit({
  busy,
  children,
  danger = false,
  disabled = false,
}: {
  busy: boolean
  disabled?: boolean
  children: ReactNode
  danger?: boolean
}) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className={danger ? 'dangerButton' : 'primary'}
    >
      {busy && <LoaderCircle className="spin" />}
      {children}
    </button>
  )
}
export function Secret({
  name = 'password',
  label = 'Mật khẩu',
  current = false,
}: {
  name?: string
  label?: string
  current?: boolean
}) {
  const [show, set] = useState(false)
  return (
    <label>
      {label}
      <span className="field">
        <input
          name={name}
          required
          autoComplete={current ? 'current-password' : 'new-password'}
          type={show ? 'text' : 'password'}
          minLength={current ? 1 : 12}
          maxLength={current ? undefined : 64}
          placeholder={current ? 'Nhập mật khẩu' : '12 đến 64 ký tự'}
        />
        <button
          className="icon"
          type="button"
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  )
}
export const form = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
}
export const refreshAll = () => cache.invalidateQueries()
export function useAction() {
  const [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false)
  const lock = useRef(false)
  async function run(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && [403, 404, 409].includes(e.status)) void refreshAll()
      setError(e)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { run, error, busy, problem: <Problem error={error} />, clear: () => setError(null) }
}
export function Action({
  path,
  method = 'POST',
  body,
  confirm,
  after,
  children,
  className = 'soft',
  label,
  disabled = false,
}: {
  path: string
  method?: string
  body?: unknown
  confirm?: string
  after?: () => void
  children: ReactNode
  className?: string
  label?: string
  disabled?: boolean
}) {
  const a = useAction(),
    [ask, set] = useState(false)
  const execute = () =>
    a.run(async () => {
      await api(path, method, body)
      set(false)
      after?.()
      // A dialog can remain mounted until the URL transition finishes. Never
      // refetch a deleted task or its comments during that transition.
      if (method === 'DELETE' || path.endsWith('/leave')) {
        const resource = path.split('?')[0].replace(/\/leave$/, '')
        cache.removeQueries({
          predicate: ({ queryKey }) => {
            const key = String(queryKey[0])
            return key === resource || key.startsWith(resource + '/')
          },
        })
      }
      void refreshAll()
    })
  return (
    <>
      <button
        type="button"
        disabled={disabled || a.busy}
        className={className}
        title={label}
        aria-label={label}
        onClick={() => (confirm ? set(true) : execute())}
      >
        {a.busy ? <LoaderCircle className="spin" /> : children}
      </button>
      {ask ? (
        <Modal title="Xác nhận thao tác" close={() => set(false)}>
          <p>{confirm}</p>
          {a.problem}
          <div className="actions">
            <button className="soft" onClick={() => set(false)}>
              Hủy
            </button>
            <button className="primary" disabled={a.busy} onClick={execute}>
              Xác nhận <ArrowRight />
            </button>
          </div>
        </Modal>
      ) : (
        a.problem
      )}
    </>
  )
}
export function Avatar({
  name,
  id = 0,
  size = 32,
  revision,
}: {
  revision?: string | null
  name?: string
  id?: number | null
  size?: number
}) {
  return (
    <span
      className={'avatar c' + ((id || 0) % 6)}
      title={name || 'Chưa giao'}
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {id && revision ? <AvatarPhoto key={revision} id={id} revision={revision} fallback={name ? initials(name) : <UserRound size={size * 0.55}/>} /> : name ? initials(name) : <UserRound size={size * 0.55} />}
    </span>
  )
}
function AvatarPhoto({id,revision,fallback}:{id:number;revision:string;fallback:ReactNode}) {
  const {data,error} = useQuery({queryKey:['avatar',id,revision],queryFn:({signal})=>fileBlob('/users/'+id+'/avatar',signal),staleTime:60_000,gcTime:30_000})
  const [url,setUrl]=useState('')
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    if(!data || error){setUrl('');return}
    const next=URL.createObjectURL(data);setUrl(next);setFailed(false)
    return ()=>URL.revokeObjectURL(next)
  },[data,error])
  return url&&!failed&&!error?<img className="avatar-photo" src={url} alt="" onError={()=>setFailed(true)}/>:<>{fallback}</>
}
export function ProjectIcon({ id }: { id: number }) {
  const Icon = [Blocks, Rocket, PenTool, Layers3, PanelsTopLeft, FolderOpen][id % 6]
  return (
    <span className={'projectIcon c' + (id % 6)}>
      <Icon />
    </span>
  )
}
export function Dot({ status }: { status: Status }) {
  return <i className={'dot ' + status} />
}
export function State({ value }: { value: Status }) {
  return (
    <span className="state">
      <Dot status={value} />
      {states[value]}
    </span>
  )
}
export function PriorityTag({ t }: { t: Task }) {
  return (
    <span className={'priority ' + t.priority}>
      <Flag size={12} fill="currentColor" />
      {priorities[t.priority]}
    </span>
  )
}
export function Due({ t }: { t: Task }) {
  return t.dueDate ? (
    <span className={'due ' + (late(t) ? 'red' : '')} title={date(t.dueDate, true)}>
      <CalendarDays size={14} />
      {date(t.dueDate)}
    </span>
  ) : null
}
export function Done({ yes }: { yes: boolean }) {
  return yes ? <CheckCircle2 className="green" /> : <CircleDashed />
}
export function Pager({
  page,
  total,
  go,
}: {
  page: number
  total: number
  go: (p: number) => void
}) {
  return total > 1 ? (
    <div className="pager">
      <button
        aria-label="Trang trước"
        className="icon"
        disabled={page === 0}
        onClick={() => go(page - 1)}
      >
        <ChevronLeft />
      </button>
      {page + 1} / {total}
      <button
        className="icon"
        aria-label="Trang sau"
        disabled={page >= total - 1}
        onClick={() => go(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  ) : null
}
export function Saved({ text }: { text: string }) {
  return text ? (
    <div role="status" className="row green">
      <Check />
      {text}
    </div>
  ) : null
}
