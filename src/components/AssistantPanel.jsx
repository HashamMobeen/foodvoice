// Voice + typed assistant. Hidden entirely in Touch-only mode.
// Push-to-talk: HOLD the mic button (or hold Space when not typing). A quick tap also
// works as tap-to-talk for people who cannot hold a button.
import { useState } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import FrustrationBanner from './FrustrationBanner.jsx'
import MicButton from './MicButton.jsx'

const STATUS = {
  idle: { label: 'Ready', hint: 'Hold the mic (or the Space key) and speak, or type.' },
  listening: { label: 'Listening…', hint: 'Release when you finish (or pause if you tapped).' },
  thinking: { label: 'Thinking…', hint: 'Working out what you asked.' },
  speaking: { label: 'Speaking', hint: 'Press Stop or Esc to interrupt.' },
  error: { label: 'Problem', hint: 'See the message below.' },
}

// Iteration 1 (heuristic evaluation #2, #9): 4 search examples instead of 8. "undo" and
// "checkout" only produced "your cart is empty" on the home screen.
const PROMPT_CHIPS = ['cheap spicy biryani, open now', 'pizza near me', 'two zinger burgers and a Pepsi', 'sasta chai nazdeek']

const BRAINS = { groq: 'Groq AI', gemini: 'Google Gemini AI', claude: 'Claude AI', rules: 'simple matching on this device' }

export default function AssistantPanel() {
  const fv = useFV()
  const [text, setText] = useState('')
  const s = STATUS[fv.status] || STATUS.idle
  const listening = fv.status === 'listening'

  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    fv.handleUtterance(text, 'text')
    setText('')
  }

  return (
    <section className={`assistant state-${fv.status}`} aria-label="Assistant">
      {/* Iteration 1 (heuristic evaluation #1, #2): mic, type box and Send share one row */}
      <div className="assistant-row">
        <MicButton describedBy="mic-hint" />

        <form className="type-row" onSubmit={submit}>
          <label htmlFor="cmd" className="sr-only">Type a request</label>
          <input
            id="cmd"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Or type a request, e.g. cheap spicy biryani open now"
            autoComplete="off"
          />
          <button type="submit">Send</button>
        </form>

        {(fv.status === 'speaking' || listening || fv.status === 'thinking') && (
          <button type="button" className="stop" onClick={fv.interrupt}>
            Stop <kbd>Esc</kbd>
          </button>
        )}
      </div>

      <div className="assistant-meta">
        <div className="state" role="status" aria-live="polite">
          <span className={`dot ${fv.status}`} aria-hidden="true" />
          <strong>{s.label}</strong>
          <span id="mic-hint" className="hint">{s.hint}</span>
        </div>
        <div className="chips" role="group" aria-label="Example requests you can try">
          <span className="chips-label" aria-hidden="true">Try:</span>
          {PROMPT_CHIPS.map((c) => (
            <button key={c} type="button" onClick={() => fv.handleUtterance(c, 'chip')}>
              {c}
            </button>
          ))}
          <a href="#/help" className="help-link">What can I say?</a>
        </div>
      </div>

      {(listening || fv.lastHeard) && (
        <p className="transcript" aria-live="off">
          {listening ? (
            <><span className="label">Hearing:</span> {fv.interim || <em>(say something)</em>}</>
          ) : (
            <><span className="label">You said:</span> “{fv.lastHeard}”</>
          )}
        </p>
      )}

      {fv.reply && (
        <p className="reply" aria-live="polite">
          <span className="label">FoodVoice:</span> {fv.reply}
        </p>
      )}

      <FrustrationBanner />

      {fv.brain && (
        <p className="brain note">
          Understood by: {BRAINS[fv.brain.source] || fv.brain.source}
          {fv.brain.fellBack && ' (the AI service is busy, so short, simple requests work best)'}
        </p>
      )}

    </section>
  )
}
