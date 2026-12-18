// "Why this place?" by voice or text: the spoken twin of the "Why this?" button (pilot, task T4).
// Speech recognition often writes "why" as "Y", so that is accepted before a result name too.
export const WHY_RE = /^\s*(?:and\s+|so\s+)?(?:why\b|y\s+(?=\S)|yeh?\s+kyun\b|kyun?\b)/i

const FACTORS = {
  distance: 'how close it is',
  price: 'its prices',
  cuisine: 'how well it matches what you asked for',
  openNow: 'it being open now',
  history: 'your past orders',
  rating: 'its rating',
}

const clean = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '')

/** Which result the question is about: the one named, else the open restaurant, else number 1. */
export function whyTarget(text, results = [], current = null) {
  const t = clean(text)
  const named = results.find((r) => {
    const n = clean(r.restaurant.name)
    return n.length > 2 && t.includes(n)
  })
  if (named) return named
  if (current) return results.find((r) => r.restaurant.id === current.id) || null
  return results[0] || null
}

export function whyReply(result, rank, distanceText) {
  const top = [...(result.breakdown || [])]
    .filter((b) => b.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 2)
    .map((b) => FACTORS[b.factor] || b.factor)
  const flags = result.flags || []
  const caveats = []
  if (flags.includes('hours_unknown')) caveats.push("I don't know its opening hours")
  if (flags.includes('rating_unknown')) caveats.push('it has no rating in the map data')
  return `${result.restaurant.name} is number ${rank} for this search, ${distanceText} away. It scores ${Math.round(result.score * 100)} out of 100, mostly because of ${top.join(' and ') || 'the basic factors'}.${caveats.length ? ` Note that ${caveats.join(' and ')}.` : ''} Menu prices are simulated.`
}
