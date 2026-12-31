import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, LockKeyhole, MailCheck } from 'lucide-react'
import { session, ApiError } from './api'
import { Secret, Submit, form, useAction } from './ui'
import { OtpInput, emptyOtp } from './otp-input'

type Props = {
  initialEmail: string
  available?: boolean
  onBack: (email: string, changed: boolean) => void
}

export function PasswordRecovery({ initialEmail, available, onBack }: Props) {
  const [email, setEmail] = useState(initialEmail)
  const [step, setStep] = useState<'email' | 'otp' | 'reset' | 'done'>('email')
  const [resetToken, setResetToken] = useState('')
  const [digits, setDigits] = useState(emptyOtp)
  const [resetKey, setResetKey] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const deadline = useRef(0)
  const a = useAction()
  const screen = useRef<HTMLElement>(null)
  const previousStep = useRef(step)
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step
      if (step !== 'otp') screen.current?.querySelector<HTMLElement>('h1')?.focus()
    }
  }, [step])
  const complete = digits.every(d => /^[0-9]$/.test(d))
  function clearCode() { setDigits(emptyOtp()); setResetKey(n => n + 1) }
  function cooldown() { deadline.current = Date.now() + 60_000; setSeconds(60) }
  useEffect(() => {
    if (step !== 'otp') return
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((deadline.current-Date.now())/1000)))
    }, 500)
    return () => window.clearInterval(timer)
  }, [step])

  function sendCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const normalized = email.trim().toLowerCase()
    a.run(async () => {
      await session.passwordResetCode(normalized)
      setEmail(normalized)
      setResetToken(''); clearCode(); cooldown(); setStep('otp')
    })
  }
  function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!complete) return
    a.run(async () => {
      const result = await session.verifyPasswordResetCode(email, digits.join(''))
      if (!/^[A-Za-z0-9_-]{43}$/.test(result.resetToken)) throw Error('Phản hồi xác thực không hợp lệ. Hãy thử lại.')
      setResetToken(result.resetToken)
      clearCode(); setStep('reset')
    })
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    const { password, confirm } = form(e)
    a.run(async () => {
      if (!resetToken) return
      if (password !== confirm) throw Error('Mật khẩu nhập lại chưa khớp.')
      await session.resetPassword(email, resetToken, password)
      setResetToken(''); clearCode(); setStep('done')
    })
  }

  return <section ref={screen} className="passwordRecovery" key={step}>
    {step === 'done' ? <>
      <div className="authStepIcon recoverySuccess"><CheckCircle2/></div>
      <h1 tabIndex={-1}>Đặt lại thành công</h1>
      <p role="status">Mật khẩu của bạn đã được cập nhật. Tất cả phiên đăng nhập trước đó đã hết hiệu lực.</p>
      <button type="button" className="primary recoveryContinue" onClick={() => onBack(email, true)}>
        Về trang đăng nhập <ArrowRight/>
      </button>
    </> : <>
      <div className="recoveryProgress" role="progressbar" aria-label="Khôi phục mật khẩu" aria-valuemin={1} aria-valuemax={3}
        aria-valuenow={step === 'email' ? 1 : step === 'otp' ? 2 : 3}>
        <span className="active"/><span className={step !== 'email' ? 'active' : ''}/>
        <span className={step === 'reset' ? 'active' : ''}/>
      </div>
      {step === 'email' ? <>
        <div className="authStepIcon"><KeyRound/></div>
        <h1 tabIndex={-1}>Quên mật khẩu?</h1>
        <p>Nhập email tài khoản TaskFlow để nhận mã khôi phục và tạo mật khẩu mới.</p>
        <form key="recovery-email" onSubmit={sendCode}>
          <label>Email<span className="authGlassField"><input type="email" name="recoveryEmail" autoComplete="email"
            required maxLength={254} placeholder="ban@example.com" value={email}
            disabled={a.busy} onChange={e=>{setEmail(e.target.value);a.clear()}}/></span></label>
          {available === false && <p className="authWarning">Tính năng khôi phục chưa được cấu hình. Vui lòng liên hệ quản trị viên.</p>}
          {a.problem}
          <Submit busy={a.busy} disabled={available===false}>Gửi mã khôi phục <ArrowRight/></Submit>
        </form>
      </> : step === 'otp' ? <>
        <div className="authStepIcon"><MailCheck/></div>
        <h1 tabIndex={-1}>Xác thực email</h1>
        <p>Nếu tài khoản <strong className="recoveryEmail">{email}</strong> đủ điều kiện, mã 6 số sẽ được gửi đến email. Mã có hiệu lực trong 10 phút.</p>
        <form key="recovery-otp" onSubmit={verify}>
          <OtpInput digits={digits} onChange={d=>{setDigits(d);a.clear()}}
            resetKey={resetKey} disabled={a.busy} invalid={a.error instanceof ApiError && a.error.message.startsWith("Mã đặt lại mật khẩu không đúng")}/>
          {a.problem}
          <Submit busy={a.busy} disabled={!complete}>Xác thực mã <ArrowRight/></Submit>
        </form>
        <div className="loginSwitch">Chưa nhận được mã?{' '}
          <button type="button" className="link" disabled={seconds>0||a.busy} onClick={()=>a.run(async()=>{
            await session.passwordResetCode(email);clearCode();cooldown()
          })}>{seconds>0?'Gửi lại sau '+seconds+'s':'Gửi lại mã'}</button>
          <span className="recoverySpam">Kiểm tra cả hộp thư rác.</span>
        </div>
      </> : <>
        <div className="authStepIcon recoverySuccess"><CheckCircle2/></div>
        <h1 tabIndex={-1}>Tạo mật khẩu mới</h1>
        <div className="recoveryVerified"><CheckCircle2 size={16}/><span>Email đã được xác thực</span></div>
        <p>Tạo mật khẩu mới cho <strong className="recoveryEmail">{email}</strong>. Phiên khôi phục có hiệu lực 10 phút.</p>
        <form key="recovery-reset" onSubmit={submit}>
          <Secret label="Mật khẩu mới"/>
          <Secret name="confirm" label="Nhập lại mật khẩu mới"/>
          <div className="recoveryHint"><LockKeyhole size={15}/><span>Dùng 12–64 ký tự, khác mật khẩu ở các tài khoản khác.</span></div>
          {a.problem}
          <Submit busy={a.busy} disabled={!resetToken}>Đặt lại mật khẩu <ArrowRight/></Submit>
        </form>
      </>}
      <div className="recoveryNavigation">
        <button type="button" className="link authBack" disabled={a.busy} onClick={()=>onBack(email,false)}>
          <ArrowLeft size={15}/> Quay về đăng nhập
        </button>
        {step!=='email' && <button type="button" className="link authBack" disabled={a.busy}
          onClick={()=>{setResetToken('');clearCode();a.clear();setStep('email')}}>{step==='otp'?'Đổi email':'Yêu cầu mã mới'}</button>}
      </div>
    </>}
  </section>
}
