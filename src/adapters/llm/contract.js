// The fixed LLM adapter contract. EVERY llm adapter (gemini, groq, claude, rules)
// must return exactly this shape from parse(), so the rest of the app never cares
// which one ran. normalizeParse() is applied to every result (including raw LLM JSON)
// so a sloppy model reply can't break the UI.
//
// parse(text: string, context?: ParseContext) => Promise<ParseResult>
// explain(ranked: RankedResult[], parsed: ParseResult) => Promise<string[]>
//
// ParseContext (all optional): { cart, lastResults, lastIntent, history, pendingConfirmation }
//
// ParseResult:
// {
//   intent: one of INTENTS,
//   items: [{ name: string, quantity: number, modifiers: string[] }],
//   quantity: number|null,           // for corrections like "make that three"
//   filters: {
//     cuisine: string[], dish: string[], maxPrice: number|null, priceLevel: 'low'|'mid'|'high'|null,
//     openNow: boolean, nearMe: boolean, maxDistanceKm: number|null, minRating: number|null,
//     halal: boolean, vegetarian: boolean, spicy: boolean, exclude: string[]
//   },
//   weights: { distance, rating, price, cuisine, openNow, history },  // sum to 1
//   confidence: number (0..1),
//   language: 'en'|'roman_ur'|'ur'|'mixed',
//   source: 'rules'|'gemini'|'groq'|'claude',
//   unsure: boolean,                  // AI honesty: true when the adapter is guessing
//   raw: string                       // the original text
// }

import { config } from '../../config.js'

export const INTENTS = [
  'search', // find restaurants / food
  'add_items', // put items in cart
  'remove_item',
  'correction', // "no, make that three"
  'confirm', // yes / place it
  'deny', // no / cancel pending action
  'checkout',
  'undo',
  'more', // show/read more results
  'stop', // interrupt the assistant
  'help',
  'reorder', // "my usual", "same as last time"
  'unknown',
]

export function emptyFilters() {
  return {
    cuisine: [],
    dish: [],
    maxPrice: null,
    priceLevel: null,
    openNow: false,
    nearMe: false,
    maxDistanceKm: null,
    minRating: null,
    halal: false,
    vegetarian: false,
    spicy: false,
    exclude: [],
  }
}

export function normalizeWeights(w = {}) {
  const base = { ...config.defaultWeights }
  for (const k of Object.keys(base)) {
    const v = Number(w[k])
    if (Number.isFinite(v) && v >= 0) base[k] = v
  }
  let sum = Object.values(base).reduce((a, b) => a + b, 0)
  if (!sum) {
    // a model returning all zeros would make every score 0: use the defaults instead
    Object.assign(base, config.defaultWeights)
    sum = Object.values(base).reduce((a, b) => a + b, 0)
  }
  for (const k of Object.keys(base)) base[k] = Math.round((base[k] / sum) * 1000) / 1000
  return base
}

const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().toLowerCase()) : [])
const numOrNull = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** Coerce any adapter output (possibly sloppy LLM JSON) into a valid ParseResult. */
export function normalizeParse(input, { source = 'rules', raw = '' } = {}) {
  const p = input && typeof input === 'object' ? input : {}
  const f = p.filters && typeof p.filters === 'object' ? p.filters : {}
  const filters = emptyFilters()
  filters.cuisine = arr(f.cuisine)
  filters.dish = arr(f.dish)
  filters.maxPrice = numOrNull(f.maxPrice)
  filters.priceLevel = ['low', 'mid', 'high'].includes(f.priceLevel) ? f.priceLevel : null
  filters.openNow = !!f.openNow
  filters.nearMe = !!f.nearMe
  filters.maxDistanceKm = numOrNull(f.maxDistanceKm)
  filters.minRating = numOrNull(f.minRating)
  filters.halal = !!f.halal
  filters.vegetarian = !!f.vegetarian
  filters.spicy = !!f.spicy
  filters.exclude = arr(f.exclude)

  const items = Array.isArray(p.items)
    ? p.items
        .filter((i) => i && typeof i.name === 'string' && i.name.trim())
        .map((i) => ({
          name: i.name.trim().toLowerCase(),
          quantity: Math.max(1, Math.min(50, Math.round(Number(i.quantity) || 1))),
          modifiers: arr(i.modifiers),
        }))
    : []

  const confidence = Math.max(0, Math.min(1, Number(p.confidence) || 0))
  return {
    intent: INTENTS.includes(p.intent) ? p.intent : 'unknown',
    items,
    quantity: numOrNull(p.quantity),
    filters,
    weights: normalizeWeights(p.weights),
    confidence,
    language: ['en', 'roman_ur', 'ur', 'mixed'].includes(p.language) ? p.language : 'en',
    source,
    unsure: p.unsure === true || confidence < 0.5,
    raw: typeof p.raw === 'string' ? p.raw : raw,
  }
}
