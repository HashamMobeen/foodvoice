// In-app yes/no dialog (heuristic evaluation #5): replaces the browser's confirm() pop-up so
// confirmations look and behave like the rest of FoodVoice. Esc or "Cancel" closes it.
import { useEffect, useRef } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'

export default function ConfirmDialog() {
  const fv = useFV()
  const req = fv.confirmRequest
  const cancelRef = useRef(null)

  useEffect(() => {
    if (!req) return
    cancelRef.current?.focus() // focus the safe choice first
    const onKey = (e) => e.key === 'Escape' && fv.setConfirmRequest(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [req, fv])

  if (!req) return null
  const close = () => fv.setConfirmRequest(null)
  return (
    <div className="modal-backdrop">
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-h" aria-describedby="confirm-msg">
        <h2 id="confirm-h">Please confirm</h2>
        <p id="confirm-msg">{req.message}</p>
        <div className="confirm-actions">
          <button
            type="button"
            className="primary"
            onClick={() => {
              close()
              req.onConfirm()
            }}
          >
            {req.confirmLabel || 'Yes'}
          </button>
          <button type="button" ref={cancelRef} onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
