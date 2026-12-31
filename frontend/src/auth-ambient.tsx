import { useRef, useState } from 'react'

type LampProps = { lit: boolean; onToggle: () => void }

/** A real pointer/touch pull, with native button activation for keyboard users. */
export function AuthAmbient({ lit, onToggle }: LampProps) {
  const start = useRef<number | null>(null)
  const [pull, setPull] = useState(0)

  function release() {
    start.current = null
    setPull(0)
  }

  return (
    <aside className="authAmbient" aria-label="Đèn mở giao diện xác thực">
      <div className="authLamp">
        <div className="authLampStem" aria-hidden="true"/>
        <div className="authLampShade" aria-hidden="true">
          <span className="authLampRim"/>
        </div>
        <div className="authLampBulb" aria-hidden="true"/>
        <div className="authLampBeam" aria-hidden="true"/>
        <button
          type="button"
          className="authPull"
          aria-label="Dây kéo đèn"
          aria-pressed={lit}
          aria-expanded={lit}
          aria-controls="taskflow-auth-panel"
          aria-describedby="auth-pull-hint"
          style={{ '--pull': `${pull}px` } as React.CSSProperties}
          onPointerDown={e => {
            if (e.button !== 0) return
            start.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={e => {
            if (start.current !== null) setPull(Math.max(0, Math.min(36, e.clientY - start.current)))
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onClick={onToggle}
        >
          <span className="authPullCord" aria-hidden="true"/>
          <span className="authPullHandle" aria-hidden="true"/>
        </button>
      </div>
      <p id="auth-pull-hint" className="authPullHint">
        {lit ? 'Kéo dây để tắt đèn' : 'Kéo dây để bật đèn'}
      </p>
    </aside>
  )
}
