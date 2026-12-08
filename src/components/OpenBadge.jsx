import { isOpenAt, nextChange } from '../logic/openingHours.js'

const fmt = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Honest open/closed label: "Hours unknown" unless the data says otherwise. */
export default function OpenBadge({ hours, now = new Date() }) {
  const open = isOpenAt(hours, now)
  if (open === null) return <span className="badge-open unknown">Hours unknown</span>
  const next = nextChange(hours, now)
  const sameDay = next && next - now < 24 * 3600 * 1000
  if (open) return <span className="badge-open yes">Open{sameDay ? ` · closes ${fmt(next)}` : ''}</span>
  return <span className="badge-open no">Closed{sameDay ? ` · opens ${fmt(next)}` : ''}</span>
}
