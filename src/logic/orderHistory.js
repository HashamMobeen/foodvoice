// SIMULATED order history (brief: "a fake order history (10+ orders)").
// Built deterministically from REAL restaurants in data/restaurants.json and their
// simulated menus, with a few deliberate habits so recommendations and proactive
// suggestions ("you usually order fries with this") have patterns to find.
// Every order is marked simulated: true. Orders placed in the app are appended.

import { seededRandom } from './seededRandom.js'
import { distanceMeters } from './geo.js'
import { menuStore } from './menuGenerator.js'

export const HISTORY_SEED = 'foodvoice-history-v2'
const STORAGE_KEY = 'fv.orders.v2'
const DAY = 24 * 60 * 60 * 1000

function pickFavourites(restaurants, origin, rng) {
  const near = restaurants
    .map((r) => ({ r, d: distanceMeters(origin, r) }))
    .filter((x) => x.d <= 4000)
    .sort((a, b) => a.d - b.d)
    .map((x) => x.r)
  // Prefer a burger/chicken place, a desi/biryani/bbq place, and a pizza place, so the
  // habits are realistic for a student near NUST. Fall back to any nearby place.
  const want = [
    ['burger', 'chicken', 'fast_food'],
    ['biryani', 'pakistani', 'bbq', 'pulao', 'afghan'],
    ['pizza'],
    ['tea', 'cafe', 'paratha'],
  ]
  const favs = []
  for (const tags of want) {
    const options = near.filter((r) => !favs.includes(r) && (r.cuisine || []).some((c) => tags.includes(c)))
    if (options.length) favs.push(rng.pick(options.slice(0, 8)))
  }
  while (favs.length < 4 && near.length > favs.length) {
    const r = rng.pick(near)
    if (!favs.includes(r)) favs.push(r)
  }
  return favs
}

export function generateOrderHistory(restaurants, { origin, now = new Date(), count = 12, seed = HISTORY_SEED } = {}) {
  if (!restaurants?.length) return []
  const rng = seededRandom(seed)
  const favs = pickFavourites(restaurants, origin, rng)
  if (!favs.length) return []
  // favourite #1 is visited most (habit), others less often
  const weights = [5, 3, 2, 2]
  const bag = favs.flatMap((r, i) => Array(weights[i] || 1).fill(r))

  const orders = []
  for (let i = 0; i < count; i++) {
    const r = rng.pick(bag)
    const menu = menuStore.getMenu(r)
    const mains = menu.items.filter((it) => it.category === 'main')
    const sides = menu.items.filter((it) => it.category === 'side')
    const drinks = menu.items.filter((it) => it.category === 'drink')
    // habit: the usual main at each favourite is the first main, ordered ~70% of the time
    const main = rng.next() < 0.7 ? mains[0] : rng.pick(mains)
    const lines = [{ itemId: main.id, name: main.name, qty: rng.pick([1, 1, 2]), price: main.price }]
    // habit: usually add the first side (e.g. fries / raita) and a drink
    if (sides.length && rng.next() < 0.75) lines.push({ itemId: sides[0].id, name: sides[0].name, qty: 1, price: sides[0].price })
    if (drinks.length && rng.next() < 0.6) lines.push({ itemId: drinks[0].id, name: drinks[0].name, qty: lines[0].qty, price: drinks[0].price })
    const daysAgo = Math.round(((count - i) / count) * 55) + rng.int(0, 3)
    const hour = rng.pick([13, 14, 20, 21, 22, 23, 0])
    const placed = new Date(now.getTime() - daysAgo * DAY)
    placed.setHours(hour, rng.int(0, 59), 0, 0)
    orders.push({
      id: `sim-${i + 1}`,
      restaurantId: r.id,
      restaurantName: r.name,
      cuisine: r.cuisine || [],
      items: lines,
      total: lines.reduce((s, l) => s + l.price * l.qty, 0),
      placedAt: placed.toISOString(),
      status: 'delivered',
      simulated: true,
    })
  }
  return orders.sort((a, b) => a.placedAt.localeCompare(b.placedAt))
}

// ---------------- persistence ----------------
const ls = () => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export const orderStore = {
  load(restaurants, origin) {
    const raw = ls()?.getItem(STORAGE_KEY)
    if (raw) {
      try {
        return JSON.parse(raw)
      } catch {
        /* regenerate */
      }
    }
    const orders = generateOrderHistory(restaurants, { origin })
    ls()?.setItem(STORAGE_KEY, JSON.stringify(orders))
    return orders
  },
  add(order) {
    const orders = JSON.parse(ls()?.getItem(STORAGE_KEY) || '[]')
    orders.push(order)
    ls()?.setItem(STORAGE_KEY, JSON.stringify(orders))
    return orders
  },
  update(id, patch) {
    const orders = JSON.parse(ls()?.getItem(STORAGE_KEY) || '[]').map((o) => (o.id === id ? { ...o, ...patch } : o))
    ls()?.setItem(STORAGE_KEY, JSON.stringify(orders))
    return orders
  },
  reset() {
    ls()?.removeItem(STORAGE_KEY)
  },
  /** "Forget my habits": keep an empty history instead of regenerating the simulated one. */
  clearAll() {
    ls()?.setItem(STORAGE_KEY, '[]')
  },
}
