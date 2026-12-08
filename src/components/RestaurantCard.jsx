import { useFV } from '../hooks/useFoodVoice.js'
import { formatDistance } from '../logic/geo.js'
import { menuStore } from '../logic/menuGenerator.js'
import { explainOne } from '../adapters/llm/rules.js'
import OpenBadge from './OpenBadge.jsx'
import WhyThis from './WhyThis.jsx'
import { logger } from '../logic/logger.js'

export default function RestaurantCard({ result, rank, showScore }) {
  const fv = useFV()
  const r = result.restaurant
  const price = menuStore.priceOf(r)
  const deals = menuStore.dealsOf(r)
  const cuisines = (r.cuisine || []).slice(0, 3).map((c) => c.replace(/_/g, ' '))
  return (
    <article className="card" aria-labelledby={`r-${r.id}`}>
      <div className="card-head">
        <span className="rank" aria-label={`Number ${rank}`}>{rank}</span>
        <h3 id={`r-${r.id}`}>
          <a
            href={`#/r/${r.id}`}
            onClick={() => logger.event('open_restaurant', { inputMode: 'touch', detail: `${r.id} rank=${rank}` })}
          >
            {r.name}
          </a>
          {r.nameAlt && <span className="alt" lang="ur" dir="auto"> · {r.nameAlt}</span>}
        </h3>
      </div>
      <p className="meta">
        <span>{formatDistance(result.distanceM)}</span>
        <span>{cuisines.length ? cuisines.join(', ') : 'Cuisine unknown'}{r.cuisine?.length > 3 ? ` +${r.cuisine.length - 3}` : ''}</span>
        <span title="Typical main dish (simulated price)">~PKR {price}</span>
        <OpenBadge hours={r.openingHours} />
        {r.rating != null ? <span>★ {r.rating}</span> : <span className="muted">No rating</span>}
      </p>
      {fv.settings.mode === 'voice' && fv.parsed && (
        <p className="reason">
          {fv.aiReasons[r.id] ? (
            <>
              {fv.aiReasons[r.id].text} <span className="ai-tag" title="Written by the AI from the facts shown on this card">AI summary</span>
            </>
          ) : (
            explainOne(result)
          )}
        </p>
      )}
      {deals.length > 0 && <p className="deal">Deal: {deals[0].label}</p>}
      {showScore && <WhyThis result={result} rank={rank} />}
    </article>
  )
}
