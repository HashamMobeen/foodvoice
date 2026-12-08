// Feature 5: frustration detection. Pure and testable.
// It only OFFERS touch mode; it never switches by itself (user control and freedom).
//
// tracker.record({ type: 'success'|'error'|'undo'|'stt_error', text?, at? }) -> { offer: bool, reason }

const NEGATIVE = /\b(no+ no+|nahi+ nahi+|not that|that'?s wrong|wrong|galat|ugh|uff+|this (is not|isn'?t) working|not working|kaam nahi|samajh nahi|stop stop|stop it|forget it|chhoro)\b/i

const WINDOW_MS = 60 * 1000
const COOLDOWN_MS = 3 * 60 * 1000 // after an offer, stay quiet for a while

export const REASONS = {
  repeated_misunderstanding: 'it misunderstood you several times in a row',
  negative_words: 'it sounded like that went wrong',
  repeated_request: 'you had to repeat yourself',
  many_undos: 'you undid several changes',
  voice_trouble: 'the microphone had trouble hearing you',
}

const norm = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()

export function createFrustrationTracker({ now = () => Date.now() } = {}) {
  let consecutiveErrors = 0
  let sttErrors = 0
  let undos = []
  let lastText = ''
  let lastTextAt = 0
  let lastWasError = false
  let quietUntil = 0

  const offer = (reason) => {
    if (now() < quietUntil) return { offer: false, reason: null }
    quietUntil = now() + COOLDOWN_MS
    consecutiveErrors = 0
    sttErrors = 0
    undos = []
    return { offer: true, reason }
  }

  return {
    record(e) {
      const t = e.at ?? now()
      if (e.type === 'stt_error') {
        sttErrors++
        return sttErrors >= 2 ? offer('voice_trouble') : { offer: false, reason: null }
      }
      if (e.type === 'undo') {
        undos = [...undos.filter((u) => t - u < WINDOW_MS), t]
        return undos.length >= 3 ? offer('many_undos') : { offer: false, reason: null }
      }
      sttErrors = 0
      const text = norm(e.text)
      const repeated = text && text === lastText && t - lastTextAt < WINDOW_MS && text.split(' ').length > 1
      const wasError = lastWasError
      lastText = text
      lastTextAt = t
      lastWasError = e.type === 'error'
      if (e.type === 'error') consecutiveErrors++
      else consecutiveErrors = 0

      if (NEGATIVE.test(e.text || '') && (wasError || /stop stop|not working|kaam nahi/i.test(e.text))) return offer('negative_words')
      if (repeated && (wasError || e.type === 'error')) return offer('repeated_request')
      if (consecutiveErrors >= 3) return offer('repeated_misunderstanding')
      return { offer: false, reason: null }
    },
    /** user said no / dismissed: stay quiet for the cooldown */
    dismiss() {
      quietUntil = now() + COOLDOWN_MS
    },
    reset() {
      consecutiveErrors = 0
      sttErrors = 0
      undos = []
      lastText = ''
      lastWasError = false
      quietUntil = 0
    },
  }
}
