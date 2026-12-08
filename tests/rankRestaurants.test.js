// Uses obviously synthetic test fixtures (not real restaurants).
import { describe, it, expect } from 'vitest'
import { rankRestaurants } from '../src/logic/rankRestaurants.js'
import { parseSync } from '../src/adapters/llm/rules.js'
import { distanceMeters } from '../src/logic/geo.js'

const origin = { lat: 33.6425, lng: 72.993 }
const fixtures = [
  { id: 't1', name: 'Test Place A', lat: 33.645, lng: 72.995, cuisine: ['biryani', 'pakistani'], rating: 4.2, avgPrice: 500, openNow: true },
  { id: 't2', name: 'Test Place B', lat: 33.68, lng: 73.03, cuisine: ['pizza'], rating: 4.8, avgPrice: 1500, openNow: true },
  { id: 't3', name: 'Test Place C', lat: 33.643, lng: 72.994, cuisine: ['burger'], rating: null, avgPrice: 700, openNow: false },
  { id: 't4', name: 'Test Place D', lat: 33.66, lng: 73.0, cuisine: ['pakistani'], rating: 3.5, avgPrice: null, openNow: null },
]

describe('geo', () => {
  it('computes haversine distance', () => {
    const d = distanceMeters({ lat: 33.6425, lng: 72.993 }, { lat: 33.6525, lng: 72.993 })
    expect(d).toBeGreaterThan(1100)
    expect(d).toBeLessThan(1120)
  })
})

describe('rankRestaurants', () => {
  it('applies hard filters: open now + budget + cuisine', () => {
    const { results, excluded } = rankRestaurants(fixtures, parseSync('cheap biryani under 800 open now'), { origin })
    // t2 (pizza) and t3 (burger, closed) are excluded. t4 is Pakistani with UNKNOWN hours/price:
    // kept (we can't prove it's closed) but ranked below t1 and flagged.
    expect(results.map((r) => r.restaurant.id)).toEqual(['t1', 't4'])
    expect(results[1].flags).toContain('hours_unknown')
    expect(excluded.closed + excluded.budget + excluded.cuisine).toBe(2)
  })

  it('keeps unknown hours/ratings but flags them honestly', () => {
    const { results } = rankRestaurants(fixtures, parseSync('pakistani food'), { origin })
    const d = results.find((r) => r.restaurant.id === 't4')
    expect(d.flags).toEqual(expect.arrayContaining(['hours_unknown', 'price_unknown']))
  })

  it('returns a score breakdown that sums to the score', () => {
    const { results } = rankRestaurants(fixtures, parseSync('food near me'), { origin })
    for (const r of results) {
      const sum = r.breakdown.reduce((a, b) => a + b.contribution, 0)
      expect(Math.abs(sum - r.score)).toBeLessThan(0.01)
    }
  })

  it('supports the distance-sorted baseline', () => {
    const { results } = rankRestaurants(fixtures, parseSync('food'), { origin, sortBy: 'distance' })
    const ds = results.map((r) => r.distanceM)
    expect(ds).toEqual([...ds].sort((a, b) => a - b))
  })

  it('uses order history', () => {
    const history = [{ restaurantId: 't2', cuisine: ['pizza'] }]
    const a = rankRestaurants(fixtures, parseSync('food'), { origin }).results.find((r) => r.restaurant.id === 't2')
    const b = rankRestaurants(fixtures, parseSync('food'), { origin, history }).results.find((r) => r.restaurant.id === 't2')
    expect(b.score).toBeGreaterThan(a.score)
  })
})

describe('cuisine match strength', () => {
  it('ranks an exact dish match above a broad cuisine match', () => {
    const places = [
      { id: 'n', name: 'Test Naan Center', lat: 33.6426, lng: 72.9931, cuisine: ['tandoor', 'pakistani'], rating: null, avgPrice: 200, openNow: null },
      { id: 'b', name: 'Test Biryani House', lat: 33.655, lng: 73.0, cuisine: ['biryani', 'pakistani'], rating: null, avgPrice: 450, openNow: null },
    ]
    const { results } = rankRestaurants(places, parseSync('biryani'), { origin })
    expect(results[0].restaurant.id).toBe('b')
    expect(results.find((r) => r.restaurant.id === 'n').breakdown.find((x) => x.factor === 'cuisine').score).toBe(0.4)
  })
})
