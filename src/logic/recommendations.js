// Feature 4: recommendations from order history (+ distance + rating via the ranker).
// All order history is SIMULATED (plus any orders placed in the app).

/** Weights for the home screen before the user asks for anything: "recommended for you". */
export const RECOMMEND_WEIGHTS = { distance: 0.35, rating: 0.15, price: 0.1, cuisine: 0, openNow: 0.1, history: 0.3 }

const delivered = (orders) => orders.filter((o) => o.status !== 'cancelled' && o.items?.length)
const signature = (o) => `${o.restaurantId}|${o.items.map((i) => i.name).sort().join('+')}`

/** Most recent order. */
export function lastOrder(orders = []) {
  const list = delivered(orders)
  return list.length ? [...list].sort((a, b) => b.placedAt.localeCompare(a.placedAt))[0] : null
}

/**
 * "Your usual": the restaurant you order from most, and the items you most often get there.
 * Returns { restaurantId, restaurantName, items: [{name, qty}], timesOrdered, basedOn } or null.
 */
export function usualOrder(orders = []) {
  const list = delivered(orders)
  if (!list.length) return null
  const byPlace = new Map()
  for (const o of list) byPlace.set(o.restaurantId, [...(byPlace.get(o.restaurantId) || []), o])
  const [restaurantId, placeOrders] = [...byPlace.entries()].sort((a, b) => b[1].length - a[1].length || lastTime(b[1]).localeCompare(lastTime(a[1])))[0]
  if (placeOrders.length < 2) return null // one order isn't a habit: be honest, don't call it "usual"
  // most common exact combination; if all differ, the items that appear in at least half
  const combos = new Map()
  for (const o of placeOrders) combos.set(signature(o), [...(combos.get(signature(o)) || []), o])
  const [, comboOrders] = [...combos.entries()].sort((a, b) => b[1].length - a[1].length)[0]
  let items
  if (comboOrders.length >= 2) items = comboOrders[comboOrders.length - 1].items.map((i) => ({ name: i.name, qty: i.qty }))
  else {
    const count = new Map()
    for (const o of placeOrders) for (const i of o.items) count.set(i.name, (count.get(i.name) || 0) + 1)
    items = [...count.entries()].filter(([, n]) => n >= placeOrders.length / 2).map(([name]) => ({ name, qty: 1 }))
    if (!items.length) items = placeOrders[placeOrders.length - 1].items.map((i) => ({ name: i.name, qty: i.qty }))
  }
  return { restaurantId, restaurantName: placeOrders[0].restaurantName, items, timesOrdered: placeOrders.length, basedOn: list.length }
}

const lastTime = (orders) => orders.map((o) => o.placedAt).sort().at(-1) || ''

/**
 * Feature 6: what you usually add with an item, learned from history.
 * Returns [{ name, timesWith, timesItem }] for companions seen in at least half of the
 * orders that contained a similar item (and at least twice).
 */
export function usualCompanions(itemName, orders = [], sameName = (a, b) => a === b) {
  const withItem = delivered(orders).filter((o) => o.items.some((i) => sameName(i.name, itemName)))
  if (withItem.length < 2) return []
  const count = new Map()
  for (const o of withItem) {
    for (const name of new Set(o.items.filter((i) => !sameName(i.name, itemName)).map((i) => i.name))) count.set(name, (count.get(name) || 0) + 1)
  }
  return [...count.entries()]
    .filter(([, n]) => n >= 2 && n / withItem.length >= 0.5)
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => ({ name, timesWith: n, timesItem: withItem.length }))
}
