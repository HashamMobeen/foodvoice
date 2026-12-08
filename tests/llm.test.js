// LLM proxy, providers and fallback chain. fetch is FAKED: no real API calls, no keys.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { groq, gemini, ProviderError } from '../server/llm/providers.js'
import { PARSE_SCHEMA, buildParseUser } from '../server/llm/prompt.js'
import { app } from '../server/index.js'
import { createChain, isLocalCommand } from '../src/adapters/llm/index.js'
import { enrich } from '../src/adapters/llm/remote.js'
import { normalizeParse } from '../src/adapters/llm/contract.js'
import { rulesAdapter } from '../src/adapters/llm/rules.js'
import { decide } from '../src/logic/dialogueManager.js'
import { emptyCart } from '../src/logic/cart.js'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  delete process.env.GROQ_API_KEY
  delete process.env.GEMINI_API_KEY
})

const reply = (body, status = 200, headers = {}) => ({
  ok: status < 400,
  status,
  headers: new Headers(headers),
  json: async () => body,
  text: async () => JSON.stringify(body),
})
const modelJson = { intent: 'search', items: [] }
const request = { system: 's', user: 'u', schema: PARSE_SCHEMA, name: 'food_request' }

describe('strict schema', () => {
  it('requires every property and forbids extras, at every level', () => {
    const walk = (node) => {
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false)
        expect(node.required.sort()).toEqual(Object.keys(node.properties).sort())
        Object.values(node.properties).forEach(walk)
      }
      if (node.type === 'array') walk(node.items)
    }
    walk(PARSE_SCHEMA)
  })
  it('keeps the context small and size-limited', () => {
    const user = buildParseUser('x'.repeat(2000), { menuItems: Array(50).fill('dish'), cart: Array(30).fill({ name: 'a', qty: 1 }) })
    expect(user.length).toBeLessThan(1200)
  })
})

describe('providers', () => {
  it('groq: strict json_schema request and reply parsing', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    globalThis.fetch = vi.fn(async () => reply({ choices: [{ message: { content: JSON.stringify(modelJson) } }], usage: { total_tokens: 42 } }))
    const out = await groq.complete(request)
    const [url, init] = globalThis.fetch.mock.calls[0]
    const body = JSON.parse(init.body)
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(init.headers.Authorization).toBe('Bearer test-key')
    expect(body.response_format.json_schema.strict).toBe(true)
    expect(body.include_reasoning).toBe(false)
    expect(body.model).toBe('openai/gpt-oss-120b')
    expect(out).toMatchObject({ json: modelJson, tokens: 42, model: 'openai/gpt-oss-120b' })
  })

  it('groq: falls back from 120b to 20b on a rate limit, then skips 120b for a while', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    let t = 1_000_000
    const now = () => t
    globalThis.fetch = vi.fn(async (_url, init) =>
      JSON.parse(init.body).model === 'openai/gpt-oss-120b'
        ? reply({ error: 'rate' }, 429, { 'retry-after': '30' })
        : reply({ choices: [{ message: { content: JSON.stringify(modelJson) } }] }),
    )
    expect((await groq.complete(request, { now })).model).toBe('openai/gpt-oss-20b')
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
    await groq.complete(request, { now }) // 120b still cooling down: only 20b is called
    expect(globalThis.fetch).toHaveBeenCalledTimes(3)
    t += 31_000
    await groq.complete(request, { now }) // cooldown over: 120b tried again
    expect(globalThis.fetch).toHaveBeenCalledTimes(5)
  })

  it('groq: a bad key fails at once (the other model would fail too)', async () => {
    process.env.GROQ_API_KEY = 'bad'
    globalThis.fetch = vi.fn(async () => reply({ error: 'invalid key' }, 401))
    await expect(groq.complete(request, { now: () => 5e9 })).rejects.toMatchObject({ status: 401 })
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })

  it('gemini: interactions request (not stored) and reply parsing', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    globalThis.fetch = vi.fn(async () =>
      reply({ steps: [{ type: 'thought', content: [] }, { type: 'model_output', content: [{ type: 'text', text: JSON.stringify(modelJson) }] }], usage: { total_tokens: 50 } }),
    )
    const out = await gemini.complete(request)
    const [url, init] = globalThis.fetch.mock.calls[0]
    expect(url).toContain('/v1beta/interactions')
    expect(JSON.parse(init.body)).toMatchObject({ store: false, response_format: { mime_type: 'application/json' } })
    expect(out.json).toEqual(modelJson)
  })

  it('groq: retries once when strict mode rejects its own output', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    let n = 0
    globalThis.fetch = vi.fn(async () =>
      ++n === 1
        ? reply({ error: { message: 'Generated JSON does not match the expected schema.' } }, 400)
        : reply({ choices: [{ message: { content: JSON.stringify(modelJson) } }] }),
    )
    expect((await groq.complete(request)).json).toEqual(modelJson)
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
  })

  it('passes rate limits through and rejects non-JSON replies', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    globalThis.fetch = vi.fn(async () => reply({ error: 'slow down' }, 429, { 'retry-after': '12' }))
    await expect(groq.complete(request)).rejects.toMatchObject({ status: 429, retryAfter: 12 })
    globalThis.fetch = vi.fn(async () => reply({ choices: [{ message: { content: 'not json' } }] }))
    await expect(groq.complete(request)).rejects.toBeInstanceOf(ProviderError)
  })
})

describe('proxy routes', () => {
  async function call(path, body) {
    const server = app.listen(0, '127.0.0.1')
    await new Promise((r) => server.once('listening', r))
    const res = await realFetch(`http://127.0.0.1:${server.address().port}${path}`, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const json = await res.json()
    server.close()
    return { status: res.status, json }
  }
  it('answers 501 without a key and never returns key values', async () => {
    expect((await call('/api/llm/groq/parse', { text: 'hi' })).status).toBe(501)
    process.env.GROQ_API_KEY = 'secret-value'
    const health = await call('/api/health')
    expect(health.json.keys.groq).toBe(true)
    expect(JSON.stringify(health.json)).not.toContain('secret-value')
  })
  it('rejects oversized text and unknown providers', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    expect((await call('/api/llm/groq/parse', { text: 'x'.repeat(501) })).status).toBe(400)
    expect((await call('/api/llm/constructor/parse', { text: 'hi' })).status).toBe(404)
  })
})

describe('fallback chain', () => {
  const failing = (name, status) => ({ name, parse: vi.fn(async () => { throw Object.assign(new Error('x'), { status }) }), explain: async () => [] })
  const working = (name) => ({ name, parse: vi.fn(async () => normalizeParse({ intent: 'search' }, { source: name })), explain: async () => [] })

  it('tries primary, then backup, then rules', async () => {
    const a = failing('groq', 500)
    const b = working('gemini')
    const out = await createChain([a, b, rulesAdapter]).parse('cheap pizza')
    expect(out).toMatchObject({ source: 'gemini', fellBack: true })
    const all = await createChain([failing('groq'), failing('gemini'), rulesAdapter]).parse('cheap pizza')
    expect(all).toMatchObject({ source: 'rules', fellBack: true })
  })

  it('skips a rate-limited provider until its cooldown ends', async () => {
    let t = 0
    const a = failing('groq', 429)
    const chain = createChain([a, working('gemini'), rulesAdapter], { now: () => t })
    await chain.parse('one')
    await chain.parse('two')
    expect(a.parse).toHaveBeenCalledTimes(1)
    t = 61000
    await chain.parse('three')
    expect(a.parse).toHaveBeenCalledTimes(2)
  })

  it('waits 10 minutes before retrying a provider that refused the account', async () => {
    let t = 0
    const a = failing('gemini', 503)
    const chain = createChain([a, rulesAdapter], { now: () => t })
    await chain.parse('one')
    t = 9 * 60 * 1000
    await chain.parse('two')
    expect(a.parse).toHaveBeenCalledTimes(1)
  })

  it('handles short commands on the device', () => {
    for (const s of ['yes', 'no', 'stop', 'undo', 'more', 'help', 'open number 2', 'the first one']) expect(isLocalCommand(s), s).toBe(true)
    for (const s of ['no, make that three', 'cheap biryani', 'add one zinger burger', 'checkout']) expect(isLocalCommand(s), s).toBe(false)
  })

  it('adds cuisine tags for dish words returned by a model', () => {
    const p = enrich(normalizeParse({ intent: 'search', filters: { dish: ['zinger burger'] } }))
    expect(p.filters.cuisine).toContain('burger')
  })

  it('does not let an all-zero weight reply break ranking', () => {
    const p = normalizeParse({ weights: { distance: 0, rating: 0, price: 0, cuisine: 0, openNow: 0, history: 0 } })
    expect(Object.values(p.weights).reduce((x, y) => x + y)).toBeGreaterThan(0.9)
  })
})

describe('dialogue: missing slot and better restaurant', () => {
  const burger = { id: 'b', name: 'Test Burger Place' }
  const biryani = { id: 'r', name: 'Test Biryani Place' }
  const menus = {
    b: { items: [{ id: 'z', name: 'Zinger burger', category: 'main', price: 500 }] },
    r: { items: [{ id: 'c', name: 'Chicken biryani', category: 'main', price: 400 }] },
  }
  const ctx = (over) => ({ restaurant: null, cart: emptyCart(), results: [{ restaurant: biryani }, { restaurant: burger }], getMenu: (r) => menus[r.id], pending: null, cartSummary: {}, ...over })

  it('asks what to add, then uses the answer', async () => {
    const ask = decide(normalizeParse({ intent: 'add_items' }, { raw: 'add something' }), ctx())
    const pending = ask.actions[0].pending
    expect(pending.kind).toBe('slot_item')
    const answer = decide(await rulesAdapter.parse('zinger burger'), ctx({ pending }))
    expect(answer.actions.some((a) => a.type === 'cart')).toBe(true)
  })

  it('offers a nearby restaurant that has everything, instead of adding only part of the order', async () => {
    const both = { ...menus, b: { items: [...menus.b.items, { id: 'd', name: 'Soft drink (345 ml)', category: 'drink', price: 100 }] }, r: { items: [...menus.r.items, { id: 'd2', name: 'Soft drink (345 ml)', category: 'drink', price: 100 }] } }
    const out = decide(await rulesAdapter.parse('add a zinger burger and a pepsi'), ctx({ restaurant: biryani, getMenu: (r) => both[r.id] }))
    expect(out.actions.some((a) => a.type === 'cart')).toBe(false) // nothing added yet
    expect(out.reply).toMatch(/doesn't have zinger burger. Test Burger Place nearby has everything/)
  })

  it('offers a nearby restaurant when the open one lacks the dish', async () => {
    const out = decide(await rulesAdapter.parse('add a zinger burger'), ctx({ restaurant: biryani }))
    expect(out.reply).toMatch(/Test Burger Place nearby has everything/)
    const pending = out.actions[0].pending
    const yes = decide(await rulesAdapter.parse('yes'), ctx({ restaurant: biryani, pending }))
    expect(yes.actions.map((a) => a.type)).toEqual(['setPending', 'cart', 'open'])
  })
})
