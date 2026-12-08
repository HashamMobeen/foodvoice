import { useEffect, useRef } from 'react'

export default function HelpPage() {
  const h = useRef(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  return (
    <section className="help" aria-labelledby="help-h">
      <h1 id="help-h" tabIndex={-1} ref={h}>How to use FoodVoice</h1>
      <h2>Talking to FoodVoice</h2>
      <ul>
        <li><strong>Hold</strong> the microphone button while you speak, then let go. A quick tap also works: tap again to stop.</li>
        <li>Find food: “cheap spicy biryani open now”, “pizza near me”, “burger under 700”.</li>
        <li>Roman Urdu works too: “sasta chai nazdeek”, “teekha karahi abhi khula ho”.</li>
        <li>Pick a place: “open number 2”, “the first one”.</li>
        <li>Order: “add two zinger burgers and a Pepsi”, “make that three”, “remove the fries”, “undo”.</li>
        <li>Finish: “checkout”, then “yes” to place the order or “no” to keep editing. FoodVoice <strong>always asks before ordering</strong>.</li>
        <li>Say “more” to hear more places, or “stop” to interrupt. You can also just start talking to interrupt.</li>
      </ul>
      <h2>Keyboard shortcuts</h2>
      <dl className="shortcuts">
        <dt><kbd>Space</kbd> (hold)</dt><dd>Push-to-talk, when you are not typing in a box</dd>
        <dt><kbd>Esc</kbd></dt><dd>Stop listening / stop speaking</dd>
        <dt><kbd>/</kbd></dt><dd>Jump to the type box</dd>
        <dt><kbd>Tab</kbd> / <kbd>Shift+Tab</kbd></dt><dd>Move between buttons and links</dd>
      </dl>
      <h2>What is real and what is simulated?</h2>
      <p>
        Restaurant names and locations are real (from OpenStreetMap). Menus, prices, deals, order history and delivery tracking are
        <strong> simulated</strong> for this study. No real orders or payments happen. Ratings are not available for these places,
        and most opening hours are unknown — FoodVoice says so instead of guessing.
      </p>
      <h2>Privacy</h2>
      <p>
        FoodVoice stores no voice recordings. Chrome turns your speech into text. To understand a request, its <strong>text</strong> (with
        your cart and the open menu) may be sent to an AI service: Groq, or Google Gemini as a backup. Google may use free-tier text to
        improve its products, so <strong>please don't say personal details</strong>. Your location is never sent. Study logs stay in this
        browser and contain text, not audio.
      </p>
      <p><a href="#/">Back to home</a></p>
    </section>
  )
}
