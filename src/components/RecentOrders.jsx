// Feature 4 (touch path): "Your usual" and "Last order" with an add-to-cart button.
// Iteration 1 (heuristic evaluation #2): a slim one-line strip instead of two large cards,
// so the results appear higher on the screen. Order history is simulated.
// Never places an order: it fills the cart, and checkout still asks for confirmation.
import { useFV } from '../hooks/useFoodVoice.js'
import { usualOrder, lastOrder } from '../logic/recommendations.js'

const list = (items) => items.map((i) => `${i.qty} × ${i.name}`).join(', ')
const count = (items) => items.reduce((n, i) => n + i.qty, 0)

export default function RecentOrders() {
  const fv = useFV()
  const usual = usualOrder(fv.orders)
  const last = lastOrder(fv.orders)
  if (!last) return null
  const sameAsUsual = usual && usual.restaurantId === last.restaurantId && list(usual.items) === list(last.items)
  return (
    <section className="recent-strip" aria-label="Order again (simulated order history)">
      <span className="strip-title">Order again</span>
      {usual && (
        <span className="strip-item">
          <span title={list(usual.items)}>
            <strong>Your usual</strong> · {usual.restaurantName} · {count(usual.items)} items
          </span>
          <button type="button" className="small" onClick={() => fv.reorderFrom('usual')} aria-label={`Add your usual to cart: ${list(usual.items)} from ${usual.restaurantName}`}>
            Add to cart
          </button>
        </span>
      )}
      {!sameAsUsual && (
        <span className="strip-item">
          <span title={list(last.items)}>
            <strong>Last order</strong> · {last.restaurantName} · {count(last.items)} items
          </span>
          <button type="button" className="small" onClick={() => fv.reorderFrom('last')} aria-label={`Add last order to cart: ${list(last.items)} from ${last.restaurantName}`}>
            Add to cart
          </button>
        </span>
      )}
    </section>
  )
}
