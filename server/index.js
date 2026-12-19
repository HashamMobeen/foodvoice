// FoodVoice Express proxy. Holds API keys (from .env) so the browser never sees them.
// If a provider fails, the frontend automatically falls back (backup, then "rules").
// Listens on 127.0.0.1 only, so other devices on the network can't use your keys.
import 'dotenv/config'
import express from 'express'
import { fileURLToPath } from 'node:url'
import { PROVIDERS } from './llm/providers.js'
import { rateLimit } from './rateLimit.js'
import { PARSE_SCHEMA, PARSE_SYSTEM, EXPLAIN_SCHEMA, EXPLAIN_SYSTEM, buildParseUser, buildExplainUser } from './llm/prompt.js'

export const app = express()
app.use(express.json({ limit: '50kb' }))
app.use(['/api/llm', '/api/stt'], rateLimit())

app.get('/api/health', (_req, res) => {
  // report only WHETHER a key is configured, never the key itself
  const each = (fn) => Object.fromEntries(Object.values(PROVIDERS).map((p) => [p.name, fn(p)]))
  res.json({ ok: true, keys: each((p) => p.isConfigured()), models: each((p) => p.model()) })
})

// ---- LLM proxy: /api/llm/<groq|gemini|claude>/<parse|explain> ----
// The server builds the prompt; the browser only sends the user's text and a small context.
app.post('/api/llm/:provider/:op', async (req, res) => {
  const { provider, op } = req.params
  const p = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : null
  if (!p || !['parse', 'explain'].includes(op)) return res.status(404).json({ error: 'unknown provider or operation' })
  if (!p.isConfigured()) return res.status(501).json({ error: `${provider} has no API key in .env` })

  let request
  if (op === 'parse') {
    const text = req.body?.text
    if (typeof text !== 'string' || !text.trim() || text.length > 500) return res.status(400).json({ error: 'text must be 1-500 characters' })
    request = { system: PARSE_SYSTEM, user: buildParseUser(text, req.body.context || {}), schema: PARSE_SCHEMA, name: 'food_request' }
  } else {
    if (!Array.isArray(req.body?.ranked) || !req.body.ranked.length) return res.status(400).json({ error: 'ranked list required' })
    request = { system: EXPLAIN_SYSTEM, user: buildExplainUser(req.body.ranked, req.body.parsed || {}), schema: EXPLAIN_SCHEMA, name: 'reasons' }
  }

  const started = Date.now()
  try {
    const out = await p.complete(request)
    res.json({ ...out.json, _meta: { model: out.model, ms: Date.now() - started, tokens: out.tokens } })
  } catch (err) {
    // log the reason, never the user's text or any key
    console.warn(`[llm] ${provider} ${op} failed: ${err.message}`)
    if (err.retryAfter) res.set('Retry-After', String(err.retryAfter))
    // 429 = slow down; 503 = this account can't use the provider (bad key, no free tier: 401/403);
    // 502 = anything else (timeout, bad reply). The client waits longer after 503.
    const status = err.status === 429 ? 429 : [401, 403].includes(err.status) ? 503 : 502
    const error = { 429: 'rate limited', 503: 'provider refused this account (check the key or plan)', 502: 'provider error' }[status]
    res.status(status).json({ error })
  }
})

// ---- Speech-to-text proxy (optional "whisper" STT adapter) ----
// Receives one utterance of audio, forwards it to a Whisper-compatible
// /audio/transcriptions endpoint, returns { text }. Audio is held in memory only for
// this request and never written to disk or logged.
// Provider/URL/model are configured in .env (chosen with Decision Task 1, Module 5).
app.post('/api/stt/whisper', express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '10mb' }), async (req, res) => {
  const url = process.env.WHISPER_API_URL
  const key = process.env.WHISPER_API_KEY
  const model = process.env.WHISPER_MODEL
  if (!url || !key || !model) return res.status(501).json({ error: 'Whisper STT not configured (set WHISPER_API_URL, WHISPER_API_KEY, WHISPER_MODEL in .env)' })
  if (!req.body?.length) return res.status(400).json({ error: 'no audio' })
  try {
    const type = req.headers['content-type'] || 'audio/webm'
    const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'mp4' : 'webm'
    const form = new FormData()
    form.append('file', new Blob([req.body], { type }), `speech.${ext}`)
    form.append('model', model)
    const lang = String(req.query.lang || '').slice(0, 2)
    if (/^[a-z]{2}$/.test(lang)) form.append('language', lang)
    const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(20000) })
    if (r.status === 429) return res.status(429).json({ error: 'rate limited' })
    if (!r.ok) return res.status(502).json({ error: `upstream ${r.status}` })
    const json = await r.json()
    res.json({ text: typeof json.text === 'string' ? json.text : '' })
  } catch (err) {
    res.status(502).json({ error: err.name === 'TimeoutError' ? 'upstream timeout' : 'upstream error' })
  }
})

const port = Number(process.env.API_PORT) || 8787 // not PORT: tools often set PORT for the web server
// start only when run directly (tests import `app` without opening a port)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(port, '127.0.0.1', () => console.log(`FoodVoice proxy listening on http://127.0.0.1:${port}`))
}
