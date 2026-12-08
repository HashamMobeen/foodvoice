// Shared client for LLM adapters that run through the Express proxy.
// The browser NEVER holds an API key: it posts to /api/llm/<provider>/<op>
// and the server (server/index.js) adds the key and calls the vendor.
import { config } from '../../config.js'
import { normalizeParse } from './contract.js'
import { CUISINE_KEYWORDS } from '../../logic/lexicon.js'
import { formatDistance } from '../../logic/geo.js'

async function post(url, body, timeoutMs) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    if (!res.ok) {
      const err = new Error(`LLM proxy ${res.status}`)
      err.status = res.status // 429 = rate limited, 501 = no key
      err.retryAfter = Number(res.headers?.get?.('retry-after')) || undefined
      throw err
    }
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/** Make sure dish words also search by cuisine tag, whatever the model returned. */
export function enrich(parsed) {
  const cuisine = new Set(parsed.filters.cuisine)
  for (const dish of parsed.filters.dish) for (const tag of CUISINE_KEYWORDS[dish] || CUISINE_KEYWORDS[dish.split(' ').pop()] || []) cuisine.add(tag)
  return { ...parsed, filters: { ...parsed.filters, cuisine: [...cuisine] } }
}

export function createRemoteAdapter(provider) {
  const base = `${config.apiBase}/llm/${provider}`
  return {
    name: provider,
    async parse(text, context = {}) {
      const json = await post(`${base}/parse`, { text, context }, config.llmTimeoutMs)
      if (!json || typeof json.intent !== 'string') throw new Error('bad parse reply')
      const parsed = enrich(normalizeParse(json, { source: provider, raw: text }))
      return { ...parsed, raw: text, meta: json._meta || null }
    },
    async explain(ranked, parsed) {
      const rows = ranked.slice(0, 5).map((r) => ({
        name: r.restaurant.name,
        distance: formatDistance(r.distanceM),
        cuisine: r.restaurant.cuisine,
        price: r.price,
        open: r.open,
        rating: r.restaurant.rating,
        history: (r.breakdown || []).some((b) => b.factor === 'history' && b.score > 0),
      }))
      const json = await post(`${base}/explain`, { ranked: rows, parsed: { raw: parsed?.raw } }, config.llmTimeoutMs)
      if (!Array.isArray(json.reasons)) throw new Error('bad explain reply')
      return json.reasons.map(String)
    },
  }
}
