// Assistant wording, kept in one file so it can be iterated after usability testing.
// Short sentences: they are read aloud. Honest when unsure.
import { formatDistance } from './geo.js'

const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth']

export function resultsSummary(results, { from = 0, n = 3, total = results.length, filtersText = '' } = {}) {
  if (!total) return `I couldn't find any places${filtersText ? ` for ${filtersText}` : ''}. Try removing a filter or searching wider.`
  const slice = results.slice(from, from + n)
  if (!slice.length) return "That's all the places I found."
  const intro = from === 0 ? `I found ${total} place${total === 1 ? '' : 's'}${filtersText ? ` for ${filtersText}` : ''}.` : 'Here are more.'
  const list = slice.map((r, i) => `${from + i + 1}: ${r.restaurant.name}, ${formatDistance(r.distanceM)}`).join('. ')
  const more = from + n < total ? ' Want more, or say a number to open one?' : ' Say a number to open one.'
  return `${intro} ${list}.${more}`
}

export function describeFilters(f = {}) {
  const parts = []
  if (f.spicy) parts.push('spicy')
  if (f.priceLevel === 'low') parts.push('cheap')
  if (f.dish?.length) parts.push(f.dish.join(' and '))
  else if (f.cuisine?.length) parts.push(f.cuisine.slice(0, 2).join(' and '))
  if (f.maxPrice) parts.push(`under ${f.maxPrice} rupees`)
  if (f.vegetarian) parts.push('vegetarian')
  if (f.openNow) parts.push('open now')
  if (f.nearMe) parts.push('near you')
  if (f.maxDistanceKm) parts.push(`within ${f.maxDistanceKm} km`)
  return parts.join(', ')
}

export const HELP_TEXT =
  "You can say things like: cheap spicy biryani open now. Pizza near me. Open number two. Add two zinger burgers and a Pepsi. Make that three. Remove the fries. Undo. Checkout. Say stop to interrupt me."

export const ordinalWord = (n) => ORD[n] || `number ${n}`

export const notUnderstood = (text) =>
  `Sorry, I'm not sure what you meant${text ? ` by "${text}"` : ''}. Try "cheap biryani near me" or "add two zinger burgers".`
