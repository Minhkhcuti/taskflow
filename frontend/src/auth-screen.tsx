import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, MailCheck, ShieldCheck } from 'lucide-react'
import { session, ApiError } from './api'
import { Brand, Secret, Submit, form, useAction } from './ui'
import { AuthAmbient } from './auth-ambient'
import { AuthGlassFilters } from './auth-glass'
import type { Me } from './model'
import { OtpInput, emptyOtp } from './otp-input'
import { PasswordRecovery } from './password-recovery'
import './auth-screen.css'

type GoogleApi = {
  initialize: (config: {client_id: string; nonce: string; callback: (value: {credential: string}) => void; auto_select: boolean; button_auto_select: boolean}) => void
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
    let resize: ResizeObserver | undefined
    let themeObserver: MutationObserver | undefined
    setReady(false); setError('')
    const element=target.current
    if(element) element.replaceChildren()
    Promise.all([loadGoogle(),session.googleChallenge()]).then(([,challenge]) => {
      if(!active || !element) return
      if(!window.google) throw Error("Không tải được Google Sign-In.")
      window.google.accounts.id.initialize({client_id:clientId,nonce:challenge.nonce,
        callback:r=> { if(active) callback.current(r.credential) },auto_select:false,button_auto_select:false})
      let renderedWidth = 0
      let renderedTheme = ''
      const render = () => {
        if (!active || !window.google) return
        const width = Math.min(400, Math.floor(element.clientWidth))
        const theme = document.documentElement.dataset.theme === 'dark' ? 'outline' : 'filled_black'
        if (width < 150 || (renderedWidth === width && renderedTheme === theme)) return
        renderedWidth = width
        renderedTheme = theme
        element.replaceChildren()
        // Google does not personalize its medium or small buttons. Keep the official
        // button and chooser, rather than masking the Google iframe or forcing an account.
        window.google.accounts.id.renderButton(element,{theme,size:'medium',shape:'pill',
          text:'signin_with',locale:'vi',width})
        setReady(true)
      }
      render()
      resize = new ResizeObserver(render)
      resize.observe(element)
      themeObserver = new MutationObserver(render)
      themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    }).catch(e=>{if(active) setError(e instanceof Error?e.message:'Không tải được Google.')})
    const expiry=setTimeout(()=>{if(active) setRetry(x=>x+1)},270_000)
    return ()=>{active=false;clearTimeout(expiry);resize?.disconnect();themeObserver?.disconnect();element?.replaceChildren()}
  },[clientId,retry])
  return <div className="googleArea">
    {!ready && !error && <small>Đang tải Google…</small>}
    <div className={disabled?'googleHost disabled':'googleHost'}><div className="googleRender" ref={target}/></div>
    {error && <><small role="alert">{error}</small><button type="button" className="link" onClick={()=>setRetry(x=>x+1)}>Thử lại</button></>}
  </div>
}
type Draft={fullName:string;email:string;password:string}
export function Login({enter}:{enter:(me:Me)=>void}) {
  const [register,setRegister]=useState(false)
  const [lit,setLit]=useState(false)
  const [opened,setOpened]=useState(false)
  function toggleLamp() {
    if (!lit) setOpened(true)
    setLit(value=>!value)
  }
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
  const view = recoverEmail!==undefined ? 'recovery' : linking ? 'link' : draft ? 'otp' : register ? 'register' : 'login'
  const entry = view==='login' || view==='register'
  function switchMode() {a.clear();setRecovered(false);setRegister(value=>!value)}
  const panel = useRef<HTMLDivElement>(null)
  const glassSurface = useRef<HTMLDivElement>(null)
  const previousView = useRef(view)
  useEffect(() => {
    if (previousView.current !== view) {
      previousView.current = view
      // OTP inputs own their focus. On other transitions announce the new heading.
      if (view !== 'otp') panel.current?.querySelector<HTMLElement>('h1')?.focus()
    }
  },[view])
  useEffect(()=>{
    if (lit) panel.current?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})
  },[lit])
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
  return <main className="login authExperience" data-lit={lit}>
    <AuthGlassFilters panel={glassSurface} active={lit}/>
    <div className="authStageBrand"><Brand/></div>
    <div className="authShell" data-view={view}>
      <AuthAmbient lit={lit} onToggle={toggleLamp}/>
      <div className="auth authPanel" id="taskflow-auth-panel" data-entry={entry} data-mode={register?'register':'login'} ref={glassSurface} inert={!lit} aria-hidden={!lit}
        onPointerMove={e=>{
          if (e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
          const rect=e.currentTarget.getBoundingClientRect()
          e.currentTarget.style.setProperty('--glass-x',`${e.clientX-rect.left}px`)
          e.currentTarget.style.setProperty('--glass-y',`${e.clientY-rect.top}px`)
        }}
        onPointerLeave={e=>{
          e.currentTarget.style.removeProperty('--glass-x')
          e.currentTarget.style.removeProperty('--glass-y')
        }}>
        <div className="authGlassEdge" aria-hidden="true"/>
        {opened && entry && <aside className="authModeSwitch" aria-label="Chuyển chế độ xác thực">
          <div className="authModeCopy" key={register?'register':'login'}>
            <h2>{register?'Đã có tài khoản?':'Mới dùng TaskFlow?'}</h2>
            <p>{register?'Quay lại không gian làm việc của bạn.':'Tạo tài khoản để bắt đầu quản lý công việc.'}</p>
            <button type="button" className="authModeButton" disabled={a.busy} onClick={switchMode}>
              {register?'Đăng nhập':'Đăng ký'} <ArrowRight size={16}/>
            </button>
          </div>
        </aside>}
        {opened && <div className="authContent" key={view} ref={panel}>
    {recoverEmail!==undefined ? <PasswordRecovery initialEmail={recoverEmail}
      available={options?.passwordResetEnabled}
      onBack={(email,changed)=>{setRecoverEmail(undefined);setLoginEmail(email);setRecovered(changed);
        setLinking(false);setCredential('');setRegister(false);setGoogleKey(k=>k+1);a.clear()}}/>
    :linking ? <>
      <div className="authStepIcon"><ShieldCheck/></div>
      <h1 tabIndex={-1}>Liên kết Google</h1><p>Email này đã có tài khoản TaskFlow. Nhập mật khẩu hiện tại để xác nhận quyền sở hữu.</p>
      <form key="google-link" onSubmit={e=>{const {password}=form(e);googleLogin(credential,password)}}>
        <Secret current/>
        <button type="button" className="link authForgot" disabled={a.busy} onClick={()=>{a.clear();setRecoverEmail('')}}>Quên mật khẩu?</button>
        {a.problem}
        <Submit busy={a.busy}>Xác nhận liên kết <ArrowRight/></Submit>
      </form>
      <button className="link authBack" disabled={a.busy} onClick={()=>{setCredential('');setLinking(false);a.clear();setGoogleKey(k=>k+1)}}><ArrowLeft size={15}/> Quay lại</button>
    </>:draft ? <>
      <div className="authStepIcon"><MailCheck/></div>
      <h1 tabIndex={-1}>Kiểm tra email</h1>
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
      <h1 tabIndex={-1}>{register?'Tạo tài khoản':'Đăng nhập TaskFlow'}</h1>
      <p>{register?'Tạo tài khoản để tham gia không gian làm việc.':'Tiếp tục đến không gian làm việc của bạn.'}</p>
      {!register&&recovered&&<div className="authRecoveryNotice" role="status"><ShieldCheck size={18}/> Mật khẩu đã được cập nhật. Đăng nhập bằng mật khẩu mới.</div>}
      <form key={register ? "register" : "login"} onSubmit={submit}>
        {register&&<label>Họ và tên<span className="authGlassField"><input name="fullName" autoComplete="name" placeholder="Nguyễn Minh An" required minLength={2} maxLength={100}/></span></label>}
        <label>Email<span className="authGlassField"><input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="ban@example.com" defaultValue={register?undefined:loginEmail} /></span></label>
        <Secret current={!register}/>
        {!register&&<button type="button" className="link authForgot" disabled={a.busy}
          onClick={e=>{const email=new FormData(e.currentTarget.form!).get('email');a.clear();setRecovered(false);setRecoverEmail(String(email??''))}}>Quên mật khẩu?</button>}
        {register&&<Secret name="confirm" label="Nhập lại mật khẩu"/>}
        {register&&options&&!options.emailRegistrationEnabled&&<p className="authWarning">Máy chủ chưa cấu hình gửi email. Đăng ký email tạm thời chưa khả dụng.</p>}
        {a.problem}
        <Submit busy={a.busy} disabled={register && options?.emailRegistrationEnabled===false}>{register?'Gửi mã xác thực':'Đăng nhập'} <ArrowRight/></Submit>
      </form>
      {options?.googleClientId && <>
        <div className="authDivider"><span/>hoặc<span/></div>
        <GoogleButton key={googleKey} clientId={options.googleClientId} onCredential={value=>googleLogin(value)} disabled={a.busy}/>
      </>}
      <div className="loginSwitch authMobileSwitch">{register?'Đã có tài khoản?':'Chưa có tài khoản?'}{' '}
        <button className="link" disabled={a.busy} onClick={switchMode}>{register?'Đăng nhập':'Đăng ký'}</button>
      </div>
    </>}
        </div>}
      </div>
    </div>
  </main>
}
