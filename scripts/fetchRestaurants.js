// One-time data fetch: OpenStreetMap (Overpass) -> clean -> data/restaurants.json
//
// Usage:
//   npm run fetch:data                       # live fetch, default radius from src/config.js (7000 m)
//   npm run fetch:data -- --radius 5000      # different radius
//   npm run fetch:data -- --from-raw         # re-clean the last saved raw file (no network)
//
// Outputs:
//   data/raw/overpass-<date>.json   raw reply (git-ignored)
//   data/restaurants.json           clean list used by the app (committed)
//   data/cleaning-report.json       every drop/merge with a reason (committed, for auditing)

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../src/config.js'
import { fetchOverpass } from '../src/adapters/data/overpass.js'
import { cleanRestaurants } from '../src/logic/cleanRestaurants.js'
import { isValidHours } from '../src/logic/openingHours.js'
import { distanceMeters } from '../src/logic/geo.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(root, 'data')
const rawDir = path.join(dataDir, 'raw')

const args = process.argv.slice(2)
const arg = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const radius = Number(arg('radius')) || config.radiusMeters
const fromRaw = args.includes('--from-raw')
const origin = config.origin

async function main() {
  fs.mkdirSync(rawDir, { recursive: true })
  let raw, endpoint, rawFile

  if (fromRaw) {
    const files = fs.readdirSync(rawDir).filter((f) => f.startsWith('overpass-') && f.endsWith('.json')).sort()
    if (!files.length) throw new Error('No raw file in data/raw/. Run without --from-raw first.')
    rawFile = path.join(rawDir, files[files.length - 1])
    raw = JSON.parse(fs.readFileSync(rawFile, 'utf8'))
    endpoint = '(saved raw file)'
    console.log(`Re-cleaning ${path.relative(root, rawFile)}`)
  } else {
    console.log(`Fetching food places within ${radius} m of ${origin.name} (${origin.lat}, ${origin.lng}) ...`)
    ;({ json: raw, endpoint } = await fetchOverpass(origin, radius, { log: console.log }))
    rawFile = path.join(rawDir, `overpass-${new Date().toISOString().slice(0, 10)}.json`)
    fs.writeFileSync(rawFile, JSON.stringify(raw))
  }

  const exclusions = JSON.parse(fs.readFileSync(path.join(dataDir, 'exclusions.json'), 'utf8')).exclude || {}
  const { restaurants, report } = cleanRestaurants(raw.elements, { origin, radiusMeters: radius, exclusions, isValidHours })

  const meta = {
    source: 'OpenStreetMap via Overpass API',
    attribution: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
    endpoint,
    osmTimestamp: raw.osm3s?.timestamp_osm_base || null,
    fetchedAt: new Date().toISOString(),
    origin,
    radiusMeters: radius,
  }
  fs.writeFileSync(path.join(dataDir, 'restaurants.json'), JSON.stringify(restaurants, null, 1) + '\n')
  fs.writeFileSync(path.join(dataDir, 'cleaning-report.json'), JSON.stringify({ meta, ...report }, null, 2) + '\n')

  // ---- summary for the human sanity check ----
  const count = (pred) => restaurants.filter(pred).length
  const byReason = {}
  for (const d of report.dropped) {
    const k = d.reason.startsWith('manual') ? 'manual review' : d.reason
    byReason[k] = (byReason[k] || 0) + 1
  }
  const bySource = {}
  for (const r of restaurants) bySource[r.cuisineSource] = (bySource[r.cuisineSource] || 0) + 1
  const bands = [1000, 2000, 3000, 5000, radius]
  const dist = bands.map((b) => `≤${b / 1000} km: ${count((r) => distanceMeters(origin, r) <= b)}`)

  console.log('\n===== RESULT =====')
  console.log(`Raw elements: ${report.input}`)
  console.log(`Dropped: ${report.dropped.length}`, byReason)
  console.log(`Merged duplicates: ${report.merged.length}`)
  console.log(`KEPT RESTAURANTS: ${restaurants.length}`)
  console.log(`Cuisine source:`, bySource)
  console.log(`With opening hours: ${count((r) => r.openingHours)} | invalid hours dropped: ${report.invalidHours.length}`)
  console.log(`Halal tagged: ${count((r) => r.halal === true)} | ratings: 0 (OSM has none)`)
  console.log(`Distance bands: ${dist.join(' | ')}`)
  console.log(`\nSaved data/restaurants.json and data/cleaning-report.json`)
}

main().catch((err) => {
  console.error(`\nFetch failed: ${err.message}`)
  process.exit(1)
})
