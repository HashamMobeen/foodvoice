// Turns raw Overpass elements into the clean Restaurant list saved at data/restaurants.json.
// Pure function (no I/O) so it is unit-testable. Every drop/merge is recorded in a report
// so the student can audit it. Nothing is invented: unknown fields stay null/empty.

import { distanceMeters } from './geo.js'

// ---- drop rules (non-restaurants) ----
// kiosk / vendor / stall words (Urdu "khoka/khokha" = kiosk)
const KIOSK = /\b(kh?okh?a|kiosk|vendor|stall|tuck shop|cabin)\b|\(vendor\)/i
// shops that aren't somewhere you order a meal
const SHOP = /\b(milk shop|dairy|meat shop|beef shop|mutton|butcher|general store|super ?market|mart|grocery|fruit & juice shop|fruit shop|\bstore\b)/i
// names that are just a generic label, not a business name
const GENERIC = /^(food stalls?|tea ?house|restaurant|cafe|café|food)$/i
const NON_FOOD_SHOP_TAGS = new Set(['supermarket', 'convenience', 'butcher', 'dairy', 'general', 'grocery'])

// ---- cuisine inference from name (only when OSM has no cuisine tag) ----
// Order matters only for readability; all matches are collected.
const NAME_CUISINE = [
  [/shinwari|shenwari|shanwari/i, ['afghan', 'bbq']],
  [/afghan|kabli|kabul|balochi|bolan|neemroz/i, ['afghan']],
  [/tikka|kabab|kebab|kababish|bbq|barbe?cue|grill|sajji|saji|chapli/i, ['bbq']],
  [/biryani/i, ['biryani', 'pakistani']],
  [/pulao|palao|plau|murgh/i, ['pulao', 'pakistani']],
  [/nihari|haleem|daal|karahi|dhabb?a|desi|lahore|punjab|hotel\b/i, ['pakistani']],
  [/naan|tandoor/i, ['tandoor', 'pakistani']],
  [/paratha/i, ['paratha', 'breakfast']],
  [/broast|chicken|wings|kfc|chick\b|crispy|crunch/i, ['chicken']],
  [/burger|burgiro|sliders|mcdonald|ranchers|bhallu/i, ['burger']],
  [/pizz|cheezious|domino|pappasallis|italian oven/i, ['pizza']],
  [/chinese|hakka|ha pi/i, ['chinese']],
  [/shawarma|shwarma/i, ['shawarma']],
  [/fish|cod\b/i, ['seafood']],
  [/chips|potato|optp/i, ['fries', 'fast_food']],
  [/samosa|chaat|chatkhara|chatpata/i, ['street_food']],
  [/sweets|baklava|cakes?|bakers|bakery|candy|nutella|gelato|ice ?cream|frutti|donut|crusteez/i, ['dessert']],
  [/coffee|gloria jean|amazon/i, ['coffee_shop']],
  [/\btea\b|chai|quetta/i, ['tea']],
  [/juice|gannay/i, ['juice']],
  [/subway|sandwich/i, ['sandwich']],
  [/pasta|italian/i, ['italian']],
  [/leb[ae]n[ae]se|syrian|arab|inaab/i, ['arab']],
  [/soup/i, ['soup']],
  [/savour/i, ['pulao', 'pakistani']],
]

// OSM cuisine value normalisation
const CUISINE_ALIASES = {
  regional: ['pakistani', 'regional'],
  local: ['pakistani'],
  italian_pizza: ['pizza', 'italian'],
  daal_chawal: ['pakistani'],
  barbecue: ['bbq'],
  kebab: ['bbq', 'kebab'],
  frozen_yogurt: ['dessert'],
  ice_cream: ['dessert'],
  donut: ['dessert'],
  zinger: ['burger', 'chicken'],
  broast: ['chicken'],
  roast: ['chicken'],
}
const AMENITY_FALLBACK = { cafe: ['cafe'], fast_food: ['fast_food'], ice_cream: ['dessert'] }

const isLatin = (s) => /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u.test(s)

export function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(resturant|resturent|restaurent|restraunt)\b/g, 'restaurant')
    .replace(/\b(the|restaurant|cafe|hotel|and|&|foods?|branch|islamabad|g-?1[0-3]|f-?1[01]|h-?1[0-3]|i-?\d+)\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function displayName(tags) {
  const name = (tags.name || '').trim()
  const en = (tags['name:en'] || '').trim()
  if (name && isLatin(name)) return { name, nameAlt: en && en !== name ? en : null }
  if (en) return { name: en, nameAlt: name || null } // e.g. "KFC" with Urdu original kept
  return { name, nameAlt: null }
}

function cuisineFor(tags, name, nameAlt) {
  if (tags.cuisine) {
    const out = new Set()
    for (const raw of tags.cuisine.split(';')) {
      const c = raw.trim().toLowerCase()
      if (!c) continue
      ;(CUISINE_ALIASES[c] || [c]).forEach((x) => out.add(x))
    }
    return { cuisine: [...out], cuisineSource: 'osm' }
  }
  const hay = `${name} ${nameAlt || ''}`
  const out = new Set()
  for (const [re, tagsOut] of NAME_CUISINE) if (re.test(hay)) tagsOut.forEach((c) => out.add(c))
  if (out.size) return { cuisine: [...out], cuisineSource: 'inferred-name' }
  if (AMENITY_FALLBACK[tags.amenity]) return { cuisine: [...AMENITY_FALLBACK[tags.amenity]], cuisineSource: 'inferred-amenity' }
  return { cuisine: [], cuisineSource: 'unknown' }
}

function halalFor(tags) {
  const v = tags['diet:halal']
  if (v === 'yes' || v === 'only') return true
  if (v === 'no') return false
  return null // unknown (do not assume)
}

function address(tags) {
  const parts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city:en'] || tags['addr:city']]
  const s = parts.filter(Boolean).join(', ')
  return s || null
}

const richness = (r) => Object.values(r).filter((v) => v !== null && v !== '' && !(Array.isArray(v) && !v.length)).length

/**
 * @param elements raw Overpass elements
 * @param opts { origin, radiusMeters, exclusions: {id: reason}, isValidHours(str) => bool, dedupeMeters }
 * @returns { restaurants, report }
 */
export function cleanRestaurants(elements, opts = {}) {
  const { origin, radiusMeters = Infinity, exclusions = {}, isValidHours = () => true, dedupeMeters = 200 } = opts
  const report = { input: elements.length, dropped: [], merged: [], invalidHours: [], kept: 0 }
  const drop = (el, reason) => report.dropped.push({ osm: `${el.type}/${el.id}`, name: el.tags?.name || el.tags?.['name:en'] || null, reason })

  const candidates = []
  for (const el of elements) {
    const tags = el.tags || {}
    const osm = `${el.type}/${el.id}`
    const lat = el.lat ?? el.center?.lat
    const lng = el.lon ?? el.center?.lon
    const { name, nameAlt } = displayName(tags)

    if (lat == null || lng == null) { drop(el, 'no coordinates'); continue }
    if (!name) { drop(el, 'no name'); continue }
    if (GENERIC.test(name)) { drop(el, 'generic label, not a business name'); continue }
    if (exclusions[osm]) { drop(el, `manual: ${exclusions[osm]}`); continue }
    if (tags.shop && NON_FOOD_SHOP_TAGS.has(tags.shop)) { drop(el, `shop=${tags.shop}`); continue }
    if (KIOSK.test(name)) { drop(el, 'kiosk/vendor/stall'); continue }
    if (SHOP.test(name)) { drop(el, 'shop, not a restaurant'); continue }
    if (origin && distanceMeters(origin, { lat, lng }) > radiusMeters) { drop(el, 'outside radius'); continue }

    let openingHours = tags.opening_hours?.trim() || null
    if (openingHours && !isValidHours(openingHours)) {
      report.invalidHours.push({ osm, name, value: openingHours })
      openingHours = null
    }

    candidates.push({
      id: `osm-${el.type}-${el.id}`,
      name,
      nameAlt,
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      ...cuisineFor(tags, name, nameAlt),
      openingHours,
      rating: null, // OSM has no ratings; never invented
      amenity: tags.amenity,
      address: address(tags),
      phone: tags.phone || tags['contact:phone'] || null,
      website: tags.website || tags['contact:website'] || null,
      halal: halalFor(tags),
      brand: tags.brand || null,
      source: 'osm',
      osm,
    })
  }

  // ---- dedupe: same normalised name within dedupeMeters = same place (e.g. node + building way) ----
  // Chain branches far apart (Cheezious in two sectors) are kept as separate restaurants.
  const kept = []
  for (const c of candidates) {
    const key = normalizeName(c.name) || c.name.toLowerCase()
    const altKey = c.nameAlt ? normalizeName(c.nameAlt) : null
    const dup = kept.find((k) => {
      const kKey = normalizeName(k.name) || k.name.toLowerCase()
      const sameName = kKey === key || (altKey && kKey === altKey) || (k.nameAlt && normalizeName(k.nameAlt) === key)
      return sameName && distanceMeters(k, c) <= dedupeMeters
    })
    if (!dup) { kept.push(c); continue }
    const winner = richness(c) > richness(dup) ? c : dup
    const loser = winner === c ? dup : c
    // merge: keep any field the winner lacks
    for (const [k, v] of Object.entries(loser)) if ((winner[k] == null || (Array.isArray(winner[k]) && !winner[k].length)) && v != null) winner[k] = v
    if (winner === c) kept[kept.indexOf(dup)] = c
    report.merged.push({ kept: winner.name, keptOsm: winner.osm, removed: loser.name, removedOsm: loser.osm, metersApart: Math.round(distanceMeters(c, dup)) })
  }

  kept.sort((a, b) => a.name.localeCompare(b.name))
  report.kept = kept.length
  return { restaurants: kept, report }
}
