import { useEffect, useRef } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import { describeLine } from '../logic/cart.js'

export default function CartPanel({ compact = false }) {
  const fv = useFV()
  const { cart, totals } = fv
  const h = useRef(null)
  useEffect(() => {
    if (!compact) h.current?.focus({ preventScroll: true })
  }, [compact])
  const Tag = compact ? 'aside' : 'section'
  const HeadingTag = compact ? 'h2' : 'h1'
  return (
    <Tag className={`cart ${compact ? 'compact' : ''}`} aria-labelledby="cart-h">
      <HeadingTag id="cart-h" tabIndex={-1} ref={h}>Your cart</HeadingTag>
      {!cart.lines.length ? (
        <p>Your cart is empty.{fv.settings.mode === 'voice' ? ' Try saying “add two zinger burgers”.' : ''}</p>
      ) : (
        <>
          <p className="from">
            From <a href={`#/r/${cart.restaurantId}`}>{cart.restaurantName}</a>
          </p>
          <ul className="cart-lines">
            {cart.lines.map((l) => (
              <li key={`${l.item.id}-${l.modifiers.join()}`}>
                <span className="line-name">{describeLine(l)}</span>
                <span className="line-price">PKR {l.item.price * l.qty}</span>
                <span className="qty" role="group" aria-label={`Quantity of ${l.item.name}`}>
                  <button type="button" aria-label={`One less ${l.item.name}`} onClick={() => fv.cartAction({ type: 'setQty', itemId: l.item.id, qty: l.qty - 1 })}>
                    −
                  </button>
                  <button type="button" aria-label={`One more ${l.item.name}`} onClick={() => fv.cartAction({ type: 'setQty', itemId: l.item.id, qty: l.qty + 1 })}>
                    +
                  </button>
                  <button type="button" className="link" onClick={() => fv.cartAction({ type: 'remove', itemId: l.item.id })}>
                    Remove
                  </button>
                </span>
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
            <dt className="total">Total</dt>
            <dd className="total">PKR {totals.total}</dd>
          </dl>
        </>
      )}
      <div className="cart-actions">
        <button type="button" onClick={() => fv.cartAction({ type: 'undo' })} disabled={!fv.canUndo}>
          Undo last change
        </button>
        {cart.lines.length > 0 && (
          <a className="button primary" href="#/checkout">
            Go to checkout
          </a>
        )}
      </div>
    </Tag>
  )
}
