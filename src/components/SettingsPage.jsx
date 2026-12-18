import { useEffect, useRef, useState } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import { getTTS } from '../adapters/tts/index.js'
import { orderStore } from '../logic/orderHistory.js'
import { menuStore } from '../logic/menuGenerator.js'
import LocationConsent from './LocationConsent.jsx'
import VoiceCheck from './VoiceCheck.jsx'
import StudyPanel from './StudyPanel.jsx'
import LearnedPanel from './LearnedPanel.jsx'

export default function SettingsPage({ settings, update }) {
  const fv = useFV()
  const h = useRef(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  const [changingLoc, setChangingLoc] = useState(false)
  const tts = getTTS()

  return (
    <section className="settings" aria-labelledby="set-h">
      <h1 id="set-h" tabIndex={-1} ref={h}>Settings</h1>

      <fieldset>
        <legend>Display and accessibility</legend>
        <label><input type="checkbox" checked={settings.largeText} onChange={(e) => update({ largeText: e.target.checked })} /> Larger text</label>
        <label><input type="checkbox" checked={settings.highContrast} onChange={(e) => update({ highContrast: e.target.checked })} /> High contrast</label>
        <label><input type="checkbox" checked={settings.showMap} onChange={(e) => update({ showMap: e.target.checked })} /> Show map next to results</label>
      </fieldset>

      <fieldset>
        <legend>Voice</legend>
        <label htmlFor="rate">Speech speed: {settings.speechRate.toFixed(1)}×</label>
        <input id="rate" type="range" min="0.5" max="1.6" step="0.1" value={settings.speechRate} onChange={(e) => update({ speechRate: Number(e.target.value) })} />
        <button type="button" onClick={() => tts.speak('This is how fast I will talk.', { rate: settings.speechRate, lang: settings.speechLang })} disabled={!tts.isSupported()}>
          Test voice
        </button>
        <label htmlFor="lang">Recognition language</label>
        <select id="lang" value={settings.speechLang} onChange={(e) => update({ speechLang: e.target.value })}>
          <option value="en-PK">English (Pakistan)</option>
          <option value="en-US">English (US)</option>
          <option value="ur-PK">Urdu (Pakistan)</option>
        </select>
        <label><input type="checkbox" checked={settings.speakReplies} onChange={(e) => update({ speakReplies: e.target.checked })} /> Read replies aloud</label>
        <p className="note">Privacy: FoodVoice never records or stores your voice. Chrome turns speech into text. That text is sent to the Groq AI service to understand it (or matched on this device if Groq is unavailable).</p>
        <VoiceCheck lang={settings.speechLang} />
      </fieldset>

      <fieldset>
        <legend>Location</legend>
        <p>Current: <strong>{settings.location?.label || 'not set (using NUST campus)'}</strong></p>
        {changingLoc ? (
          <LocationConsent asDialog={false} onChoose={(loc) => { update({ location: loc }); setChangingLoc(false) }} onClose={() => setChangingLoc(false)} />
        ) : (
          <button type="button" onClick={() => setChangingLoc(true)}>Change location</button>
        )}
      </fieldset>

      <LearnedPanel />

      <StudyPanel settings={settings} update={update} />

      <fieldset>
        <legend>Reset (between participants)</legend>
        <button type="button" onClick={() => fv.setConfirmRequest({ message: 'Empty the cart and restore the original simulated order history?', confirmLabel: 'Reset', onConfirm: () => { fv.cartAction({ type: 'clear' }); orderStore.reset(); window.location.reload() } })}>
          Reset cart and order history
        </button>
        <button type="button" onClick={() => { menuStore.clear(); window.location.reload() }}>Clear cached menus</button>
        <button type="button" onClick={() => { update({ location: null }); window.location.hash = '#/' }}>Ask for location again</button>
        <p className="note">Resetting does not delete study logs. Use the Analytics page for that.</p>
      </fieldset>
    </section>
  )
}
