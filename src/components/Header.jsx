import { useEffect, useState } from 'react'
import Logo from './Logo.jsx'
import { useFV } from '../hooks/useFoodVoice.js'
import { logger } from '../logic/logger.js'
import { cartCount } from '../logic/cart.js'

export default function Header({ settings, updateSettings }) {
  const fv = useFV()
  const count = cartCount(fv.cart)
  // heuristic evaluation #16: say what changed when the mode is switched
  const [modeMsg, setModeMsg] = useState('')
  useEffect(() => {
    if (!modeMsg) return
    const t = setTimeout(() => setModeMsg(''), 4000)
    return () => clearTimeout(t)
  }, [modeMsg])
  return (
    <header className="app-header">
      <a href="#main" className="skip-link">Skip to main content</a>
      <a href="#/" className="brand" aria-label="FoodVoice home">
        <Logo />
        <span className="brand-name">FoodVoice</span>
      </a>

      <fieldset className="mode-switch">
        <legend className="sr-only">Interaction mode</legend>
        {[
          ['voice', 'Voice-assisted'],
          ['touch', 'Touch-only'],
        ].map(([value, label]) => (
          <label key={value} className={settings.mode === value ? 'on' : ''}>
            <input
              type="radio"
              name="mode"
              value={value}
              checked={settings.mode === value}
              onChange={() => {
                logger.event('mode_change', { inputMode: 'touch', detail: value })
                updateSettings({ mode: value })
                setModeMsg(value === 'touch' ? 'Touch-only mode: the assistant is hidden. Your cart is unchanged.' : 'Voice-assisted mode: hold the mic or type a request. Your cart is unchanged.')
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <nav aria-label="Main">
        <a href="#/cart" className="cart-link">
          Cart <span className="badge" aria-label={`${count} items`}>{count}</span>
        </a>
        <a href="#/help">Help</a>
        <a href="#/settings">Settings</a>
      </nav>
      <p className="mode-toast" role="status" aria-live="polite">{modeMsg}</p>
    </header>
  )
}
