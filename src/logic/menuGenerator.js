// Lazy, deterministic SIMULATED menu generator.
// generateMenu(restaurant) is pure: the same restaurant always gets the same menu
// (seeded by its id), so menus stay consistent even if the cache is cleared.
// menuStore.getMenu() adds caching: memory -> localStorage -> generate (first open).

import { TEMPLATES, CUISINE_TO_TEMPLATE, MENU_VERSION } from './menuTemplates.js'
import { seededRandom } from './seededRandom.js'
import { generateDeals } from './deals.js'

const round10 = (n) => Math.max(0, Math.round(n / 10) * 10)

export function templateKeysFor(restaurant) {
  const keys = []
  for (const c of restaurant.cuisine || []) {
    const k = CUISINE_TO_TEMPLATE[c]
    if (k && !keys.includes(k)) keys.push(k)
  }
  // Multi-cuisine places (e.g. "pizza;burger;chinese") blend up to 3 templates.
  return keys.length ? keys.slice(0, 3) : ['generic']
}

export function priceTier(restaurant) {
  const rng = seededRandom(`tier:${restaurant.id}`)
  let tier = 0.85 + rng.next() * 0.5 // 0.85 .. 1.35
  if (restaurant.amenity === 'cafe' && (restaurant.cuisine || []).includes('coffee_shop')) tier += 0.1
  return Math.round(tier * 100) / 100
}

export function generateMenu(restaurant) {
  const rng = seededRandom(`menu:v${MENU_VERSION}:${restaurant.id}`)
  const keys = templateKeysFor(restaurant)
  const tier = priceTier(restaurant)
  const pool = (part) => {
    const seen = new Set()
    const out = []
    for (const k of keys) for (const it of TEMPLATES[k][part]) if (!seen.has(it[0])) { seen.add(it[0]); out.push(it) }
    return out
  }

  // the first dish of the main template is its "signature" (e.g. Chicken biryani at a biryani place): always included
  const signature = TEMPLATES[keys[0]].mains[0]
  const mains = [signature, ...rng.shuffle(pool('mains').filter((it) => it !== signature))].slice(0, 5)
  const sides = rng.shuffle(pool('sides')).slice(0, 2)
  // every place sells a soft drink (so "and a Pepsi" works), plus one other drink
  const allDrinks = pool('drinks')
  const soft = allDrinks.find((d) => d[0].startsWith('Soft drink'))
  const drinks = soft ? [soft, ...rng.shuffle(allDrinks.filter((d) => d !== soft)).slice(0, 1)] : rng.shuffle(allDrinks).slice(0, 1)

  const toItem = (category) => ([name, base, tags], i) => {
    const jitter = 0.9 + rng.next() * 0.2
    return {
      id: `${restaurant.id}:${category}:${i}`,
      name,
      category,
      price: round10(base * tier * jitter),
      tags: [...tags, 'halal'],
    }
  }
  const items = [...mains.map(toItem('main')), ...sides.map(toItem('side')), ...drinks.map(toItem('drink'))]
  const mainPrices = items.filter((i) => i.category === 'main').map((i) => i.price)

  return {
    restaurantId: restaurant.id,
    version: MENU_VERSION,
    simulated: true,
    basis: keys, // which templates were used (shown in "about this menu")
    cuisineKnown: keys[0] !== 'generic',
    priceTier: tier,
    items,
    avgMainPrice: Math.round(mainPrices.reduce((a, b) => a + b, 0) / (mainPrices.length || 1)),
    minMainPrice: Math.min(...mainPrices),
    deals: generateDeals(restaurant, items),
  }
}

// ---------------- cache ----------------
const memory = new Map() // menus that have been opened (also persisted)
const peekCache = new Map() // generated for ranking only (not persisted: "lazy" = saved on first open)
const peek = (r) => {
  const m = memory.get(r.id) || peekCache.get(r.id)
  if (m) return m
  const g = generateMenu(r)
  peekCache.set(r.id, g)
  return g
}
const storage = () => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}
const key = (id) => `fv.menu.v${MENU_VERSION}.${id}`

export const menuStore = {
  /** Full menu; generated on first open and cached (memory + localStorage). */
  getMenu(restaurant) {
    if (memory.has(restaurant.id)) return memory.get(restaurant.id)
    const ls = storage()
    const cached = ls?.getItem(key(restaurant.id))
    if (cached) {
      try {
        const menu = JSON.parse(cached)
        memory.set(restaurant.id, menu)
        return menu
      } catch {
        /* fall through and regenerate */
      }
    }
    const menu = generateMenu(restaurant)
    memory.set(restaurant.id, menu)
    try {
      ls?.setItem(key(restaurant.id), JSON.stringify(menu))
    } catch {
      /* storage full or blocked: memory cache still works */
    }
    return menu
  },
  /** Typical main-dish price for the ranker (same deterministic numbers as the menu). */
  priceOf(restaurant) {
    return peek(restaurant).avgMainPrice
  },
  /** Counts of vegetarian / spicy mains on the (simulated) menu, for filters and ranking. */
  menuTagsOf(restaurant) {
    const mains = peek(restaurant).items.filter((i) => i.category === 'main')
    return { vegetarianMains: mains.filter((i) => i.tags.includes('vegetarian')).length, spicyMains: mains.filter((i) => i.tags.includes('spicy')).length }
  },
  /** Deals (simulated) without marking the menu as opened. */
  dealsOf(restaurant) {
    return peek(restaurant).deals
  },
  /** Cheapest main dish, for the "under N rupees" hard filter. */
  minPriceOf(restaurant) {
    return peek(restaurant).minMainPrice
  },
  clear() {
    memory.clear()
    peekCache.clear()
    const ls = storage()
    if (!ls) return
    for (let i = ls.length - 1; i >= 0; i--) {
      const k = ls.key(i)
      if (k?.startsWith('fv.menu.')) ls.removeItem(k)
    }
  },
}
