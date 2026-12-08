// Voice layer tests with a FAKE SpeechRecognition (no microphone in Node).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createWebSpeechAdapter } from '../src/adapters/stt/webspeech.js'
import { mapWebSpeechError, mapMediaError, STT_ERRORS } from '../src/adapters/stt/errors.js'
import { splitSentences, pickVoice } from '../src/adapters/tts/browser.js'

class FakeRecognition {
  constructor() {
    FakeRecognition.last = this
  }
  start() {
    this.started = true
  }
  stop() {
    setTimeout(() => this.onend?.(), 0)
  }
  abort() {
    this.aborted = true
  }
  // test helpers
  emit(results, resultIndex = 0) {
    const list = results.map(([text, isFinal]) => Object.assign([{ transcript: text }], { isFinal }))
    this.onresult?.({ resultIndex, results: list })
  }
  fail(code) {
    this.onerror?.({ error: code })
  }
}

const callbacks = () => ({ onInterim: vi.fn(), onFinal: vi.fn(), onError: vi.fn(), onEnd: vi.fn() })
const flush = () => new Promise((r) => setTimeout(r, 5))

describe('webspeech STT adapter', () => {
  beforeEach(() => {
    globalThis.window = { webkitSpeechRecognition: FakeRecognition }
  })
  afterEach(() => {
    delete globalThis.window
    vi.useRealTimers()
  })

  it('streams interim text and delivers the final transcript once on release', async () => {
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    stt.start({ lang: 'en-PK', ...cb })
    const rec = FakeRecognition.last
    expect(rec.lang).toBe('en-PK')
    expect(rec.interimResults).toBe(true)
    rec.emit([['two zinger', false]])
    expect(cb.onInterim).toHaveBeenLastCalledWith('two zinger')
    rec.emit([['two zinger burgers', true]])
    stt.stop()
    await flush()
    expect(cb.onFinal).toHaveBeenCalledTimes(1)
    expect(cb.onFinal).toHaveBeenCalledWith('two zinger burgers')
    expect(cb.onEnd).toHaveBeenCalledTimes(1)
  })

  it('uses the interim words if Chrome ends before marking them final', async () => {
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    stt.start(cb)
    FakeRecognition.last.emit([['pizza near me', false]])
    stt.stop()
    await flush()
    expect(cb.onFinal).toHaveBeenCalledWith('pizza near me')
  })

  it('reports a blocked microphone in plain language and does not also say "no speech"', async () => {
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    stt.start(cb)
    FakeRecognition.last.fail('not-allowed')
    FakeRecognition.last.onend()
    expect(cb.onError).toHaveBeenCalledTimes(1)
    expect(cb.onError.mock.calls[0][0]).toMatchObject({ code: 'denied' })
    expect(cb.onError.mock.calls[0][0].message).toMatch(/Allow/)
    expect(cb.onFinal).not.toHaveBeenCalled()
  })

  it('says "I didn\'t hear anything" when nothing was said', async () => {
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    stt.start(cb)
    stt.stop()
    await flush()
    expect(cb.onError.mock.calls[0][0]).toMatchObject({ code: 'no_speech' })
  })

  it('abort (Esc / Stop) discards the words', async () => {
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    stt.start(cb)
    FakeRecognition.last.emit([['cancel this', false]])
    stt.abort()
    await flush()
    expect(cb.onFinal).not.toHaveBeenCalled()
    expect(cb.onError).not.toHaveBeenCalled()
    expect(cb.onEnd).toHaveBeenCalled()
  })

  it('tap-to-talk stops by itself after a short silence', () => {
    vi.useFakeTimers()
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    stt.start(cb)
    stt.armAutoStop()
    FakeRecognition.last.emit([['biryani', true]])
    const spy = vi.spyOn(FakeRecognition.last, 'stop')
    vi.advanceTimersByTime(1900)
    expect(spy).toHaveBeenCalled()
  })

  it('reports an unsupported browser', () => {
    globalThis.window = {}
    const stt = createWebSpeechAdapter()
    const cb = callbacks()
    expect(stt.isSupported()).toBe(false)
    stt.start(cb)
    expect(cb.onError.mock.calls[0][0]).toMatchObject({ code: 'unsupported', message: STT_ERRORS.unsupported })
  })
})

describe('error mapping', () => {
  it('maps Web Speech and getUserMedia errors', () => {
    expect(mapWebSpeechError('service-not-allowed')).toBe('denied')
    expect(mapWebSpeechError('audio-capture')).toBe('no_mic')
    expect(mapWebSpeechError('network')).toBe('network')
    expect(mapMediaError({ name: 'NotAllowedError' })).toBe('denied')
    expect(mapMediaError({ name: 'NotFoundError' })).toBe('no_mic')
    expect(mapMediaError({ name: 'NotReadableError' })).toBe('busy')
  })
})

describe('browser TTS helpers', () => {
  it('splits replies into short sentences', () => {
    const parts = splitSentences('I found 43 places. 1: Biryani Hut, 130 m. 2: Royal Biryani House, 3.2 km. Want more?')
    expect(parts).toEqual(['I found 43 places.', '1: Biryani Hut, 130 m.', '2: Royal Biryani House, 3.2 km.', 'Want more?'])
    const long = splitSentences(`${'word, '.repeat(60)}end.`, 100)
    expect(long.every((p) => p.length <= 101)).toBe(true)
  })
  it('picks the closest available voice for the language', () => {
    const voices = [
      { name: 'Microsoft David', lang: 'en-US', localService: true },
      { name: 'Google UK English Female', lang: 'en-GB' },
      { name: 'Google हिन्दी', lang: 'hi-IN' },
    ]
    expect(pickVoice(voices, 'en-PK').lang).toBe('en-GB') // no en-PK / en-IN -> en-GB before en-US
    expect(pickVoice(voices, 'ur-PK').lang).toBe('hi-IN') // no Urdu voice -> Hindi fallback
    expect(pickVoice([], 'en-PK')).toBeNull()
  })
})
