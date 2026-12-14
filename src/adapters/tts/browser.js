// Browser speechSynthesis adapter.
// - Splits replies into sentences and queues them (Chrome can cut off long utterances,
//   and short chunks make "Stop" feel instant).
// - Picks the best available voice for the language (en-PK is rare, so it falls back to
//   en-IN / en-GB / en-US; Urdu voices are often missing, so it says so via voiceInfo()).
// - cancel() interrupts mid-sentence and drops the queue.

/** Split text into speakable chunks (sentences, max ~180 chars). Exported for tests. */
export function splitSentences(text, max = 180) {
  const parts = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .filter(Boolean)
  const out = []
  for (const p of parts) {
    if (p.length <= max) {
      out.push(p)
      continue
    }
    // long sentence: break at commas / spaces
    let rest = p
    while (rest.length > max) {
      let cut = rest.lastIndexOf(', ', max)
      if (cut < max / 2) cut = rest.lastIndexOf(' ', max)
      if (cut <= 0) cut = max
      out.push(rest.slice(0, cut + 1).trim())
      rest = rest.slice(cut + 1).trim()
    }
    if (rest) out.push(rest)
  }
  return out
}

/** Longest a chunk should take to speak: about 9 characters per second at rate 1, plus 2.5 s. Exported for tests. */
export const START_TIMEOUT_MS = 2500
export const maxChunkMs =(chunk, rate = 1) => Math.round((String(chunk).length * 110) / Math.max(0.5, rate) + 2500)

const FALLBACKS = {
  en: ['en-PK', 'en-IN', 'en-GB', 'en-US', 'en'],
  ur: ['ur-PK', 'ur-IN', 'ur', 'hi-IN'], // Hindi voice reads Roman/Urdu words better than English if Urdu is missing
}

/** Choose a voice from the list for the requested language. Exported for tests. */
export function pickVoice(voices = [], lang = 'en-PK') {
  const base = lang.split('-')[0]
  const order = FALLBACKS[base] || [lang, base]
  for (const want of order) {
    const exact = voices.filter((v) => v.lang?.toLowerCase() === want.toLowerCase())
    const prefix = voices.filter((v) => v.lang?.toLowerCase().startsWith(want.toLowerCase()))
    const cands = exact.length ? exact : prefix
    if (cands.length) return cands.find((v) => /google|natural|online/i.test(v.name)) || cands.find((v) => v.localService) || cands[0]
  }
  return null
}

export function createBrowserTTS() {
  let queue = []
  let speaking = false
  let current = null
  let voices = []
  const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window
  const synth = () => window.speechSynthesis

  if (supported()) {
    const load = () => (voices = synth().getVoices())
    load()
    synth().addEventListener?.('voiceschanged', load)
  }

  function speakNext() {
    const job = current
    if (!job) return
    const chunk = queue.shift()
    if (chunk === undefined) {
      speaking = false
      current = null
      job.onEnd?.()
      return
    }
    const u = new SpeechSynthesisUtterance(chunk)
    u.rate = job.rate
    u.lang = job.voice?.lang || job.lang
    if (job.voice) u.voice = job.voice
    // Safety net (bug found 14 Dec): some browsers/PCs without voices never fire "end", which
    // left the app stuck on "Speaking" with a Stop button. Move on after a generous estimate.
    let done = false
    let started = false
    const next = () => {
      if (done) return
      done = true
      clearTimeout(watchdog)
      clearTimeout(startCheck)
      if (current === job) speakNext()
    }
    const watchdog = setTimeout(next, maxChunkMs(chunk, job.rate))
    // if speech hasn't even started after 2.5 s, the engine isn't working: don't wait the full estimate
    const startCheck = setTimeout(() => {
      if (!started) {
        current?.onError?.('no_start')
        if (current) queue = [] // skip the rest of this reply too
        next()
      }
    }, START_TIMEOUT_MS)
    u.onstart = () => {
      started = true
    }
    u.onend = next
    u.onerror = (e) => {
      if (current !== job) return
      if (e.error !== 'interrupted' && e.error !== 'canceled') job.onError?.(e.error)
      next()
    }
    synth().speak(u)
  }

  return {
    name: 'browser',
    isSupported: supported,
    /** What voice will be used for this language (for Settings / honesty). */
    voiceInfo(lang = 'en-PK') {
      if (!supported()) return { available: false, name: null, lang: null, exact: false }
      const v = pickVoice(voices.length ? voices : synth().getVoices(), lang)
      return { available: !!v, name: v?.name || null, lang: v?.lang || null, exact: !!v && v.lang?.toLowerCase().startsWith(lang.split('-')[0]) }
    },
    speak(text, { rate = 1, lang = 'en-PK', onStart, onEnd, onError } = {}) {
      if (!supported() || !text) return onEnd?.()
      this.cancel()
      const chunks = splitSentences(text)
      if (!chunks.length) return onEnd?.()
      queue = chunks
      current = { rate: Math.max(0.5, Math.min(2, rate)), lang, voice: pickVoice(voices.length ? voices : synth().getVoices(), lang), onEnd, onError }
      speaking = true
      onStart?.()
      speakNext()
    },
    cancel() {
      if (!supported()) return
      const job = current
      queue = []
      current = null
      speaking = false
      synth().cancel()
      job?.onEnd?.()
    },
    isSpeaking: () => speaking || (supported() && synth().speaking),
  }
}

export const browserTTS = createBrowserTTS()
