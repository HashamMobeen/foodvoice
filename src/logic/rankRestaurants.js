// Deterministic hybrid scorer. Used by EVERY llm adapter (including "rules"):
// the LLM only produces filters + weights; this file decides the order, so
// rankings are reproducible and explainable ("Why this?").
//
// rankRestaurants(restaurants, parsed, ctx) => { results: RankedResult[], total, excluded }
// RankedResult = { restaurant, score (0..1), distanceM, breakdown: [{factor, score, weight, contribution}], flags: string[] }
//
// ctx: {
//   origin: {lat,lng},             // user location (default NUST)
//   radiusMeters,                  // search radius (default config)
//   now: Date,
//   isOpen(restaurant, now) => true|false|null   // null = hours unknown
//   priceOf(restaurant) => typical PKR per main | null   (used for price fit)
//   minPriceOf(restaurant) => cheapest main PKR | null   (used for the budget hard filter)
//   history: [{ restaurantId, cuisine: string[] }]
//   menuTagsOf(restaurant) => { vegetarianMains, spicyMains } | null   (from the simulated menu)
//   sortBy: 'ai' | 'distance'      // 'distance' = baseline condition for the A/B test
// }

import { config } from '../config.js'
import { distanceMeters } from './geo.js'
import { normalizeWeights } from '../adapters/llm/contract.js'

const clamp01 = (x) => Math.max(0, Math.min(1, x))

// Broad tags: matching only these is a weaker match than the specific dish/cuisine asked for
// (e.g. "biryani" maps to biryani + pakistani; a naan shop tagged pakistani is only a broad match).
const BROAD = new Set(['pakistani', 'regional', 'fast_food', 'cafe', 'local'])

/** 'exact' | 'broad' | false (no match) | null (no cuisine requested) */
export function cuisineMatches(restaurant, filters) {
  const wanted = [...new Set([...(filters.cuisine || []), ...(filters.dish || [])])]
  if (!wanted.length) return null
  const have = (restaurant.cuisine || []).map((c) => c.toLowerCase())
  const name = `${restaurant.name || ''} ${restaurant.nameAlt || ''}`.toLowerCase()
  const hit = (w) => have.includes(w) || name.includes(w)
  const specific = wanted.filter((w) => !BROAD.has(w))
  if (specific.some(hit)) return 'exact'
  if (wanted.some(hit)) return specific.length ? 'broad' : 'exact'
  return false
}

export function rankRestaurants(restaurants = [], parsed = {}, ctx = {}) {
  const filters = parsed.filters || {}
  const weights = normalizeWeights(parsed.weights || config.defaultWeights)
  const origin = ctx.origin || config.origin
  const radius = ctx.radiusMeters || config.radiusMeters
  const now = ctx.now || new Date()
  const isOpen = ctx.isOpen || ((r) => (typeof r.openNow === 'boolean' ? r.openNow : null))
  const priceOf = ctx.priceOf || ((r) => (Number.isFinite(r.avgPrice) ? r.avgPrice : null))
  const minPriceOf = ctx.minPriceOf || priceOf
  const history = ctx.history || []
  const menuTagsOf = ctx.menuTagsOf || (() => null)
  const maxDist = filters.maxDistanceKm ? filters.maxDistanceKm * 1000 : radius

  const excluded = { closed: 0, budget: 0, cuisine: 0, distance: 0, rating: 0, halal: 0, vegetarian: 0, spicy: 0 }
  const results = []

  for (const r of restaurants) {
    const distanceM = distanceMeters(origin, r)
    const open = isOpen(r, now)
    const price = priceOf(r)
    const minPrice = minPriceOf(r)
    const cm = cuisineMatches(r, filters)
    const tags = menuTagsOf(r)
    const flags = []

    // ---- hard filters ----
    if (distanceM > maxDist) { excluded.distance++; continue }
    if (filters.openNow && open === false) { excluded.closed++; continue }
    if (filters.maxPrice && minPrice != null && minPrice > filters.maxPrice) { excluded.budget++; continue }
    if (cm === false) { excluded.cuisine++; continue }
    if (filters.minRating && r.rating != null && r.rating < filters.minRating) { excluded.rating++; continue }
    if (filters.halal && r.halal === false) { excluded.halal++; continue }
    if (filters.vegetarian && (r.vegetarianOptions === false || (tags && tags.vegetarianMains === 0))) { excluded.vegetarian++; continue }
    if (filters.spicy && tags && tags.spicyMains === 0) { excluded.spicy++; continue } // asked for spicy: menu must have some

    if (open === null) flags.push('hours_unknown')
    if (r.rating == null) flags.push('rating_unknown')
    if (price == null) flags.push('price_unknown')
    if (filters.spicy && tags) flags.push(tags.spicyMains ? 'has_spicy' : 'no_spicy')

    // ---- soft scores (0..1) ----
    const s = {
      // decays fast near you: 100 m = 0.94, 500 m = 0.75, 1.5 km = 0.5, 3 km = 0.33, 7 km = 0.18
      distance: clamp01(1 / (1 + distanceM / 1500)),
      rating: r.rating != null ? clamp01((r.rating - 1) / 4) : 0.5,
      price:
        price == null
          ? 0.5
          : filters.maxPrice
            ? clamp01(1 - (price / filters.maxPrice) * 0.5)
            : filters.priceLevel === 'high'
              ? clamp01(price / 3000)
              : clamp01(1 - (price - 200) / 2800),
      // "matches your request": the cuisine/dish, nudged by whether the menu has spicy dishes when asked
      cuisine: spicyAdjust(cm === null ? 0.5 : cm === 'exact' ? 1 : cm === 'broad' ? 0.4 : 0, filters.spicy, tags),
      openNow: open === true ? 1 : open === false ? 0 : 0.5,
      history: historyScore(r, history),
    }

    const breakdown = Object.keys(weights).map((factor) => ({
      factor,
      score: Math.round(s[factor] * 100) / 100,
      weight: weights[factor],
      contribution: Math.round(s[factor] * weights[factor] * 1000) / 1000,
    }))
    const score = Math.round(breakdown.reduce((a, b) => a + b.contribution, 0) * 1000) / 1000
    results.push({ restaurant: r, score, distanceM, breakdown, flags })
  }

  if (ctx.sortBy === 'distance') results.sort((a, b) => a.distanceM - b.distanceM)
  else results.sort((a, b) => b.score - a.score || a.distanceM - b.distanceM)

  return { results, total: results.length, excluded }
}

function spicyAdjust(score, wantSpicy, tags) {
  if (!wantSpicy || !tags) return score
  return clamp01(score * 0.75 + (tags.spicyMains ? 0.25 : 0))
}

function historyScore(r, history) {
  if (!history.length) return 0
  const same = history.filter((h) => h.restaurantId === r.id).length
  const cuisines = new Set((r.cuisine || []).map((c) => c.toLowerCase()))
  const similar = history.filter((h) => (h.cuisine || []).some((c) => cuisines.has(c.toLowerCase()))).length
  return clamp01((same * 2 + similar) / (history.length * 2))
}
