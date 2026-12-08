// Text-to-speech adapter factory. Interface:
//   isSupported(): boolean
//   speak(text, { rate, lang, onStart, onEnd }): void
//   cancel(): void       // interrupt mid-sentence
//   isSpeaking(): boolean
import { config } from '../../config.js'
import { browserTTS } from './browser.js'

const ADAPTERS = { browser: browserTTS }
export const getTTS = (name = config.tts) => ADAPTERS[name] || browserTTS
