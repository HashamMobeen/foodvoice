import { useFV } from '../hooks/useFoodVoice.js'
import { usualOrder, usualCompanions } from '../logic/recommendations.js'
import { orderStore } from '../logic/orderHistory.js'

const median = (nums) => {
  if (!nums.length) return null
  const s = [...nums].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** Everything FoodVoice has "learned" from order history, shown in plain words, with a way to forget it. */
export default function LearnedPanel() {
  const fv = useFV()
  const orders = (fv.orders || []).filter((o) => o.status !== 'cancelled' && o.items?.length)
  const usual = usualOrder(orders)
  const companions = usual ? usual.items.flatMap((i) => usualCompanions(i.name, orders).map((c) => `${c.name} with ${i.name}`)).slice(0, 2) : []
  const typical = median(orders.map((o) => o.total ?? o.items.reduce((s, i) => s + i.price * i.qty, 0)))
  const simulated = orders.filter((o) => o.simulated).length

  const forget = () =>
    fv.setConfirmRequest({
      message: 'Forget every order FoodVoice has learned from? Your usual order and suggestions will start empty. Study logs are not deleted.',
      confirmLabel: 'Forget my habits',
      onConfirm: () => {
        orderStore.clearAll()
        window.location.reload()
      },
    })

  return (
    <fieldset aria-describedby="learned-note">
      <legend>What FoodVoice has learned</legend>
      {orders.length === 0 ? (
        <p>Nothing yet. Place an order and FoodVoice will start to remember your usual.</p>
      ) : (
        <ul className="learned-list">
          <li>Based on <strong>{orders.length}</strong> past order{orders.length === 1 ? '' : 's'}{simulated ? ` (${simulated} of them are simulated sample orders for this study)` : ''}.</li>
          <li>
            Your usual:{' '}
            {usual ? <strong>{usual.items.map((i) => `${i.qty} × ${i.name}`).join(', ')} from {usual.restaurantName}</strong> : 'not enough repeat orders yet to call anything your usual.'}
          </li>
          {companions.length > 0 && <li>You usually add: <strong>{companions.join('; ')}</strong>.</li>}
          {typical != null && <li>A typical order costs about <strong>PKR {Math.round(typical)}</strong>.</li>}
        </ul>
      )}
      <p id="learned-note" className="note">
        This is used only to suggest your usual order, add-ons and "recommended for you" places. Your order history stays on this device. The AI service only sees the words of your request and what is in your cart.
      </p>
      <button type="button" onClick={forget} disabled={orders.length === 0}>Forget my habits</button>
    </fieldset>
  )
}
