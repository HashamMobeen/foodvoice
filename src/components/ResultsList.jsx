import { useFV } from '../hooks/useFoodVoice.js'
import { config } from '../config.js'
import RestaurantCard from './RestaurantCard.jsx'
import { describeFilters } from '../logic/replies.js'
import { logger } from '../logic/logger.js'

export default function ResultsList() {
  const fv = useFV()
  const { results, total, excluded } = fv.ranked
  const visible = results.slice(0, fv.shown)
  const c = fv.controls

  if (!total) {
    // graceful empty state: offer concrete ways to widen the search
    const widen = []
    if (c.openNow) widen.push(['Include places that may be closed', { openNow: false }])
    if (c.maxPrice) widen.push([`Raise budget to PKR ${c.maxPrice + 500}`, { maxPrice: c.maxPrice + 500 }])
    if (c.maxDistanceKm < config.radiusMeters / 1000) widen.push([`Search up to ${config.radiusMeters / 1000} km`, { maxDistanceKm: config.radiusMeters / 1000 }])
    if (c.cuisine.length || c.dish.length) widen.push(['Any cuisine', { cuisine: [], dish: [] }])
    if (c.keyword) widen.push(['Clear the name search', { keyword: '' }])
    if (c.vegetarian) widen.push(['Remove vegetarian filter', { vegetarian: false }])
    if (c.spicy) widen.push(['Include places without spicy dishes', { spicy: false }])
    return (
      <section className="results empty" aria-labelledby="results-h">
        <h2 id="results-h">No places match{fv.parsed ? ` “${describeFilters(fv.parsed.filters) || fv.parsed.raw}”` : ''}</h2>
        <p>
          Nothing within {c.maxDistanceKm} km fits all of these filters
          {excluded?.closed ? ` (${excluded.closed} were closed)` : ''}
          {excluded?.budget ? ` (${excluded.budget} were over budget)` : ''}. Try widening the search:
        </p>
        <div className="widen">
          {widen.map(([label, patch]) => (
            <button key={label} type="button" onClick={() => fv.setControls(patch)}>{label}</button>
          ))}
          <button type="button" className="link" onClick={fv.resetSearch}>Start over</button>
        </div>
      </section>
    )
  }

  return (
    <section className="results" aria-labelledby="results-h">
      <h2 id="results-h" aria-live="polite">
        <span className="count">{Math.min(fv.shown, total)} of {total}</span> places
        <span className="sort-note">{fv.settings.sortBy === 'distance' ? 'sorted by distance' : fv.parsed ? 'best matches first' : 'recommended for you'}</span>
      </h2>
      {/* heuristic evaluation #8: said once here instead of on every card */}
      <p className="data-note">
        Opening hours are known for {results.filter((x) => x.restaurant.openingHours).length} of these {total} places; the others show no hours.
        Ratings aren't available in the map data.
      </p>
      <ol className="cards">
        {visible.map((res, i) => (
          <li key={res.restaurant.id}>
            <RestaurantCard result={res} rank={i + 1} showScore={fv.settings.sortBy === 'ai'} />
          </li>
        ))}
      </ol>
      {fv.shown < total && (
        <button
          type="button"
          className="more"
          onClick={() => {
            fv.setShown(fv.shown + config.pageSize)
            logger.event('show_more', { inputMode: 'touch' })
          }}
        >
          Show more ({total - fv.shown} more)
        </button>
      )}
    </section>
  )
}
