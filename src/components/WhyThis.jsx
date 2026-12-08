// "Why this?": the score breakdown from the deterministic ranker, in plain words.
import { useId, useState } from 'react'
import { logger } from '../logic/logger.js'

const LABELS = {
  distance: 'Distance',
  rating: 'Rating',
  price: 'Price fit',
  cuisine: 'Matches your request',
  openNow: 'Open now',
  history: 'Your past orders',
}
const NOTES = {
  cuisine: (s, flags) => (flags.includes('no_spicy') ? 'no spicy dishes on its sample menu' : flags.includes('has_spicy') ? 'has spicy dishes' : null),
  rating: (s, flags) => (flags.includes('rating_unknown') ? 'no rating available (counted as neutral)' : null),
  openNow: (s, flags) => (flags.includes('hours_unknown') ? 'opening hours unknown (neutral)' : s === 1 ? 'open now' : 'closed now'),
  history: (s) => (s > 0 ? 'similar to what you ordered before' : 'no similar past orders'),
}

export default function WhyThis({ result, rank }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="why">
      <button
        type="button"
        className="link"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open)
          if (!open) logger.event('why_open', { inputMode: 'touch', detail: result.restaurant.id })
        }}
      >
        Why this?
      </button>
      {open && (
        <div id={id} className="why-panel">
          <p>
            Ranked #{rank} with a score of {Math.round(result.score * 100)}/100. Each factor is scored 0–100 and weighted by what you asked for:
          </p>
          <table>
            <thead>
              <tr><th scope="col">Factor</th><th scope="col">Score</th><th scope="col">Weight</th><th scope="col">Adds</th></tr>
            </thead>
            <tbody>
              {result.breakdown.map((b) => (
                <tr key={b.factor}>
                  <th scope="row">
                    {LABELS[b.factor]}
                    {NOTES[b.factor]?.(b.score, result.flags) && <small> ({NOTES[b.factor](b.score, result.flags)})</small>}
                  </th>
                  <td>{Math.round(b.score * 100)}</td>
                  <td>{Math.round(b.weight * 100)}%</td>
                  <td>
                    <span className="bar" style={{ width: `${Math.round(b.contribution * 200)}px` }} aria-hidden="true" />
                    {Math.round(b.contribution * 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">Menu prices are simulated. Distance is straight-line, not road distance.</p>
        </div>
      )}
    </div>
  )
}
