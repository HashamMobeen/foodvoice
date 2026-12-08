// Opening-hours helper built on the `opening_hours` library (parses OSM syntax,
// e.g. "Mo-Su 12:00-24:00; Fr 14:00-24:00"). Returns null when hours are unknown:
// the app never claims a place is open unless the data says so.
import OpeningHours from 'opening_hours'

const cache = new Map()

function parse(hours) {
  if (!hours) return null
  if (cache.has(hours)) return cache.get(hours)
  let oh
  try {
    // Pakistan location so public-holiday rules (if any) resolve sensibly
    oh = new OpeningHours(hours, { lat: 33.64, lon: 72.99, address: { country_code: 'pk', state: '' } }, { mode: 0 })
  } catch {
    oh = null
  }
  cache.set(hours, oh)
  return oh
}

export const isValidHours = (hours) => parse(hours) !== null

/** true = open, false = closed, null = unknown / unparseable */
export function isOpenAt(hours, date = new Date()) {
  const oh = parse(hours)
  if (!oh) return null
  try {
    if (oh.getUnknown(date)) return null
    return oh.getState(date)
  } catch {
    return null
  }
}

/** Next time the state flips (Date) or null. Used for "closes at 11 pm" labels. */
export function nextChange(hours, date = new Date()) {
  const oh = parse(hours)
  if (!oh) return null
  try {
    return oh.getNextChange(date) || null
  } catch {
    return null
  }
}

/** Convenience for the ranker: isOpen(restaurant, now) */
export const isRestaurantOpen = (r, now) => isOpenAt(r.openingHours, now)
