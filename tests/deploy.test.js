// The hosted (Vercel) entry point and its request limit. No real AI calls are made.
import { describe, it, expect } from 'vitest'
import handler from '../api/index.js'
import { rateLimit } from '../server/rateLimit.js'

const run = (limit, ip) => {
  const out = { passed: false, status: null }
  const res = { set: () => res, status: (s) => ((out.status = s), res), json: () => res }
  limit({ headers: { 'x-forwarded-for': ip }, socket: {} }, res, () => (out.passed = true))
  return out
}

describe('request limit', () => {
  it('blocks after the maximum, per visitor, and recovers after the window', () => {
    let t = 0
    const limit = rateLimit({ max: 2, windowMs: 1000, now: () => t })
    expect(run(limit, 'a').passed).toBe(true)
    expect(run(limit, 'a').passed).toBe(true)
    expect(run(limit, 'a').status).toBe(429)
    expect(run(limit, 'b').passed).toBe(true)
    t = 1000
    expect(run(limit, 'a').passed).toBe(true)
  })
})

describe('hosted entry point', () => {
  it('serves the health check and rejects unknown providers, keeping the original path', async () => {
    const server = handler.listen(0)
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const health = await (await fetch(`${base}/api/health`)).json()
      expect(health.ok).toBe(true)
      const bad = await fetch(`${base}/api/llm/nobody/parse`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"hi"}' })
      expect(bad.status).toBe(404)
    } finally {
      server.close()
    }
  })
})
