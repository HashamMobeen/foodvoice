// Checkout = explicit CONFIRMATION step. Nothing is ordered until the user presses
// "Place order" (or says "yes" to the spoken summary).
import { useEffect, useRef } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import { describeLine } from '../logic/cart.js'

export default function CheckoutPage() {
  const fv = useFV()
  const h = useRef(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  const { cart, totals, setPending } = fv
  const hasItems = cart.lines.length > 0
  // On this screen a spoken "yes" means "place it" (the summary is visible); leaving cancels that.
  useEffect(() => {
    if (hasItems) setPending({ kind: 'placeOrder' })
    return () => setPending(null)
  }, [hasItems, setPending])

  if (!cart.lines.length) {
    return (
      <section>
        <h1 tabIndex={-1} ref={h}>Nothing to check out</h1>
        <p>
          Your cart is empty. <a href="#/">Find something to eat</a>.
        </p>
      </section>
    )
  }
  return (
    <section className="checkout" aria-labelledby="co-h">
      <h1 id="co-h" tabIndex={-1} ref={h}>Confirm your order</h1>
      <p>Please check everything before placing the order.</p>
      <div className="summary">
        <h2>{cart.restaurantName}</h2>
        <ul>
          {cart.lines.map((l) => (
            <li key={`${l.item.id}-${l.modifiers.join()}`}>
              {describeLine(l)} <span>PKR {l.item.price * l.qty}</span>
            </li>
          ))}
        </ul>
        <dl className="totals">
          <dt>Subtotal</dt>
          <dd>PKR {totals.subtotal}</dd>
          {totals.discount > 0 && (
            <>
              <dt>Deal: {totals.applied.label}</dt>
              <dd>− PKR {totals.discount}</dd>
            </>
          )}
          <dt className="total">Total (pay on delivery)</dt>
          <dd className="total">PKR {totals.total}</dd>
        </dl>
        <p>
          Deliver to: <strong>{fv.settings.location?.label || 'NUST campus (H-12)'}</strong> <a href="#/settings">change</a>
        </p>
      </div>
      <p className="simulated-note" role="note">This is a study prototype. No real order is sent and no payment is taken.</p>
      <div className="confirm-actions">
        <button type="button" className="primary big" onClick={() => fv.placeOrder('touch')}>
          Place order · PKR {totals.total}
        </button>
        <a className="button" href="#/cart" onClick={() => fv.setPending(null)}>
          Go back and edit
        </a>
      </div>
      {fv.settings.mode === 'voice' && <p className="hint">Or say “yes” to place it, or “no” to keep editing.</p>}
    </section>
  )
}
