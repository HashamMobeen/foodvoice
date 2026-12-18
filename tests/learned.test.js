import { describe, it, expect, beforeEach } from 'vitest'
import { orderStore } from '../src/logic/orderHistory.js'

describe('"Forget my habits" (proposal section 8: learning is visible and resettable)', () => {
  beforeEach(() => {
    const mem = new Map()
    globalThis.window = { localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) } }
    globalThis.localStorage = globalThis.window.localStorage
  })

  it('clearAll leaves an empty history that is not regenerated', () => {
    orderStore.add({ id: 'o1', restaurantId: 'r', items: [{ name: 'x', qty: 1, price: 1 }] })
    orderStore.clearAll()
    expect(orderStore.load([{ id: 'r', name: 'R', lat: 33.6, lng: 73, cuisine: ['pizza'] }], { lat: 33.6, lng: 73 })).toEqual([])
  })

  it('reset (not clearAll) brings back the simulated sample history', () => {
    orderStore.clearAll()
    orderStore.reset()
    const restaurants = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, name: `R${i}`, lat: 33.6425 + i * 0.001, lng: 72.993, cuisine: ['pizza'], tags: [] }))
    expect(orderStore.load(restaurants, { lat: 33.6425, lng: 72.993 }).length).toBeGreaterThan(0)
  })
})
