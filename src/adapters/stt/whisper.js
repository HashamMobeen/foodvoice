// Whisper-style STT adapter (optional; default is "webspeech").
// Records audio IN MEMORY while the button is held, sends it once to our Express proxy
// (/api/stt/whisper), which forwards it to a Whisper-compatible service and returns text.
// Nothing is saved: the recording is discarded right after upload.
// No interim transcript (Whisper transcribes after you finish), so the UI shows "Recording…".
import { config } from '../../config.js'
import { mapMediaError, sttError } from './errors.js'

const MAX_MS = 20000 // safety limit for one utterance
const SILENCE_MS = 1800

export function createWhisperAdapter({ endpoint = `${config.apiBase}/stt/whisper` } = {}) {
  let recorder = null
  let stream = null
  let session = null

  const cleanup = () => {
    stream?.getTracks().forEach((t) => t.stop()) // release the mic (browser indicator turns off)
    stream = null
    recorder = null
    if (session) {
      clearTimeout(session.maxTimer)
      clearInterval(session.levelTimer)
      session.audioCtx?.close?.()
    }
  }

  async function upload(blob, s) {
    try {
      const res = await fetch(`${endpoint}?lang=${encodeURIComponent(s.lang)}`, {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'audio/webm' },
        body: blob,
      })
      if (res.status === 501) throw Object.assign(new Error('not configured'), { code: 'not_configured' })
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: 'server' })
      const { text } = await res.json()
      if (text && text.trim()) s.cbs.onFinal?.(text.trim())
      else s.cbs.onError?.(sttError('no_speech'))
    } catch (err) {
      s.cbs.onError?.(sttError(err.code || 'server', err.message))
    } finally {
      s.cbs.onEnd?.()
    }
  }

  return {
    name: 'whisper',
    providesInterim: false,
    isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined',

    async start({ lang = 'en-PK', onInterim, onFinal, onError, onEnd } = {}) {
      if (!this.isSupported()) {
        onError?.(sttError('unsupported'))
        return onEnd?.()
      }
      if (recorder) this.abort()
      const s = (session = { lang: lang.split('-')[0], chunks: [], aborted: false, cbs: { onInterim, onFinal, onError, onEnd } })
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      } catch (err) {
        onError?.(sttError(mapMediaError(err), err.message))
        session = null
        return onEnd?.()
      }
      if (s !== session) return cleanup() // aborted while waiting for permission
      recorder = new MediaRecorder(stream)
      recorder.ondataavailable = (e) => e.data.size && s.chunks.push(e.data)
      recorder.onstop = () => {
        const blob = new Blob(s.chunks, { type: recorder?.mimeType || 'audio/webm' })
        s.chunks = [] // drop our reference to the audio
        cleanup()
        if (s.aborted) return onEnd?.()
        if (blob.size < 2000) {
          onError?.(sttError('no_speech'))
          return onEnd?.()
        }
        onInterim?.('Transcribing…')
        upload(blob, s)
      }
      recorder.start(250)
      onInterim?.('Recording… let go when you finish')
      s.maxTimer = setTimeout(() => this.stop(), MAX_MS)
      if (s.wantAutoStop) this.armAutoStop()
    },

    /** Tap-to-talk: stop after a short silence, using the mic level. */
    armAutoStop() {
      const s = session
      if (!s) return
      if (!stream) {
        s.wantAutoStop = true // mic permission still pending: arm once recording starts
        return
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext
        s.audioCtx = new Ctx()
        const analyser = s.audioCtx.createAnalyser()
        s.audioCtx.createMediaStreamSource(stream).connect(analyser)
        const buf = new Uint8Array(analyser.fftSize)
        let lastLoud = Date.now()
        s.levelTimer = setInterval(() => {
          analyser.getByteTimeDomainData(buf)
          const peak = buf.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0)
          if (peak > 12) lastLoud = Date.now()
          if (Date.now() - lastLoud > SILENCE_MS) this.stop()
        }, 150)
      } catch {
        s.maxTimer = setTimeout(() => this.stop(), 6000)
      }
    },

    stop() {
      if (recorder && recorder.state !== 'inactive') recorder.stop()
    },

    abort() {
      if (session) session.aborted = true
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      else {
        cleanup()
        session?.cbs.onEnd?.()
      }
      session = null
    },
  }
}

export const whisperAdapter = createWhisperAdapter()
