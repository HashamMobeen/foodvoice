// Data pipeline tests. Cleaning tests use small synthetic OSM-like elements;
// dataset tests check the saved real file for structural integrity.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { cleanRestaurants, normalizeName } from '../src/logic/cleanRestaurants.js'
import { isOpenAt, isValidHours } from '../src/logic/openingHours.js'
import { generateMenu, templateKeysFor } from '../src/logic/menuGenerator.js'
import { applyDeals } from '../src/logic/deals.js'
import { generateOrderHistory } from '../src/logic/orderHistory.js'
import { distanceMeters } from '../src/logic/geo.js'

const origin = { lat: 33.6425, lng: 72.993 }
const el = (id, tags, lat = 33.645, lon = 72.995, type = 'node') => ({ type, id, lat, lon, tags: { amenity: 'restaurant', ...tags } })

describe('cleanRestaurants', () => {
  it('drops unnamed, kiosks, shops and manual exclusions with reasons', () => {
    const { restaurants, report } = cleanRestaurants(
      [el(1, {}), el(2, { name: 'CDA Khoka' }), el(3, { name: 'Punjab Milk Shop' }), el(4, { name: 'Test Grill' }), el(5, { name: 'X', shop: 'supermarket' }), el(6, { name: 'Real Place' })],
      { origin, radiusMeters: 7000, exclusions: { 'node/4': 'not food' } },
    )
    expect(restaurants.map((r) => r.name)).toEqual(['Real Place'])
    expect(report.dropped).toHaveLength(5)
    expect(report.dropped.every((d) => d.reason)).toBe(true)
  })

  it('merges node + building duplicates within 200 m, keeps far-apart branches', () => {
    const { restaurants, report } = cleanRestaurants(
      [
        el(1, { name: 'Concordia 2 (C2)' }, 33.6450, 72.9950, 'way'),
        el(2, { name: 'Concordia 2 Cafe', cuisine: 'coffee_shop' }, 33.6451, 72.9951),
        el(3, { name: 'Chain Pizza' }, 33.60, 72.95),
        el(4, { name: 'Chain Pizza' }, 33.66, 73.00),
      ],
      { origin, radiusMeters: 7000 },
    )
    expect(restaurants).toHaveLength(3)
    expect(report.merged).toHaveLength(1)
    expect(restaurants.find((r) => r.name.startsWith('Concordia')).cuisine).toContain('coffee_shop')
  })

  it('prefers English display name and keeps the Urdu original', () => {
    const { restaurants } = cleanRestaurants([el(1, { name: 'کینٹکی فرائیڈ چکن', 'name:en': 'KFC' })], { origin })
    expect(restaurants[0]).toMatchObject({ name: 'KFC', nameAlt: 'کینٹکی فرائیڈ چکن' })
  })

  it('records cuisine source honestly and never invents ratings', () => {
    const { restaurants } = cleanRestaurants(
      [el(1, { name: 'A', cuisine: 'regional;pizza' }), el(2, { name: 'Biryani Hut' }), el(3, { name: 'Zeta', amenity: 'cafe' }), el(4, { name: 'Omega' })],
      { origin },
    )
    const by = Object.fromEntries(restaurants.map((r) => [r.name, r]))
    expect(by.A).toMatchObject({ cuisineSource: 'osm' })
    expect(by.A.cuisine).toEqual(expect.arrayContaining(['pakistani', 'pizza']))
    expect(by['Biryani Hut']).toMatchObject({ cuisineSource: 'inferred-name' })
    expect(by.Zeta).toMatchObject({ cuisineSource: 'inferred-amenity', cuisine: ['cafe'] })
    expect(by.Omega).toMatchObject({ cuisineSource: 'unknown', cuisine: [] })
    expect(restaurants.every((r) => r.rating === null)).toBe(true)
  })

  it('normalises names for matching', () => {
    expect(normalizeName('Zeeshan Restaurant')).toBe(normalizeName('Zeeshan'))
    expect(normalizeName('Awami Resturant')).toBe('awami')
  })
})

describe('openingHours', () => {
  const mondayNoon = new Date(2026, 10, 30, 12, 0) // local time
  const mondayLate = new Date(2026, 10, 30, 2, 0)
  it('parses OSM hours, including past-midnight ranges', () => {
    expect(isOpenAt('Mo-Su 13:00-03:00', mondayLate)).toBe(true)
    expect(isOpenAt('Mo-Su 07:00-23:00', mondayLate)).toBe(false)
    expect(isOpenAt('24/7', mondayNoon)).toBe(true)
  })
  it('returns null (unknown) for missing or invalid hours', () => {
    expect(isOpenAt(null, mondayNoon)).toBeNull()
    expect(isValidHours('whenever we feel like it')).toBe(false)
    expect(isOpenAt('whenever we feel like it', mondayNoon)).toBeNull()
  })
})

describe('menus and deals (simulated)', () => {
  const r = { id: 'osm-node-1', name: 'Test Burger', cuisine: ['burger'], amenity: 'fast_food' }
  it('is deterministic and about 8 items', () => {
    const a = generateMenu(r)
    expect(JSON.stringify(a)).toBe(JSON.stringify(generateMenu(r)))
    expect(a.items.length).toBeGreaterThanOrEqual(7)
    expect(a.items.length).toBeLessThanOrEqual(9)
    expect(a.simulated).toBe(true)
    expect(a.items.every((i) => i.price > 0 && i.tags.includes('halal'))).toBe(true)
  })
  it('uses a generic template when cuisine is unknown', () => {
    expect(templateKeysFor({ id: 'x', cuisine: [] })).toEqual(['generic'])
    expect(generateMenu({ id: 'x', cuisine: [] }).cuisineKnown).toBe(false)
  })
  it('applies the single best deal', () => {
    const main = { id: 'm', price: 600, category: 'main' }
    const drink = { id: 'd', price: 120, category: 'drink' }
    const deals = [
      { type: 'percent', percent: 10, minOrder: 1000 },
      { type: 'freeItem', itemId: 'd', minMains: 2 },
    ]
    const out = applyDeals([{ item: main, qty: 2 }, { item: drink, qty: 1 }], deals)
    expect(out).toMatchObject({ subtotal: 1320, discount: 132, total: 1188 })
    expect(applyDeals([{ item: main, qty: 1 }], deals).discount).toBe(0)
  })
})

describe('saved dataset (data/restaurants.json)', () => {
  const data = JSON.parse(fs.readFileSync(new URL('../data/restaurants.json', import.meta.url), 'utf8'))
  it('has restaurants, all valid and inside the radius', () => {
    expect(data.length).toBeGreaterThan(100)
    const ids = new Set()
    for (const r of data) {
      expect(r.name).toBeTruthy()
      expect(Number.isFinite(r.lat) && Number.isFinite(r.lng)).toBe(true)
      expect(distanceMeters(origin, r)).toBeLessThanOrEqual(7000 + 1)
      expect(ids.has(r.id)).toBe(false)
      ids.add(r.id)
    }
  })
  it('builds a 10+ order simulated history from real restaurants', () => {
    const h = generateOrderHistory(data, { origin, now: new Date('2026-11-29T12:00:00Z') })
    expect(h.length).toBeGreaterThanOrEqual(10)
    expect(h.every((o) => o.simulated && ids(data).has(o.restaurantId) && o.items.length)).toBe(true)
  })
})
const ids = (data) => new Set(data.map((r) => r.id))
