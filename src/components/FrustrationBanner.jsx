// Feature 5: shown when the assistant notices things aren't going well. Offers, never forces.
import { useFV } from '../hooks/useFoodVoice.js'

export default function FrustrationBanner() {
  const fv = useFV()
  if (!fv.frustration || fv.settings.mode !== 'voice') return null
  return (
    <div className="frustration" role="status">
      <p>
        <strong>Having trouble?</strong> It looks like {fv.frustrationReason || 'this is not going smoothly'}. You can switch to touch
        controls; your cart stays the same.
      </p>
      <div className="row">
        <button type="button" className="primary" onClick={fv.acceptTouch}>Switch to touch</button>
        <button type="button" onClick={fv.dismissFrustration}>Keep using voice</button>
      </div>
    </div>
  )
}
