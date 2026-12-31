import { useRef } from 'react'

type LampProps = { lit: boolean; onToggle: () => void }

/** A real pointer/touch pull, with native button activation for keyboard users. */
export function AuthAmbient({ lit, onToggle }: LampProps) {
  const start = useRef<number | null>(null)
  const button = useRef<HTMLButtonElement>(null)

  function release() {
    start.current = null
    button.current?.style.setProperty('--pull', '0px')
    button.current?.style.setProperty('--pull-scale', '1')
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
          ref={button}
          onPointerDown={e => {
            if (e.button !== 0) return
            start.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={e => {
            if (start.current !== null) {
              const pull = Math.max(0, Math.min(36, e.clientY - start.current))
              e.currentTarget.style.setProperty('--pull', `${pull}px`)
              e.currentTarget.style.setProperty('--pull-scale', String(1 + pull / 101))
            }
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
