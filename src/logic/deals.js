// SIMULATED deals. Deterministic per restaurant (seeded), 0-2 deals each.
// applyDeals(cartLines, deals) returns the best single discount (deals don't stack),
// so the checkout total is predictable and explainable.

import { seededRandom } from './seededRandom.js'

export function generateDeals(restaurant, items) {
  const rng = seededRandom(`deals:${restaurant.id}`)
  const n = rng.pick([0, 1, 1, 2]) // most places have one deal, some none
  const drink = items.find((i) => i.category === 'drink')
  const side = items.find((i) => i.category === 'side')
  const options = [
    () => {
      const pct = rng.pick([10, 15, 20])
      const min = rng.pick([1000, 1500, 2000])
      return { id: `${restaurant.id}:pct`, type: 'percent', percent: pct, minOrder: min, label: `${pct}% off orders over PKR ${min.toLocaleString()}` }
    },
    () => (drink ? { id: `${restaurant.id}:drink`, type: 'freeItem', itemId: drink.id, minMains: 2, label: `Free ${drink.name} with any 2 mains` } : null),
    () => (side ? { id: `${restaurant.id}:side`, type: 'freeItem', itemId: side.id, minMains: 3, label: `Free ${side.name} with 3 or more mains` } : null),
    () => {
      const off = rng.pick([100, 150, 200])
      const min = rng.pick([800, 1200])
      return { id: `${restaurant.id}:flat`, type: 'flat', amount: off, minOrder: min, label: `PKR ${off} off orders over PKR ${min.toLocaleString()}` }
    },
  ]
  return rng
    .shuffle(options)
    .map((f) => f())
    .filter(Boolean)
    .slice(0, n)
    .map((d) => ({ ...d, simulated: true }))
}

/**
 * @param lines [{ item: {id, price, category}, qty }]
 * @returns { subtotal, discount, total, applied: deal|null }
 */
export function applyDeals(lines, deals = []) {
  const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0)
  const mains = lines.filter((l) => l.item.category === 'main').reduce((s, l) => s + l.qty, 0)
  let best = { discount: 0, applied: null }
  for (const d of deals) {
    let discount = 0
    if (d.type === 'percent' && subtotal >= d.minOrder) discount = Math.round((subtotal * d.percent) / 100)
    if (d.type === 'flat' && subtotal >= d.minOrder) discount = d.amount
    if (d.type === 'freeItem' && mains >= d.minMains) {
      const line = lines.find((l) => l.item.id === d.itemId)
      if (line) discount = line.item.price // one free unit
    }
    if (discount > best.discount) best = { discount, applied: d }
  }
  return { subtotal, discount: best.discount, total: subtotal - best.discount, applied: best.applied }
}
