// OpenStreetMap / Overpass data adapter (approved default source, D2.1).
// Used by the one-time fetch script (scripts/fetchRestaurants.js). The app itself reads
// the saved file through the "static" adapter, so the demo never depends on a live API.
// Data (c) OpenStreetMap contributors, ODbL.

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

export const FOOD_AMENITIES = ['restaurant', 'fast_food', 'cafe', 'food_court', 'ice_cream']

export function buildOverpassQuery({ lat, lng }, radiusMeters) {
  return `[out:json][timeout:120];(nwr["amenity"~"^(${FOOD_AMENITIES.join('|')})$"](around:${radiusMeters},${lat},${lng}););out center tags;`
}

/** Fetch raw Overpass JSON, trying each mirror in turn. Polite: sequential, one query. */
export async function fetchOverpass(origin, radiusMeters, { endpoints = OVERPASS_ENDPOINTS, log = () => {} } = {}) {
  const body = new URLSearchParams({ data: buildOverpassQuery(origin, radiusMeters) })
  let lastErr
  for (const url of endpoints) {
    try {
      log(`Querying ${url} ...`)
      const res = await fetch(url, {
        method: 'POST',
        body,
        headers: { 'User-Agent': 'FoodVoice-student-project/0.1 (HCI coursework)' },
        signal: AbortSignal.timeout(150000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (!Array.isArray(json.elements)) throw new Error('no elements in reply')
      return { json, endpoint: url }
    } catch (err) {
      log(`  failed: ${err.message}`)
      lastErr = err
    }
  }
  throw new Error(`All Overpass endpoints failed (last error: ${lastErr?.message})`)
}

export const overpassData = {
  name: 'overpass',
  async getRestaurants() {
    throw new Error('The app reads saved data via the "static" adapter. Run `npm run fetch:data` to refresh it.')
  },
}
