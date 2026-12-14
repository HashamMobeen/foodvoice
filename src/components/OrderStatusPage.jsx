// Simulated order tracking. Stages advance on an accelerated demo timeline.
import { useEffect, useRef, useState } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'

const STAGES = [
  ['Order received', 0],
  ['Preparing', 20],
  ['On the way', 60],
  ['Delivered', 120],
]
const CANCEL_WINDOW_S = 60

export default function OrderStatusPage() {
  const fv = useFV()
  const order = fv.orders.find((o) => o.id === fv.route.id)
  const [now, setNow] = useState(() => Date.now())
  const h = useRef(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  if (!order) {
    return (
      <section>
        <h1 tabIndex={-1} ref={h}>Order not found</h1>
        <p><a href="#/">Home</a></p>
      </section>
    )
  }
  const elapsed = (now - new Date(order.placedAt).getTime()) / 1000
  const cancelled = order.status === 'cancelled'
  const stage = STAGES.filter(([, s]) => elapsed >= s).length - 1

  return (
    <section className="status" aria-labelledby="st-h">
      <h1 id="st-h" tabIndex={-1} ref={h}>{cancelled ? 'Order cancelled' : 'Order placed'}</h1>
      <p>
        {order.restaurantName} · PKR {order.total} · {order.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
      </p>
      {!cancelled && (
        <ol className="stages" aria-label="Order progress">
          {STAGES.map(([label], i) => (
            <li key={label} className={i < stage ? 'done' : i === stage ? 'current' : ''} aria-current={i === stage ? 'step' : undefined}>
              {label}
            </li>
          ))}
        </ol>
      )}
      {!cancelled && <p>You can cancel within 1 minute of placing the order.</p>}
      <p className="simulated-note" role="note">Simulated tracking for the study (sped up). No real delivery.</p>
      {!cancelled && elapsed < CANCEL_WINDOW_S && (
        <button type="button" onClick={() => fv.cancelOrder(order.id)}>
          Cancel order ({Math.ceil(CANCEL_WINDOW_S - elapsed)} s left)
        </button>
      )}
      <p><a href="#/">Back to home</a></p>
    </section>
  )
}
