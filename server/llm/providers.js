// One function per vendor: complete({ system, user, schema, name }) -> { json, model, tokens }.
// Keys are read from process.env at call time and never logged or returned.
// Request formats checked against vendor docs on 2026-11-29 (see docs/decision-task-1-llm-provider.md).
import Anthropic from '@anthropic-ai/sdk'

const TIMEOUT_MS = 7000

export class ProviderError extends Error {
  constructor(status, message, retryAfter) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}

async function postJson(url, headers, body, timeoutMs = TIMEOUT_MS) {
  let res
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    throw new ProviderError(502, err.name === 'TimeoutError' ? 'upstream timeout' : 'network error')
  }
  if (!res.ok) {
    // keep the vendor's message (helps fix setup problems); it never contains our key
    const detail = (await res.text().catch(() => '')).slice(0, 300)
    throw new ProviderError(res.status, `upstream ${res.status} ${detail}`, Number(res.headers.get('retry-after')) || undefined)
  }
  return res.json()
}

function parseModelJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw new ProviderError(502, 'model did not return valid JSON')
  }
}

// Groq: two models on the same key (decision D5.6, measured 2026-11-30):
// gpt-oss-120b first (20/20 correct), gpt-oss-20b as backup (16/20, faster). Each model
// has its own free quota, so the backup also doubles daily capacity.
const groqSkipUntil = new Map() // model -> time; a rate-limited model is skipped for a while
const GROQ_BUDGET_MS = 10000 // both models together must answer within this

export const groq = {
  name: 'groq',
  models: () => [process.env.GROQ_MODEL || 'openai/gpt-oss-120b', process.env.GROQ_BACKUP_MODEL || 'openai/gpt-oss-20b'].filter((m, i, a) => m && a.indexOf(m) === i),
  model() {
    return this.models().join(' > ')
  },
  isConfigured: () => !!process.env.GROQ_API_KEY,
  async complete(req, { now = Date.now } = {}) {
    const started = now()
    const models = this.models()
    let lastErr
    for (const [i, model] of models.entries()) {
      const isLast = i === models.length - 1
      if (!isLast && (groqSkipUntil.get(model) || 0) > now()) continue
      const left = GROQ_BUDGET_MS - (now() - started)
      if (left < 1500) break
      try {
        return await this.completeWithRetry(req, model, Math.min(TIMEOUT_MS, left))
      } catch (err) {
        lastErr = err
        if ([401, 403].includes(err.status)) throw err // key problem: the other model won't help
        if (err.status === 429) groqSkipUntil.set(model, now() + (err.retryAfter || 60) * 1000)
      }
    }
    throw lastErr || new ProviderError(502, 'no Groq model available')
  },
  async completeWithRetry(req, model, timeoutMs) {
    try {
      return await this.completeOnce(req, model, timeoutMs)
    } catch (err) {
      // measured 2026-11-30: strict mode occasionally rejects its own output (HTTP 400
      // "does not match the expected schema"). One retry usually fixes it.
      if (err.status === 400 && /expected schema/i.test(err.message)) return this.completeOnce(req, model, timeoutMs)
      throw err
    }
  },
  async completeOnce({ system, user, schema, name }, model, timeoutMs) {
    const reply = await postJson(
      'https://api.groq.com/openai/v1/chat/completions',
      { Authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}` },
      {
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
        reasoning_effort: 'low', // voice needs speed; this is extraction, not puzzle solving
        include_reasoning: false,
        max_completion_tokens: 2048,
        temperature: 0.2,
      },
      timeoutMs,
    )
    return { json: parseModelJson(reply.choices?.[0]?.message?.content), model, tokens: reply.usage?.total_tokens ?? null }
  },
}

export const gemini = {
  name: 'gemini',
  model: () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  isConfigured: () => !!process.env.GEMINI_API_KEY,
  async complete({ system, user, schema }) {
    const model = this.model()
    const reply = await postJson(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Api-Revision': '2026-05-20' },
      {
        model,
        system_instruction: system,
        input: user,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        store: false, // don't keep participants' requests for later retrieval
      },
    )
    const text = (reply.steps || [])
      .filter((s) => s.type === 'model_output')
      .flatMap((s) => s.content || [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('')
    return { json: parseModelJson(text), model, tokens: reply.usage?.total_tokens ?? null }
  },
}

// Optional, PAID adapter; never the default (a Claude.ai subscription includes no API credits).
export const claude = {
  name: 'claude',
  model: () => process.env.CLAUDE_MODEL || 'claude-opus-5-5',
  isConfigured: () => !!process.env.ANTHROPIC_API_KEY,
  async complete({ system, user, schema }) {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 0 })
    let response
    try {
      response = await client.beta.messages.create({
        model: this.model(),
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default', // re-run on a fallback model if a safety classifier declines
        system,
        messages: [{ role: 'user', content: user }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      })
    } catch (err) {
      if (err instanceof Anthropic.APIConnectionError) throw new ProviderError(502, 'network error')
      if (err instanceof Anthropic.APIError) throw new ProviderError(err.status || 502, `upstream ${err.status} ${String(err.message).slice(0, 300)}`)
      throw err
    }
    if (response.stop_reason === 'refusal') throw new ProviderError(502, 'model declined the request')
    const text = response.content.find((b) => b.type === 'text')?.text
    const tokens = (response.usage?.input_tokens || 0) + (response.usage?.output_tokens || 0)
    return { json: parseModelJson(text), model: response.model, tokens }
  },
}

export const PROVIDERS = { groq, gemini, claude }
