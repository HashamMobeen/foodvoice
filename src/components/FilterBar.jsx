// On-screen filter controls. In Voice-assisted mode they show what the assistant understood
// (and can be adjusted); in Touch-only mode they ARE the way to search.
import { useMemo } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import { config } from '../config.js'

// Heuristic evaluation #7: readable cuisine names instead of raw map-data tags
const CUISINE_LABELS = {
  pakistani: 'Pakistani / desi', bbq: 'BBQ & kebab', fast_food: 'Fast food', coffee_shop: 'Coffee shop', cafe: 'Café',
  tandoor: 'Tandoor (naan)', arab: 'Arabic', afghan: 'Afghan', biryani: 'Biryani', pulao: 'Pulao', paratha: 'Paratha',
  street_food: 'Street food', ice_cream: 'Ice cream',
}
const HIDDEN_ALIASES = new Set(['regional', 'kebab'])
const cuisineLabel = (t) => CUISINE_LABELS[t] || t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, ' ')

const PRICE_OPTIONS = [null, 400, 600, 800, 1000, 1500, 2500]

export default function FilterBar({ touchOnly }) {
  const fv = useFV()
  const c = fv.controls
  const set = (patch) => fv.setControls(patch, 'touch')

  // cuisines that actually exist in the data, most common first
  const cuisines = useMemo(() => {
    const counts = {}
    for (const r of fv.restaurants) for (const t of r.cuisine || []) counts[t] = (counts[t] || 0) + 1
    return Object.entries(counts).filter(([t, n]) => n >= 3 && !HIDDEN_ALIASES.has(t)).sort((a, b) => b[1] - a[1]).map(([t]) => t)
  }, [fv.restaurants])

  const active = []
  if (c.dish.length) active.push(['dish', `Dish: ${c.dish.join(', ')}`, { dish: [], cuisine: [] }])
  else if (c.cuisine.length) active.push(['cuisine', `Cuisine: ${c.cuisine.join(', ')}`, { cuisine: [] }])
  if (c.maxPrice) active.push(['price', `Under PKR ${c.maxPrice}`, { maxPrice: null }])
  if (c.openNow) active.push(['open', 'Open now', { openNow: false }])
  if (c.vegetarian) active.push(['veg', 'Vegetarian', { vegetarian: false }])
  if (c.spicy) active.push(['spicy', 'Spicy', { spicy: false }])
  if (c.maxDistanceKm < config.radiusMeters / 1000) active.push(['dist', `Within ${c.maxDistanceKm} km`, { maxDistanceKm: config.radiusMeters / 1000 }])
  if (c.keyword) active.push(['kw', `Name: ${c.keyword}`, { keyword: '' }])

  return (
    <section className="filters" aria-label="Filters">
      {touchOnly && (
        <div className="field grow">
          <label htmlFor="kw">Search by name or food</label>
          <input
            id="kw"
            type="search"
            value={c.keyword}
            onChange={(e) => fv.setControls({ keyword: e.target.value }, 'touch', false)}
            onBlur={(e) => e.target.value && fv.setControls({ keyword: e.target.value }, 'touch')}
            placeholder="e.g. biryani, KFC"
          />
        </div>
      )}
      <div className="field">
        <label htmlFor="cuisine">Cuisine</label>
        <select
          id="cuisine"
          value={c.dish.length ? '' : c.cuisine[0] || ''}
          onChange={(e) => set({ cuisine: e.target.value ? [e.target.value] : [], dish: [] })}
        >
          <option value="">Any</option>
          {cuisines.map((t) => <option key={t} value={t}>{cuisineLabel(t)}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="dist">Within {c.maxDistanceKm} km</label>
        <input id="dist" type="range" min="0.5" max={config.radiusMeters / 1000} step="0.5" value={c.maxDistanceKm} onChange={(e) => set({ maxDistanceKm: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label htmlFor="price">Budget (main dish)</label>
        <select id="price" value={c.maxPrice ?? ''} onChange={(e) => set({ maxPrice: e.target.value ? Number(e.target.value) : null })}>
          {PRICE_OPTIONS.map((p) => <option key={p ?? 'any'} value={p ?? ''}>{p ? `Under PKR ${p}` : 'Any price'}</option>)}
        </select>
      </div>
      <div className="field checks">
        <label><input type="checkbox" checked={c.openNow} onChange={(e) => set({ openNow: e.target.checked })} /> Open now</label>
        <label><input type="checkbox" checked={c.vegetarian} onChange={(e) => set({ vegetarian: e.target.checked })} /> Vegetarian</label>
        <label><input type="checkbox" checked={c.spicy} onChange={(e) => set({ spicy: e.target.checked })} /> Spicy</label>
      </div>
      {/* Iteration 1 (heuristic evaluation #2, #6): the rating control moves under "More"
          because the map data has no ratings, so it never changes the results. */}
      <details className="more-filters">
        <summary>More{c.minRating ? ' (1)' : ''}</summary>
        <div className="field">
          <label htmlFor="rating">Minimum rating</label>
          <select id="rating" value={c.minRating ?? ''} onChange={(e) => set({ minRating: e.target.value ? Number(e.target.value) : null })} aria-describedby="rating-note">
            <option value="">Any</option>
            {[3, 3.5, 4, 4.5].map((r) => <option key={r} value={r}>{r}+</option>)}
          </select>
          <small id="rating-note">No ratings in the map data, so this won’t remove places.</small>
        </div>
      </details>

      {active.length > 0 && (
        <div className="active-filters" role="group" aria-label="Active filters">
          {active.map(([k, label, clear]) => (
            <button key={k} type="button" className="chip-x" onClick={() => set(clear)} aria-label={`Remove filter: ${label}`}>
              {label} <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" className="link" onClick={fv.resetSearch}>Clear all</button>
        </div>
      )}
    </section>
  )
}
