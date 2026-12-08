// "rules" LLM adapter: rule-based parsing with NO external API.
// Always available; the app falls back to it whenever an LLM adapter fails.
// It must return the same ParseResult shape as every other adapter (see contract.js).

import { normalizeParse, emptyFilters, normalizeWeights } from './contract.js'
import { config } from '../../config.js'
import { NUMBER_WORDS, CUISINE_KEYWORDS, PATTERNS, ROMAN_URDU_MARKERS, FILLER } from '../../logic/lexicon.js'
import { formatDistance } from '../../logic/geo.js'
import { transliterateUrdu, numberPhrasesToDigits, toEnglishFood } from '../../logic/urdu.js'

// feature 7: Urdu script -> Roman Urdu words, and "paanch sau" -> 500, before matching
const clean = (text) =>
  numberPhrasesToDigits(transliterateUrdu(String(text || '')))
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}\s'.+]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function detectLanguage(text) {
  if (/[؀-ۿ]/.test(text)) return 'ur'
  const words = clean(text).split(' ').filter(Boolean)
  if (!words.length) return 'en'
  const hits = words.filter((w) => ROMAN_URDU_MARKERS.has(w)).length
  if (hits === 0) return 'en'
  return hits / words.length > 0.5 ? 'roman_ur' : 'mixed'
}

function parseNumberToken(tok) {
  if (!tok) return null
  if (/^\d+$/.test(tok)) return Number(tok)
  return NUMBER_WORDS[tok] ?? null
}

/** Find the last quantity mentioned, e.g. "make that three" -> 3 */
function findQuantity(t) {
  const toks = t.split(' ')
  for (let i = toks.length - 1; i >= 0; i--) {
    const n = parseNumberToken(toks[i])
    // "kar do" / "de do": here "do" is the verb "give/do", not the number 2
    if (toks[i] === 'do' && ['kar', 'karo', 'de', 'dey', 'hata', 'nikal'].includes(toks[i - 1])) continue
    if (n !== null && !['a', 'an'].includes(toks[i])) return n
  }
  return null
}

function extractCuisines(t) {
  const cuisine = new Set()
  const dish = new Set()
  for (const [kw, tags] of Object.entries(CUISINE_KEYWORDS)) {
    if (new RegExp(`\\b${kw}\\b`).test(t)) {
      dish.add(kw)
      tags.forEach((c) => cuisine.add(c))
    }
  }
  return { cuisine: [...cuisine], dish: [...dish] }
}

function extractFilters(t) {
  const f = emptyFilters()
  const { cuisine, dish } = extractCuisines(t)
  f.cuisine = cuisine
  f.dish = dish

  const price = t.match(PATTERNS.maxPrice)
  if (price) f.maxPrice = Number(price[1] || price[2])
  if (PATTERNS.cheap.test(t)) f.priceLevel = 'low'
  else if (PATTERNS.pricey.test(t)) f.priceLevel = 'high'

  f.spicy = PATTERNS.spicy.test(t) && !PATTERNS.notSpicy.test(t)
  f.openNow = PATTERNS.openNow.test(t)
  f.nearMe = PATTERNS.nearMe.test(t)
  f.halal = PATTERNS.halal.test(t)
  f.vegetarian = PATTERNS.vegetarian.test(t)

  const rating = t.match(PATTERNS.minRating)
  if (rating) {
    const r = Number(rating[1] || rating[2])
    if (r >= 1 && r <= 5) f.minRating = r
  }

  const dist = t.match(PATTERNS.maxDistance)
  if (dist) {
    const v = Number(dist[1])
    f.maxDistanceKm = /^k/.test(dist[2]) ? v : v / 1000
  }

  const excl = new Set()
  for (const m of t.matchAll(PATTERNS.exclude)) {
    const word = m[1].split(' ')[0]
    // "no meat" is vegetarian, "no spice" is mild: handled elsewhere
    if (!['meat', 'spice', 'more', 'thanks', 'need', 'problem'].includes(word)) excl.add(toEnglishFood(word))
  }
  f.exclude = [...excl]
  return f
}

function weightsFor(f, t = '') {
  const w = { ...config.defaultWeights }
  if (f.nearMe || f.maxDistanceKm) w.distance += 0.25
  if (f.priceLevel === 'low' || f.maxPrice) w.price += 0.2
  if (f.cuisine.length) w.cuisine += 0.15
  if (f.minRating || PATTERNS.goodRating.test(t)) w.rating += 0.15 // "best", "top rated"
  if (PATTERNS.recommend.test(t)) w.history += 0.3 // "what should I eat?": lean on your past orders
  if (f.openNow) w.openNow += 0.1
  return normalizeWeights(w)
}

/** Split "two zinger burgers and a pepsi, no onions" into cart items. */
export function extractItems(t) {
  const body = t
    .replace(PATTERNS.correctionLead, ' ')
    .replace(/\b(make (that|it)|change (that|it)( to)?|instead)\b/g, ' ')
  const chunks = body.split(/\s*(?:,|\band\b|\baur\b|\bplus\b|&|\bwith a\b)\s*/).filter(Boolean)
  const items = []
  for (let chunk of chunks) {
    const modifiers = []
    chunk = chunk.replace(/\b(no|without|bina|extra|less|more)\s+([a-z]+)/g, (_, k, w) => {
      modifiers.push(`${k === 'bina' ? 'no' : k} ${toEnglishFood(w)}`)
      return ' '
    })
    chunk = chunk.replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
    if (!chunk) {
      // modifier with no item ("no onions") attaches to the previous item
      if (items.length && modifiers.length) items[items.length - 1].modifiers.push(...modifiers)
      continue
    }
    const toks = chunk.split(' ')
    let quantity = 1
    const q = parseNumberToken(toks[0])
    if (q !== null && toks.length > 1) {
      quantity = q
      toks.shift()
    }
    const name = toks.join(' ').replace(/\b(pieces?|plates?|x)\b/g, '').trim()
    if (!name || parseNumberToken(name) !== null) continue
    items.push({ name: singular(name), quantity, modifiers })
  }
  return items
}

function singular(name) {
  return name
    .split(' ')
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !['fries', 'wings', 'nuggets', 'chips'].includes(w) ? w.slice(0, -1) : w))
    .join(' ')
}

function detectIntent(t, context = {}) {
  if (!t) return { intent: 'unknown', conf: 0.1 }
  if (PATTERNS.stop.test(t)) return { intent: 'stop', conf: 0.9 }
  if (PATTERNS.undo.test(t)) return { intent: 'undo', conf: 0.9 }
  if (PATTERNS.help.test(t)) return { intent: 'help', conf: 0.85 }
  if (PATTERNS.reorder.test(t)) return { intent: 'reorder', conf: 0.85 }
  if (PATTERNS.recommend.test(t)) return { intent: 'search', conf: 0.75 }
  if (PATTERNS.correctionLead.test(t) && (PATTERNS.correctionBody.test(t) || findQuantity(t) !== null) && t.split(' ').length > 1)
    return { intent: 'correction', conf: 0.75 }
  if (/^(make (that|it)|change (that|it))\b/.test(t)) return { intent: 'correction', conf: 0.75 }
  // Roman Urdu "teen kar do" = "make it three" (a number + kar do, and no dish named)
  if (PATTERNS.correctionBody.test(t) && findQuantity(t) !== null && !extractCuisines(t).dish.length && t.split(' ').length <= 5) return { intent: 'correction', conf: 0.7 }
  if (PATTERNS.more.test(t)) return { intent: 'more', conf: 0.8 }
  if (PATTERNS.remove.test(t)) return { intent: 'remove_item', conf: 0.75 }
  if (PATTERNS.checkout.test(t)) return { intent: 'checkout', conf: 0.8 }
  if (PATTERNS.deny.test(t)) return { intent: 'deny', conf: 0.85 }
  if (PATTERNS.confirm.test(t) && t.split(' ').length <= 4) return { intent: 'confirm', conf: context.pendingConfirmation ? 0.9 : 0.6 }

  const hasQty = /^(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|ek|aik|do|teen|char|chaar|panch|paanch)\s+\w/.test(t.replace(PATTERNS.add, '').trim())
  const hasAdd = PATTERNS.add.test(t)
  const hasSearch = PATTERNS.searchCue.test(t) || PATTERNS.spicy.test(t) || PATTERNS.maxPrice.test(t)
  const { dish } = extractCuisines(t)

  if ((hasAdd || hasQty) && !hasSearch) return { intent: 'add_items', conf: hasQty ? 0.75 : 0.6 }
  if (hasSearch || dish.length) return { intent: 'search', conf: dish.length || hasSearch ? 0.7 : 0.5 }
  if (hasAdd) return { intent: 'add_items', conf: 0.5 }
  return { intent: 'unknown', conf: 0.2 }
}

export const rulesAdapter = {
  name: 'rules',

  async parse(text, context = {}) {
    return parseSync(text, context)
  },

  /** Short, honest reasons built from the scorer's breakdown (no LLM). */
  async explain(ranked = []) {
    return ranked.map(explainOne)
  },
}

export function parseSync(text, context = {}) {
  const t = clean(text)
  const { intent, conf } = detectIntent(t, context)
  const filters = extractFilters(t)
  let items = []
  let quantity = null
  if (intent === 'add_items' || intent === 'remove_item') items = extractItems(t.replace(PATTERNS.remove, ' '))
  if (intent === 'correction') {
    quantity = findQuantity(t)
    const named = extractItems(t).filter((i) => !/^(that|it|this|one)$/.test(i.name))
    if (named.length) items = named
  }
  return normalizeParse(
    {
      intent,
      items,
      quantity,
      filters,
      weights: weightsFor(filters, t),
      confidence: conf,
      language: detectLanguage(text),
      raw: String(text || ''),
    },
    { source: 'rules', raw: String(text || '') },
  )
}

export function explainOne(r) {
  if (!r || !r.restaurant) return ''
  const parts = []
  if (r.distanceM != null) parts.push(`${formatDistance(r.distanceM)} away`)
  if (r.restaurant.rating != null) parts.push(`rated ${r.restaurant.rating}`)
  else parts.push('no rating available')
  const cm = r.breakdown?.find((b) => b.factor === 'cuisine')
  if (cm && cm.score === 1) parts.push('matches what you asked for')
  const open = r.breakdown?.find((b) => b.factor === 'openNow')
  if (open && open.score === 1) parts.push('open now')
  else if (r.flags?.includes('hours_unknown')) parts.push("opening hours unknown")
  const hist = r.breakdown?.find((b) => b.factor === 'history')
  if (hist && hist.score > 0) parts.push("you've ordered similar food before")
  return parts.join(', ')
}
