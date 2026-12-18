// Chrome Web Speech API adapter (default STT).
// - Push-to-talk: start() on press, stop() on release -> final transcript delivered once.
// - Tap-to-talk: armAutoStop() ends listening after a short silence.
// - Interim transcripts stream to onInterim for the live transcript.
// Privacy: this adapter never sees or stores audio. Chrome sends audio to its speech
// service to produce text; only the text reaches FoodVoice.
import { mapWebSpeechError, sttError } from './errors.js'

const SILENCE_MS = 1800 // tap-to-talk: stop this long after the last words
const NO_SPEECH_MS = 8000 // give up if nothing is heard at all

const getCtor = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null)

export function createWebSpeechAdapter() {
  let rec = null
  let session = null // { finalText, interim, delivered, cbs, timers }

  const clearTimers = () => {
    if (!session) return
    clearTimeout(session.silenceTimer)
    clearTimeout(session.noSpeechTimer)
  }

  const deliver = () => {
    if (!session || session.delivered) return
    session.delivered = true
    clearTimers()
    // Chrome sometimes ends before marking the last words final: use the interim text then
    const text = `${session.finalText} ${session.interim}`.replace(/\s+/g, ' ').trim()
    const { cbs } = session
    if (text) cbs.onFinal?.(text)
    else if (!session.errored && !session.aborted) cbs.onError?.(sttError('no_speech'))
    cbs.onEnd?.()
  }

  return {
    name: 'webspeech',
    providesInterim: true,
    isSupported: () => !!getCtor(),

    start({ lang = 'en-PK', onInterim, onFinal, onError, onEnd } = {}) {
      const Ctor = getCtor()
      if (!Ctor) {
        onError?.(sttError('unsupported'))
        onEnd?.()
        return
      }
      if (rec) this.abort()
      session = { finalText: '', interim: '', delivered: false, errored: false, aborted: false, autoStop: false, cbs: { onInterim, onFinal, onError, onEnd } }
      const s = session
      rec = new Ctor()
      rec.lang = lang
      rec.continuous = true // keep listening while the button is held
      rec.interimResults = true
      rec.maxAlternatives = 1

      rec.onresult = (e) => {
        if (s !== session) return
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]
          if (r.isFinal) s.finalText += ` ${r[0].transcript}`
          else interim += r[0].transcript
        }
        s.interim = interim
        clearTimeout(s.noSpeechTimer)
        onInterim?.(`${s.finalText} ${interim}`.replace(/\s+/g, ' ').trim())
        if (s.autoStop) {
          clearTimeout(s.silenceTimer)
          s.silenceTimer = setTimeout(() => this.stop(), SILENCE_MS)
        }
      }
      rec.onerror = (e) => {
        if (s !== session) return
        const code = mapWebSpeechError(e.error)
        if (code === 'aborted') return
        if (code === 'no_speech' && (s.finalText || s.interim)) return // we already have words
        s.errored = true
        onError?.(sttError(code, e.error))
      }
      rec.onend = () => {
        if (s === session) deliver()
      }

      s.noSpeechTimer = setTimeout(() => {
        if (s === session && !s.finalText && !s.interim) this.stop()
      }, NO_SPEECH_MS)

      try {
        rec.start()
      } catch (err) {
        s.errored = true
        onError?.(sttError('busy', err.message))
        deliver()
      }
    },

    /** Tap-to-talk: from now on, stop automatically after a short silence. */
    armAutoStop() {
      if (!session) return
      session.autoStop = true
      clearTimeout(session.silenceTimer)
      session.silenceTimer = setTimeout(() => this.stop(), session.finalText || session.interim ? SILENCE_MS : NO_SPEECH_MS)
    },

    /** Finish listening and deliver the transcript (button released). */
    stop() {
      if (!rec) return
      try {
        rec.stop()
      } catch {
        deliver()
      }
    },

    /** Cancel: discard everything (Esc / Stop / switching to touch mode). */
    abort() {
      // a session that already finished has had its onEnd: calling it again made the NEXT
      // recording show "not listening" while it was still recording (pilot, 18 Dec)
      const cbs = session && !session.delivered ? session.cbs : null
      if (session) {
        session.aborted = true
        session.delivered = true
        clearTimers()
      }
      try {
        rec?.abort()
      } catch {
        /* already stopped */
      }
      session = null
      rec = null
      cbs?.onEnd?.()
    },
  }
}

export const webspeechAdapter = createWebSpeechAdapter()
