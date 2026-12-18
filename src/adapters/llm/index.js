// LLM adapter factory with an AUTOMATIC FALLBACK CHAIN: primary -> backup -> "rules".
// Any error (network, timeout, 429 rate limit, 501 no key, bad JSON) moves to the next one.
// A failed provider is skipped for a while (cooldown) so users don't wait on it again.
import { config } from '../../config.js'
import { rulesAdapter, parseSync } from './rules.js'
import { WHY_RE } from '../../logic/whyQuestion.js'
import { geminiAdapter } from './gemini.js'
import { groqAdapter } from './groq.js'
import { claudeAdapter } from './claude.js'

const ADAPTERS = { rules: rulesAdapter, gemini: geminiAdapter, groq: groqAdapter, claude: claudeAdapter }

export function cooldownMs(err) {
  if (err?.status === 429) return (err.retryAfter || 60) * 1000 // rate limited
  if (err?.status === 501 || err?.status === 503) return 10 * 60 * 1000 // no key / account refused: don't keep asking
  return 15 * 1000 // timeout / network / bad reply
}

export function createChain(adapters, { onFallback = () => {}, now = () => Date.now() } = {}) {
  const skipUntil = new Map()
  const run = async (method, args) => {
    let failed = false
    for (const [i, adapter] of adapters.entries()) {
      const last = i === adapters.length - 1
      if (!last && (skipUntil.get(adapter.name) || 0) > now()) {
        failed = true
        continue
      }
      try {
        const out = await adapter[method](...args)
        return { out, failed: failed || i > 0 }
      } catch (err) {
        if (last) throw err
        failed = true
        skipUntil.set(adapter.name, now() + cooldownMs(err))
        onFallback({ adapter: adapter.name, method, error: err?.message || String(err), status: err?.status })
      }
    }
    throw new Error('no adapter available')
  }
  return {
    name: adapters.map((a) => a.name).join('>'),
    async parse(...args) {
      const { out, failed } = await run('parse', args)
      return failed ? { ...out, fellBack: true } : out
    },
    async explain(...args) {
      return (await run('explain', args)).out
    },
  }
}

export function withFallback(primary, fallback = rulesAdapter, onFallback) {
  return primary === fallback ? primary : createChain([primary, fallback], { onFallback })
}

// Short, unambiguous commands are handled on the device: instant, and they don't use up
// the free-tier quota.
const LOCAL_INTENTS = new Set(['stop', 'undo', 'help', 'more', 'confirm', 'deny'])
const SELECTION = /^(open )?(the )?((number|no\.?) ?\d{1,2}|(first|second|third|fourth|fifth)( one)?)( please)?[.!]?$/i

export function isLocalCommand(text) {
  const t = String(text || '').trim()
  if (SELECTION.test(t) || WHY_RE.test(t)) return true
  if (t.split(/\s+/).length > 3) return false
  const p = parseSync(t)
  return LOCAL_INTENTS.has(p.intent) && p.confidence >= 0.6
}

export function withLocalCommands(llm) {
  if (llm === rulesAdapter) return llm
  return {
    ...llm,
    parse: (text, context) => (isLocalCommand(text) ? rulesAdapter.parse(text, context) : llm.parse(text, context)),
  }
}

export function getLLM(name = config.llm, onFallback, backup = config.llmBackup) {
  const primary = ADAPTERS[name] || rulesAdapter
  if (primary === rulesAdapter) return rulesAdapter
  const second = ADAPTERS[backup]
  const chain = [primary, ...(second && second !== primary && second !== rulesAdapter ? [second] : []), rulesAdapter]
  return withLocalCommands(createChain(chain, { onFallback }))
}

export { rulesAdapter }
