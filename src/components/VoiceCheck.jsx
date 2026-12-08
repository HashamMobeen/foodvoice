// Voice diagnostics (Settings): helps the researcher see WHY voice isn't working
// before a session, e.g. mic blocked, unsupported browser, no Urdu voice installed.
import { useEffect, useState } from 'react'
import { getSTT } from '../adapters/stt/index.js'
import { getTTS } from '../adapters/tts/index.js'

const PERM_TEXT = {
  granted: 'allowed',
  denied: 'BLOCKED: click the microphone icon in the address bar to allow it',
  prompt: 'Chrome will ask the first time you talk',
  unknown: 'unknown (this browser does not report it)',
}

export default function VoiceCheck({ lang }) {
  const stt = getSTT()
  const tts = getTTS()
  const [perm, setPerm] = useState('unknown')
  const [voice, setVoice] = useState(() => tts.voiceInfo?.(lang))

  useEffect(() => {
    let status
    navigator.permissions
      ?.query({ name: 'microphone' })
      .then((s) => {
        status = s
        setPerm(s.state)
        s.onchange = () => setPerm(s.state)
      })
      .catch(() => setPerm('unknown'))
    return () => {
      if (status) status.onchange = null
    }
  }, [])

  useEffect(() => {
    // voices load asynchronously in Chrome
    const update = () => setVoice(tts.voiceInfo?.(lang))
    const t = setTimeout(update, 300)
    window.speechSynthesis?.addEventListener?.('voiceschanged', update)
    return () => {
      clearTimeout(t)
      window.speechSynthesis?.removeEventListener?.('voiceschanged', update)
    }
  }, [lang, tts])

  const isChrome = /Chrome\//.test(navigator.userAgent) && !/Edg\//.test(navigator.userAgent)
  return (
    <div className="voice-check" role="group" aria-label="Voice check">
      <ul>
        <li>Speech input ({stt.name}): <strong>{stt.isSupported() ? 'supported' : 'NOT supported in this browser'}</strong>{!isChrome && ' (FoodVoice is tested in Google Chrome)'}</li>
        <li>Microphone permission: <strong>{PERM_TEXT[perm] || perm}</strong></li>
        <li>
          Spoken replies: <strong>{tts.isSupported() ? (voice?.available ? `${voice.name} (${voice.lang})` : 'no voice found') : 'not supported'}</strong>
          {voice?.available && !voice.exact && <span> — no voice for {lang} is installed, so this one is used instead</span>}
        </li>
        <li>Secure page: <strong>{window.isSecureContext ? 'yes' : 'NO: voice needs https or localhost'}</strong></li>
      </ul>
    </div>
  )
}
