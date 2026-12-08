// Feature 4 (touch path): "Your usual" and "Last order" with an Order again button.
// Order history is simulated (plus any orders placed in the app). Never places an order:
// it fills the cart, and checkout still asks for confirmation.
import { useFV } from '../hooks/useFoodVoice.js'
import { usualOrder, lastOrder } from '../logic/recommendations.js'

const list = (items) => items.map((i) => `${i.qty} × ${i.name}`).join(', ')

export default function RecentOrders() {
  const fv = useFV()
  const usual = usualOrder(fv.orders)
  const last = lastOrder(fv.orders)
  if (!last) return null
  const sameAsUsual = usual && usual.restaurantId === last.restaurantId && list(usual.items) === list(last.items)
  return (
    <section className="recent" aria-labelledby="recent-h">
      <h2 id="recent-h">Order again</h2>
      <div className="recent-cards">
        {usual && (
          <div className="recent-card">
            <p>
              <strong>Your usual</strong> · {usual.restaurantName}
              <br />
              {list(usual.items)}
              <br />
              <small>Ordered there {usual.timesOrdered} times</small>
            </p>
            <button type="button" onClick={() => fv.reorderFrom('usual')}>Add your usual to cart</button>
          </div>
        )}
        {!sameAsUsual && (
          <div className="recent-card">
            <p>
              <strong>Last order</strong> · {last.restaurantName}
              <br />
              {list(last.items)}
              <br />
              <small>{new Date(last.placedAt).toLocaleDateString()}</small>
            </p>
            <button type="button" onClick={() => fv.reorderFrom('last')}>Add last order to cart</button>
          </div>
        )}
      </div>
      <p className="note">Order history is simulated for this study.</p>
    </section>
  )
}
