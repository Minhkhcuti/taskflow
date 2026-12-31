import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, MailCheck, ShieldCheck } from 'lucide-react'
import { session, ApiError } from './api'
import { Brand, Secret, Submit, form, useAction } from './ui'
import type { Me } from './model'
import { OtpInput, emptyOtp } from './otp-input'
import { PasswordRecovery } from './password-recovery'
import './auth-screen.css'

type GoogleApi = {
  initialize: (config: {client_id: string; nonce: string; callback: (value: {credential: string}) => void; auto_select: boolean}) => void
  renderButton: (element: HTMLElement, options: Record<string, unknown>) => void
}
declare global { interface Window { google?: {accounts: {id: GoogleApi}} } }
let googleScript: Promise<void> | undefined
function loadGoogle() {
  if (window.google?.accounts.id) return Promise.resolve()
  if (!googleScript) googleScript = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => { script.remove(); googleScript = undefined; reject(Error('Không tải được Google Sign-In.')) }
    document.head.append(script)
  })
  return googleScript
}
function GoogleButton({clientId, onCredential, disabled}: {
  clientId: string; onCredential: (credential: string) => void; disabled: boolean
}) {
  const target = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  callback.current = onCredential
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  const [ready,setReady] = useState(false)
  useEffect(() => {
    let active = true
    setReady(false); setError('')
    const element=target.current
    if(element) element.replaceChildren()
    Promise.all([loadGoogle(),session.googleChallenge()]).then(([,challenge]) => {
      if(!active || !element) return
      if(!window.google) throw Error("Không tải được Google Sign-In.")
      window.google.accounts.id.initialize({client_id:clientId,nonce:challenge.nonce,
        callback:r=> { if(active) callback.current(r.credential) },auto_select:false})
      window.google.accounts.id.renderButton(element,{theme:'outline',size:'large',shape:'rectangular',
        text:'continue_with',locale:'vi',width:Math.min(360,Math.floor(element.clientWidth))})
      setReady(true)
    }).catch(e=>{if(active) setError(e instanceof Error?e.message:'Không tải được Google.')})
    const expiry=setTimeout(()=>{if(active) setRetry(x=>x+1)},270_000)
    return ()=>{active=false;clearTimeout(expiry);element?.replaceChildren()}
  },[clientId,retry])
  return <div className="googleArea">
    {!ready && !error && <small>Đang tải Google…</small>}
    <div ref={target} className={disabled?'googleHost disabled':'googleHost'} />
    {error && <><small role="alert">{error}</small><button type="button" className="link" onClick={()=>setRetry(x=>x+1)}>Thử lại</button></>}
  </div>
}
type Draft={fullName:string;email:string;password:string}
export function Login({enter}:{enter:(me:Me)=>void}) {
  const [register,setRegister]=useState(false)
  const [recoverEmail,setRecoverEmail]=useState<string>()
  const [loginEmail,setLoginEmail]=useState('')
  const [recovered,setRecovered]=useState(false)
  const [draft,setDraft]=useState<Draft>()
  const [seconds,setSeconds]=useState(0)
  const resendDeadline=useRef(0)
  function startCooldown() { resendDeadline.current=Date.now()+60_000;setSeconds(60) }
  const [otp,setOtp]=useState(emptyOtp)
  const [otpReset,setOtpReset]=useState(0)
  const otpComplete=otp.every(d=>/^[0-9]$/.test(d))
  function resetOtp() { setOtp(emptyOtp());setOtpReset(k=>k+1) }
  const [options,setOptions]=useState<{emailRegistrationEnabled:boolean;googleClientId:string;passwordResetEnabled:boolean}>()
  const [credential,setCredential]=useState('')
  const [linking,setLinking]=useState(false)
  const [googleKey,setGoogleKey]=useState(0)
  const a=useAction()
  useEffect(()=>{session.options().then(setOptions).catch(()=>{})},[])
  useEffect(()=>{
    if(!draft)return
    const t=setInterval(()=>setSeconds(Math.max(0,Math.ceil((resendDeadline.current-Date.now())/1000))),500)
    return ()=>clearInterval(t)
  },[draft])
  function googleLogin(value:string,password?:string) {
    a.run(async()=>{
      try { enter(await session.signInGoogle(value,password)) }
      catch(e) {
        if(e instanceof ApiError && e.status===409 && !password) {
          setCredential(value);setLinking(true);return
        }
        if(!password) setGoogleKey(k=>k+1)
        throw e
      }
    })
  }
  function submit(e:FormEvent<HTMLFormElement>) {
    const {fullName,email,password,confirm}=form(e)
    a.run(async()=>{
      if(draft) {
        if(!otpComplete) return
        await session.register(draft.fullName,draft.email,draft.password,otp.join(''))
        resetOtp()
        setDraft(undefined);setRegister(false)
        enter(await session.signIn(draft.email,draft.password))
      } else if(register) {
        if(password!==confirm) throw Error('Mật khẩu nhập lại chưa khớp.')
        if(fullName.trim().length<2) throw Error('Họ tên cần ít nhất hai ký tự.')
        await session.registrationCode(email.trim())
        resetOtp()
        setDraft({fullName:fullName.trim(),email:email.trim(),password})
        startCooldown()
      } else {
        try { enter(await session.signIn(email.trim(),password)) }
        catch(e) {if(e instanceof ApiError && e.status===401) throw Error('Email hoặc mật khẩu chưa đúng.');throw e}
      }
    })
  }
  return <main className="login"><div className="auth glass">
    <Brand/>
    {recoverEmail!==undefined ? <PasswordRecovery initialEmail={recoverEmail}
      available={options?.passwordResetEnabled}
      onBack={(email,changed)=>{setRecoverEmail(undefined);setLoginEmail(email);setRecovered(changed);
        setLinking(false);setCredential('');setRegister(false);setGoogleKey(k=>k+1);a.clear()}}/>
    :linking ? <>
      <div className="authStepIcon"><ShieldCheck/></div>
      <h1>Liên kết Google</h1><p>Email này đã có tài khoản TaskFlow. Nhập mật khẩu hiện tại để xác nhận quyền sở hữu.</p>
      <form key="google-link" onSubmit={e=>{const {password}=form(e);googleLogin(credential,password)}}>
        <Secret current/>
        <button type="button" className="link authForgot" disabled={a.busy} onClick={()=>{a.clear();setRecoverEmail('')}}>Quên mật khẩu?</button>
        {a.problem}
        <Submit busy={a.busy}>Xác nhận liên kết <ArrowRight/></Submit>
      </form>
      <button className="link authBack" disabled={a.busy} onClick={()=>{setCredential('');setLinking(false);a.clear();setGoogleKey(k=>k+1)}}><ArrowLeft size={15}/> Quay lại</button>
    </>:draft ? <>
      <div className="authStepIcon"><MailCheck/></div>
      <h1>Kiểm tra email</h1>
      <p>Mã xác thực 6 số đã được yêu cầu cho <strong>{draft.email}</strong>. Mã có hiệu lực trong 10 phút.</p>
      <form key="verify-otp" onSubmit={submit}>
        <OtpInput digits={otp} onChange={digits=>{setOtp(digits);a.clear()}}
          resetKey={otpReset} disabled={a.busy} invalid={!!a.error}/>
        {a.problem}
        <Submit busy={a.busy} disabled={!otpComplete}>Xác thực và tạo tài khoản <ArrowRight/></Submit>
      </form>
      <div className="loginSwitch">Chưa nhận được mã?{' '}
        <button className="link" disabled={seconds>0||a.busy} onClick={()=>a.run(async()=>{await session.registrationCode(draft.email);resetOtp();startCooldown()})}>{seconds>0?'Gửi lại sau '+seconds+'s':'Gửi lại mã'}</button>
      </div>
      <button className="link authBack" disabled={a.busy} onClick={()=>{setDraft(undefined);resetOtp();a.clear()}}><ArrowLeft size={15}/> Đổi email</button>
    </>:<>
      <h1>{register?'Tạo tài khoản':'Chào bạn trở lại'}</h1>
      <p>{register?'Bắt đầu làm việc cùng đội của bạn.':'Đăng nhập để mở không gian làm việc.'}</p>
      {options?.googleClientId && <>
        <GoogleButton key={googleKey} clientId={options.googleClientId} onCredential={value=>googleLogin(value)} disabled={a.busy}/>
        <div className="authDivider"><span/>hoặc dùng email<span/></div>
      </>}
      {!register&&recovered&&<div className="authRecoveryNotice" role="status"><ShieldCheck size={18}/> Mật khẩu đã được cập nhật. Đăng nhập bằng mật khẩu mới.</div>}
      <form key={register ? "register" : "login"} onSubmit={submit}>
        {register&&<label>Họ và tên<input name="fullName" autoComplete="name" placeholder="Nguyễn Minh An" required minLength={2} maxLength={100}/></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="ban@example.com" defaultValue={register?undefined:loginEmail} /></label>
        <Secret current={!register}/>
        {!register&&<button type="button" className="link authForgot" disabled={a.busy}
          onClick={e=>{const email=new FormData(e.currentTarget.form!).get('email');a.clear();setRecovered(false);setRecoverEmail(String(email??''))}}>Quên mật khẩu?</button>}
        {register&&<Secret name="confirm" label="Nhập lại mật khẩu"/>}
        {register&&options&&!options.emailRegistrationEnabled&&<p className="authWarning">Máy chủ chưa cấu hình gửi email. Đăng ký email tạm thời chưa khả dụng.</p>}
        {a.problem}
        <Submit busy={a.busy} disabled={register && options?.emailRegistrationEnabled===false}>{register?'Gửi mã xác thực':'Đăng nhập'} <ArrowRight/></Submit>
      </form>
      <div className="loginSwitch">{register?'Đã có tài khoản?':'Chưa có tài khoản?'}{' '}
        <button className="link" disabled={a.busy} onClick={()=>{a.clear();setRecovered(false);setRegister(!register)}}>{register?'Đăng nhập':'Đăng ký'}</button>
      </div>
    </>}
  </div></main>
}
