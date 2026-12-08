// Plain-language messages for speech-recognition problems (shared by both STT adapters).
// Each tells the user what happened AND what to do next (Nielsen: help users recover from errors).

export const STT_ERRORS = {
  unsupported: "Voice input isn't supported in this browser. Please use Google Chrome, or type your request.",
  denied: 'Microphone access is blocked. Click the microphone icon in the address bar and choose "Allow", then try again. Or type your request.',
  no_mic: "I can't find a microphone. Plug one in or check your sound settings, or type your request.",
  no_speech: "I didn't hear anything. Hold the button, speak, then let go. Or type your request.",
  network: "The speech service can't be reached (Chrome needs internet for voice). Please type your request instead.",
  language: "This speech language isn't available. Change it in Settings, or type your request.",
  busy: 'The microphone is busy in another app or tab. Close it and try again, or type your request.',
  not_configured: 'Whisper speech input is not set up on the server. Switch to Chrome speech in config, or type your request.',
  server: 'Speech recognition failed on the server. Please try again or type your request.',
  unknown: 'Something went wrong with voice input. Please try again or type your request.',
}

/** Map Web Speech API error codes to our codes. */
export function mapWebSpeechError(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'denied'
    case 'audio-capture':
      return 'no_mic'
    case 'no-speech':
      return 'no_speech'
    case 'network':
      return 'network'
    case 'language-not-supported':
      return 'language'
    case 'aborted':
      return 'aborted' // we caused it (stop/abort): not shown to the user
    default:
      return 'unknown'
  }
}

/** Map getUserMedia DOMException names to our codes. */
export function mapMediaError(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'no_mic'
    case 'NotReadableError':
      return 'busy'
    default:
      return 'unknown'
  }
}

export const sttError = (code, detail) => ({ code, message: STT_ERRORS[code] || STT_ERRORS.unknown, detail })
