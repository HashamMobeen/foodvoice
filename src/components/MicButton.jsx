// One mic button used everywhere (heuristic evaluation #4): hold to talk, or tap once and it
// stops by itself after a short silence. Before, home said "Hold to talk" and other pages
// "Tap to talk" with different behaviour.
import { useRef } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'

const HOLD_MS = 350

export default function MicButton({ compact = false, describedBy }) {
  const fv = useFV()
  const pressStart = useRef(0)
  const listening = fv.status === 'listening'

  const down = (e) => {
    e.preventDefault()
    if (listening) return fv.stopListening() // second tap ends tap-to-talk
    pressStart.current = Date.now()
    fv.startListening()
  }
  const up = () => {
    if (!pressStart.current) return
    if (Date.now() - pressStart.current >= HOLD_MS) fv.stopListening() // hold released: finish now
    else fv.armAutoStop() // quick tap: keep listening, stop after a short silence (or tap again)
    pressStart.current = 0
  }

  return (
    <button
      type="button"
      className={`mic ${compact ? 'small' : ''} ${listening ? 'live' : ''}`}
      aria-pressed={listening}
      aria-describedby={describedBy}
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={() => listening && pressStart.current && up()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          down(e)
        }
      }}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && up()}
    >
      <svg viewBox="0 0 24 24" width={compact ? 20 : 26} height={compact ? 20 : 26} aria-hidden="true">
        <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-2.1A7 7 0 0 0 19 12z" fill="currentColor" />
      </svg>
      <span>{listening ? 'Listening' : 'Hold to talk'}</span>
    </button>
  )
}
