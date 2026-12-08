// Speech-to-text adapter factory. Interface (every STT adapter):
//   isSupported(): boolean
//   start({ lang, onInterim(text), onFinal(text), onError({code, message}), onEnd() }): void
//   stop(): void   // finish and deliver final transcript
//   abort(): void  // cancel, discard
// Privacy: adapters never store audio. Implemented in Module 4.
import { config } from '../../config.js'
import { webspeechAdapter } from './webspeech.js'
import { whisperAdapter } from './whisper.js'

const ADAPTERS = { webspeech: webspeechAdapter, whisper: whisperAdapter }
export const getSTT = (name = config.stt) => ADAPTERS[name] || webspeechAdapter
