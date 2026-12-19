// A small per-visitor limit so one person on the public link can't use up the free AI quota.
// Kept in memory: on serverless hosting each instance counts separately, so it is a brake,
// not a guarantee. When it triggers, the app falls back to the built-in rules.
export function rateLimit({ max = 60, windowMs = 60_000, now = () => Date.now() } = {}) {
  const hits = new Map()
  return (req, res, next) => {
    const who = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim()
    const t = now()
    if (hits.size > 1000) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k)
    let entry = hits.get(who)
    if (!entry || t - entry.start >= windowMs) hits.set(who, (entry = { start: t, count: 0 }))
    if (++entry.count <= max) return next()
    res.set('Retry-After', String(Math.ceil((entry.start + windowMs - t) / 1000)))
    res.status(429).json({ error: 'too many requests, slow down' })
  }
}
