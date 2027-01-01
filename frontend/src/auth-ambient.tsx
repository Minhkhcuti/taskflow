import { useRef } from 'react'

type LampProps = { lit: boolean; onToggle: () => void }
type Pull = { id:number; x:number; y:number; scale:number; distance:number }
const TRIGGER=44

/** Pull the chain past its switch point, then release. The keyboard remains accessible. */
export function AuthAmbient({ lit, onToggle }: LampProps) {
  const drag=useRef<Pull|null>(null)
  const button=useRef<HTMLButtonElement>(null)
  function move(x:number,y:number){
    const d=drag.current,b=button.current
    if(!d||!b)return
    const dy=Math.max(0,Math.min(88,(y-d.y)/d.scale))
    const dx=Math.max(-24,Math.min(24,(x-d.x)/d.scale*.38))
    d.distance=dy
    const length=Math.hypot(101+dy,dx)
    b.style.setProperty('--pull',dy+'px')
    b.style.setProperty('--pull-x',dx+'px')
    b.style.setProperty('--pull-scale',String(length/101))
    b.style.setProperty('--pull-angle',(-Math.atan2(dx,101+dy)*180/Math.PI)+'deg')
    b.dataset.armed=String(dy>=TRIGGER)
  }
  function release(toggle=false){
    const d=drag.current,b=button.current
    if(!d||!b)return
    const armed=d.distance>=TRIGGER
    drag.current=null
    b.dataset.pulling='false';b.dataset.armed='false'
    b.style.setProperty('--pull','0px');b.style.setProperty('--pull-x','0px')
    b.style.setProperty('--pull-scale','1');b.style.setProperty('--pull-angle','0deg')
    if(toggle&&armed)onToggle()
  }

  return (
    <aside className="authAmbient" aria-label="Đèn mở giao diện xác thực">
      <div className="authLamp">
        <div className="authLampStem" aria-hidden="true"/>
        <div className="authLampShade" aria-hidden="true"><span className="authLampRim"/></div>
        <div className="authLampBulb" aria-hidden="true"/>
        <div className="authLampBeam" aria-hidden="true"/>
        <button type="button" className="authPull" aria-label="Dây kéo đèn" aria-pressed={lit}
          aria-expanded={lit} aria-controls="taskflow-auth-panel" aria-describedby="auth-pull-hint"
          ref={button}
          onPointerDown={e=>{
            if(e.button!==0||drag.current)return
            const scale=e.currentTarget.getBoundingClientRect().width/e.currentTarget.offsetWidth||1
            drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,scale,distance:0}
            e.currentTarget.dataset.pulling='true'
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={e=>{if(drag.current?.id===e.pointerId)move(e.clientX,e.clientY)}}
          onPointerUp={e=>{if(drag.current?.id!==e.pointerId)return;move(e.clientX,e.clientY);release(true)}}
          onPointerCancel={()=>release()}
          onLostPointerCapture={()=>release()}
          onClick={e=>{if(e.detail===0)onToggle()}}
        >
          <span className="authPullCord" aria-hidden="true"/>
          <span className="authPullHandle" aria-hidden="true"/>
        </button>
      </div>
      <p id="auth-pull-hint" className="authPullHint">
        {lit?'Giữ, kéo xuống rồi thả để tắt đèn':'Giữ, kéo xuống rồi thả để bật đèn'}
      </p>
    </aside>
  )
}
