import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Mail,
  Archive,
  ArchiveRestore,
  Crown,
  LogOut,
  Pencil,
  Plus,
  Send,
  UserRoundPlus,
  UserRoundMinus,
  ShieldCheck,
  KeyRound,
} from 'lucide-react'
import { api, cache, forget, useData } from './api'
import {
  type Invite,
  type Me,
  type Member,
  type Project,
  roles,
  invites,
  date,
  writable,
} from './model'
import { useSpace } from './context'
import {
  Avatar,
  Empty,
  Action,
  Loading,
  Problem,
  form,
  useAction,
  Submit,
  Secret,
  Saved,
  refreshAll,
} from './ui'
import { EntityForm } from './entity-form'
import { GlassQualityControl } from './glass-quality'

export function Account({ me }: { me: Me }) {
  const profile = useAction(),
    pass = useAction()
  const [saved, set] = useState('')
  function save(e: FormEvent<HTMLFormElement>) {
    const { fullName } = form(e)
    profile.run(async () => {
      if (fullName.trim().length < 2) throw Error('Họ tên cần ít nhất hai ký tự.')
      const user = await api<Me>('/users/me', 'PUT', { fullName: fullName.trim() })
      cache.setQueryData(['/users/me'], user)
      set('Đã lưu hồ sơ')
      void refreshAll()
    })
  }
  function change(e: FormEvent<HTMLFormElement>) {
    const { currentPassword, newPassword, confirm } = form(e)
    pass.run(async () => {
      if (confirm !== newPassword) throw Error('Mật khẩu nhập lại chưa khớp.')
      if (currentPassword === newPassword) throw Error('Hãy chọn mật khẩu khác mật khẩu hiện tại.')
      await api('/users/me/password', 'PUT', { currentPassword, newPassword })
      forget()
    })
  }
  return (
    <>
      <div className="heading">
        <h1>Tài khoản cá nhân</h1>
      </div>
      <div className="split">
        <section className="glass panel">
          <div className="row">
            <Avatar id={me.id} size={64} name={me.fullName} />
            <div className="crop">
              <h2>{me.fullName}</h2>
              <small>Tham gia {date(me.createdAt, true)}</small>
            </div>
          </div>
          <form onSubmit={save} onChange={() => set('')}>
            <label>
              Email
              <input value={me.email} readOnly type="email" />
            </label>
            <label>
              Họ và tên
              <input
                required
                minLength={2}
                maxLength={100}
                name="fullName"
                defaultValue={me.fullName}
              />
            </label>
            {profile.problem}
            <Saved text={saved} />
            <Submit busy={profile.busy}>Lưu hồ sơ</Submit>
          </form>
        </section>
        <section className="glass panel">
          <h2>
            <KeyRound /> Đổi mật khẩu
          </h2>
          <p>Sau khi đổi, bạn sẽ cần đăng nhập lại trên tất cả thiết bị.</p>
          <form onSubmit={change}>
            <Secret name="currentPassword" label="Mật khẩu hiện tại" current />
            <Secret name="newPassword" label="Mật khẩu mới" />
            <Secret name="confirm" label="Nhập lại mật khẩu mới" />
            {pass.problem}
            <Submit busy={pass.busy}>Đổi mật khẩu</Submit>
          </form>
        </section>
      </div>
      <GlassQualityControl />
    </>
  )
}
function Invitations({ sent }: { sent?: number }) {
  const path = sent ? '/workspaces/' + sent + '/invitations' : '/invitations'
  const { data, error, refetch } = useData<Invite[]>(path)
  if (error) return <Problem error={error} retry={refetch} />
  if (!data) return <Loading />
  if (!data.length) return <Empty icon={<Mail />} title="Chưa có lời mời" />
  return data.map((i) => {
    const pending = i.status === 'PENDING' && i.workspaceStatus === 'ACTIVE'
    const url = path + '/' + i.id
    return (
      <div className="line" key={i.id}>
        <Avatar id={i.recipientId} name={sent ? i.recipientName : i.workspaceName} size={40} />
        <div className="grow">
          <b>{sent ? i.recipientName : i.workspaceName}</b>
          <small>
            {sent ? 'Gửi bởi ' : 'Người mời '}
            {i.inviterName} ·{' '}
            {i.status === 'PENDING'
              ? 'Hết hạn ' + date(i.expiresAt, true)
              : date(i.createdAt, true)}
          </small>
        </div>
        {pending ? (
          sent ? (
            <Action path={url + '/cancel'} confirm="Hủy lời mời tham gia này?">
              Hủy lời mời
            </Action>
          ) : (
            <div className="row">
              <Action path={url + '/decline'} confirm={'Từ chối tham gia ' + i.workspaceName + '?'}>
                Từ chối
              </Action>
              <Action className="primary" path={url + '/accept'}>
                <Check />
                Tham gia
              </Action>
            </div>
          )
        ) : (
          <span className="pill">
            {i.workspaceStatus === 'ARCHIVED' ? 'Đã lưu trữ' : invites[i.status]}
          </span>
        )}
      </div>
    )
  })
}
export function Inbox() {
  return (
    <>
      <div className="heading">
        <h1>Lời mời</h1>
      </div>
      <section className="glass panel">
        <h2>Không gian làm việc</h2>
        <Invitations />
      </section>
    </>
  )
}
export function Team() {
  const { w } = useSpace()
  const [sent, set] = useState(false),
    a = useAction()
  function invite(e: FormEvent<HTMLFormElement>) {
    const el = e.currentTarget,
      { email } = form(e)
    a.run(async () => {
      set(false)
      await api('/workspaces/' + w.id + '/invitations', 'POST', { email: email.trim() })
      el.reset()
      set(true)
      void refreshAll()
    })
  }
  return (
    <>
      <div className="heading">
        <h1>Thành viên</h1>
      </div>
      {writable(w) && (
        <section className="glass panel">
          <h2>
            <UserRoundPlus />
            Mời vào không gian
          </h2>
          <p>Nhập email của người đã đăng ký TaskFlow. Họ sẽ nhận lời mời trong ứng dụng.</p>
          <form className="inline" onSubmit={invite}>
            <input
              type="email"
              name="email"
              aria-label="Email"
              required
              maxLength={254}
              placeholder="thanhvien@example.com"
              onChange={() => set(false)}
            />
            <Submit busy={a.busy}>
              <Send />
              Gửi lời mời
            </Submit>
          </form>
          {a.problem}
          <Saved text={sent ? 'Đã gửi lời mời' : ''} />
        </section>
      )}
      <Members />
      {w.myRole !== 'MEMBER' && (
        <section className="glass panel">
          <h2>Lời mời đã gửi</h2>
          <Invitations sent={w.id} />
        </section>
      )}
    </>
  )
}
function Members({ p }: { p?: Project }) {
  const { me, w } = useSpace()
  const path = (p ? '/projects/' + p.id : '/workspaces/' + w.id) + '/members'
  const list = useData<Member[]>(path)
  const edit = writable(w) && (!p || p.status === 'ACTIVE')
  const candidates = useData<Member[]>('/workspaces/' + w.id + '/members', !!p && edit)
  const a = useAction()
  const possible = candidates.data?.filter((m) => !list.data?.some((x) => x.userId === m.userId))
  function add(e: FormEvent<HTMLFormElement>) {
    const { userId } = form(e)
    a.run(async () => {
      await api(path, 'POST', { userId: Number(userId) })
      await refreshAll()
    })
  }
  return (
    <section className="glass panel">
      <h2>
        {p ? 'Thành viên dự án' : 'Danh sách thành viên'}{' '}
        <span className="pill">{list.data?.length || 0}</span>
      </h2>
      {p && <p>Chỉ những người có tên trong danh sách dự án mới nhận được việc.</p>}
      {p && edit && (
        <>
          <Problem error={candidates.error} retry={candidates.refetch} />
          {!!possible?.length && (
            <form className="inline" onSubmit={add}>
              <select aria-label="Thành viên không gian" name="userId" required defaultValue="">
                <option disabled value="">
                  Chọn người trong không gian
                </option>
                {possible.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
              <Submit busy={a.busy}>
                <Plus />
                Thêm vào dự án
              </Submit>
            </form>
          )}
          {a.problem}
        </>
      )}
      {list.error ? (
        <Problem error={list.error} retry={list.refetch} />
      ) : !list.data ? (
        <Loading />
      ) : !list.data.length ? (
        <Empty title="Chưa có thành viên" />
      ) : (
        list.data.map((m) => {
          const role = (m.role || m.workspaceRole)!,
            owner = w.myRole === 'OWNER',
            self = m.userId === me.id
          const url = path + '/' + m.userId
          const remove = edit && (p || (!self && role !== 'OWNER' && (owner || role === 'MEMBER')))
          return (
            <div key={m.userId} className="line">
              <Avatar name={m.fullName} id={m.userId} size={40} />
              <div className="grow">
                <b>
                  {m.fullName}
                  {self ? ' (bạn)' : ''}
                </b>
                <small>Từ {date(m.joinedAt, true)}</small>
              </div>
              <span className="pill">
                {role === 'OWNER' ? <Crown /> : role === 'ADMIN' ? <ShieldCheck /> : null}
                {roles[role]}
              </span>
              {edit && !p && owner && !self && (
                <Action
                  path={url + '/role'}
                  method="PUT"
                  confirm={
                    'Đổi vai trò của ' +
                    m.fullName +
                    ' thành ' +
                    (role === 'ADMIN' ? 'thành viên' : 'quản trị viên') +
                    '?'
                  }
                  body={{ role: role === 'ADMIN' ? 'MEMBER' : 'ADMIN' }}
                >
                  {role === 'ADMIN' ? 'Hạ quyền' : 'Cấp quyền quản trị'}
                </Action>
              )}
              {remove && (
                <Action
                  path={url}
                  className="icon red"
                  method="DELETE"
                  label={'Gỡ ' + m.fullName}
                  confirm={
                    'Gỡ ' +
                    m.fullName +
                    ' khỏi ' +
                    (p ? 'dự án' : 'không gian') +
                    '? Các việc đã giao cho người này trong phạm vi đó sẽ bị bỏ giao.'
                  }
                >
                  <UserRoundMinus />
                </Action>
              )}
            </div>
          )
        })
      )}
    </section>
  )
}
export function Preferences({ p }: { p?: Project }) {
  const { w, me, base } = useSpace()
  const nav = useNavigate(),
    [edit, set] = useState(false),
    [uid, pick] = useState('')
  const item = p || w,
    owner = w.myRole === 'OWNER',
    active = item.status === 'ACTIVE'
  const path = p ? '/projects/' + p.id : '/workspaces/' + w.id
  const transfer = owner && !p && active
  const members = useData<Member[]>('/workspaces/' + w.id + '/members', transfer)
  const others = members.data?.filter((m) => m.userId !== me.id)
  return (
    <>
      <div className="heading">
        <h1>{p ? 'Cài đặt dự án' : 'Cài đặt không gian'}</h1>
        {p && (
          <Link className="soft" to={base + '/p/' + p.id}>
            <ArrowLeft />
            Về bảng
          </Link>
        )}
      </div>
      <section className="glass panel">
        <div className="row wrap">
          <h2 className="grow">{item.name}</h2>
          {writable(w) && active && (
            <button className="soft" onClick={() => set(true)}>
              <Pencil />
              Chỉnh sửa
            </button>
          )}
        </div>
        <p className="prose">{item.description || 'Chưa có mô tả'}</p>
        <small>
          {active ? 'Đang mở' : 'Đã lưu trữ'} · Tạo ngày {date(item.createdAt, true)}
        </small>
      </section>
      {p && <Members p={p} />}
      {transfer && (
        <section className="glass panel">
          <h2>
            <Crown />
            Chuyển quyền sở hữu
          </h2>
          <p>Sau khi chuyển, bạn sẽ giữ vai trò quản trị viên.</p>
          {members.error ? (
            <Problem error={members.error} retry={members.refetch} />
          ) : !members.data ? (
            <Loading />
          ) : others?.length ? (
            <div className="inline">
              <select
                aria-label="Chủ sở hữu mới"
                value={uid}
                onChange={(e) => pick(e.target.value)}
              >
                <option value="">Chọn thành viên</option>
                {others.map((m) => (
                  <option value={m.userId} key={m.userId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
              <Action
                disabled={!uid}
                path={path + '/transfer-ownership'}
                body={{ userId: Number(uid) }}
                confirm={
                  'Chuyển quyền sở hữu cho ' +
                  others.find((m) => String(m.userId) === uid)?.fullName +
                  '?'
                }
              >
                Chuyển quyền
              </Action>
            </div>
          ) : (
            <Link className="link" to={base + '/people'}>
              Mời thêm thành viên
            </Link>
          )}
        </section>
      )}
      {(p ? writable(w) : owner) && (
        <section className="glass panel">
          <h2>
            {active ? 'Lưu trữ' : 'Khôi phục'} {p ? 'dự án' : 'không gian'}
          </h2>
          <p>
            {active
              ? 'Dữ liệu sẽ chuyển sang chế độ chỉ xem. Bạn có thể khôi phục sau.'
              : 'Khôi phục để tiếp tục làm việc với nhóm.'}
          </p>
          <Action
            path={path + (active ? '/archive' : '/restore')}
            confirm={(active ? 'Lưu trữ ' : 'Khôi phục ') + item.name + '?'}
          >
            {active ? (
              <>
                <Archive />
                Lưu trữ
              </>
            ) : (
              <>
                <ArchiveRestore />
                Khôi phục
              </>
            )}
          </Action>
        </section>
      )}
      {!p && !owner && active && (
        <section className="glass panel">
          <h2>Rời không gian</h2>
          <p>Bạn sẽ mất quyền truy cập các dự án trong không gian này.</p>
          <Action
            className="dangerButton"
            after={() => nav('/inbox')}
            path={path + '/leave'}
            confirm={'Bạn muốn rời ' + w.name + '?'}
          >
            <LogOut />
            Rời không gian
          </Action>
        </section>
      )}
      {edit && <EntityForm space={p ? w : undefined} entity={item} close={() => set(false)} />}
    </>
  )
}
export function ProjectSettings({ project }: { project: Project }) {
  return <Preferences p={project} />
}
