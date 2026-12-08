// End-to-end ranking checks on the REAL saved dataset (data/restaurants.json):
// request -> rules parser -> deterministic scorer. Menus/prices are the simulated ones.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { parseSync } from '../src/adapters/llm/rules.js'
import { rankRestaurants, cuisineMatches } from '../src/logic/rankRestaurants.js'
import { isRestaurantOpen } from '../src/logic/openingHours.js'
import { menuStore } from '../src/logic/menuGenerator.js'

const restaurants = JSON.parse(fs.readFileSync(new URL('../data/restaurants.json', import.meta.url), 'utf8'))
const origin = { lat: 33.6425, lng: 72.993 } // NUST
const now = new Date(2026, 11, 1, 13, 0) // Tue 1 Dec 2026, 1 pm local time

function run(query, extra = {}) {
  const parsed = parseSync(query)
  const out = rankRestaurants(restaurants, parsed, {
    origin,
    now,
    isOpen: isRestaurantOpen,
    priceOf: (r) => menuStore.priceOf(r),
    minPriceOf: (r) => menuStore.minPriceOf(r),
    menuTagsOf: (r) => menuStore.menuTagsOf(r),
    ...extra,
  })
  return { parsed, ...out }
}
const top = (res, n = 3) => res.results.slice(0, n)

describe('example queries on real data', () => {
  it('1. "cheap spicy biryani open now": only biryani/desi places, none known to be closed, real biryani places first', () => {
    const res = run('cheap spicy biryani open now')
    expect(res.total).toBeGreaterThan(5)
    for (const r of res.results) {
      expect(cuisineMatches(r.restaurant, res.parsed.filters)).not.toBe(false)
      expect(isRestaurantOpen(r.restaurant, now)).not.toBe(false)
    }
    for (const r of top(res)) expect(cuisineMatches(r.restaurant, res.parsed.filters)).toBe('exact')
  })

  it('2. "pizza near me": pizza places, the top 3 are nearer than the typical pizza place', () => {
    const res = run('pizza near me')
    const all = res.results.map((r) => r.distanceM).sort((a, b) => a - b)
    const median = all[Math.floor(all.length / 2)]
    for (const r of top(res)) {
      expect(cuisineMatches(r.restaurant, res.parsed.filters)).toBe('exact')
      expect(r.distanceM).toBeLessThanOrEqual(median)
    }
  })

  it('3. "burger under 700": every place has a main dish within budget', () => {
    const res = run('burger under 700')
    expect(res.total).toBeGreaterThan(0)
    for (const r of res.results) expect(menuStore.minPriceOf(r.restaurant)).toBeLessThanOrEqual(700)
    expect(res.excluded.budget).toBeGreaterThan(0)
  })

  it('4. "vegetarian food within 2 km": within 2 km and the menu has vegetarian mains', () => {
    const res = run('vegetarian food within 2 km')
    expect(res.total).toBeGreaterThan(0)
    for (const r of res.results) {
      expect(r.distanceM).toBeLessThanOrEqual(2000)
      expect(menuStore.menuTagsOf(r.restaurant).vegetarianMains).toBeGreaterThan(0)
    }
  })

  it('5. "best bbq": only bbq places, rating weighted more than by default (ratings are unknown, so neutral)', () => {
    const res = run('best bbq')
    expect(res.total).toBeGreaterThan(5)
    for (const r of res.results) expect(cuisineMatches(r.restaurant, res.parsed.filters)).not.toBe(false)
    expect(res.parsed.weights.rating).toBeGreaterThan(0.2)
    expect(top(res)[0].flags).toContain('rating_unknown') // honest: no ratings in OSM data
  })

  it('6. "sasta chai nazdeek" (Roman Urdu): tea places, nearby first', () => {
    const res = run('sasta chai nazdeek')
    expect(res.total).toBeGreaterThan(0)
    for (const r of top(res)) expect(cuisineMatches(r.restaurant, res.parsed.filters)).toBe('exact')
  })

  it('7. the distance-sorted baseline orders the same places by distance only', () => {
    const ai = run('cheap spicy biryani open now')
    const dist = run('cheap spicy biryani open now', { sortBy: 'distance' })
    expect(dist.total).toBe(ai.total)
    const d = dist.results.map((r) => r.distanceM)
    expect(d).toEqual([...d].sort((a, b) => a - b))
    expect(ai.results.map((r) => r.restaurant.id)).not.toEqual(dist.results.map((r) => r.restaurant.id))
  })

  it('8. every "Why this?" breakdown adds up to the score', () => {
    for (const q of ['pizza near me', 'best bbq', 'something spicy under 800']) {
      for (const r of run(q).results) {
        const sum = r.breakdown.reduce((a, b) => a + b.contribution, 0)
        expect(Math.abs(sum - r.score)).toBeLessThan(0.01)
      }
    }
  })

  it('9. spicy requests only show menus with spicy dishes', () => {
    const res = run('something spicy')
    expect(res.total).toBeGreaterThan(0)
    expect(res.excluded.spicy).toBeGreaterThan(0)
    for (const r of res.results) expect(menuStore.menuTagsOf(r.restaurant).spicyMains).toBeGreaterThan(0)
  })
})
