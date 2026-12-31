import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react'

export const emptyOtp = () => Array<string>(6).fill('')

type Props = {
  digits: string[]
  onChange: (digits: string[]) => void
  disabled?: boolean
  invalid?: boolean
  resetKey: number
}

/** Controlled six-digit field: never reuses a previous registration input's DOM value. */
export function OtpInput({ digits, onChange, disabled, invalid, resetKey }: Props) {
  const fields = useRef<(HTMLInputElement | null)[]>([])

  function focus(index: number) {
    const field = fields.current[index]
    field?.focus()
    field?.select()
  }

  useEffect(() => {
    const field = fields.current[0]
    field?.focus()
    field?.select()
  }, [resetKey])

  function insert(index: number, raw: string) {
    const numeric = raw.replace(/[^0-9]/g, '').slice(0, 6)
    if (!numeric) {
      if (raw === '') {
        const next = [...digits]
        next[index] = ''
        onChange(next)
      }
      return
    }
    // A complete code pasted/autofilled into any cell replaces the entire code.
    const start = numeric.length === 6 ? 0 : index
    const next = numeric.length === 6 ? emptyOtp() : [...digits]
    const available = numeric.slice(0, 6 - start)
    for (let i = 0; i < available.length; i++) next[start + i] = available[i]
    onChange(next)
    focus(Math.min(start + available.length, 5))
  }

  function paste(e: ClipboardEvent<HTMLInputElement>, index: number) {
    e.preventDefault()
    insert(index, e.clipboardData.getData('text'))
  }

  function key(e: KeyboardEvent<HTMLInputElement>, index: number) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault()
      const next = [...digits]
      next[index - 1] = ''
      onChange(next)
      focus(index - 1)
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      focus(index - 1)
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault()
      focus(index + 1)
    }
  }

  return (
    <fieldset className="otpGroup" disabled={disabled} aria-describedby="otp-help">
      <legend>Mã xác thực</legend>
      <div className="otpCells" data-testid="otp-cells">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={el => { fields.current[index] = el }}
            type="text"
            name={'otp-digit-' + (index + 1)}
            aria-label={`Chữ số ${index + 1} trên 6`}
            aria-invalid={invalid || undefined}
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            inputMode="numeric"
            maxLength={6}
            value={digit}
            spellCheck={false}
            className={'otpCell' + (digit ? ' filled' : '')}
            onFocus={e => e.currentTarget.select()}
            onClick={e => e.currentTarget.select()}
            onChange={e => insert(index, e.target.value)}
            onPaste={e => paste(e, index)}
            onKeyDown={e => key(e, index)}
          />
        ))}
      </div>
      <span className="otpHelp" id="otp-help">Nhập 6 chữ số hoặc dán toàn bộ mã từ email.</span>
    </fieldset>
  )
}
