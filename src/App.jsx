// FoodVoice app shell: routing, modes, global keyboard shortcuts and layout.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAppData } from './hooks/useAppData.js'
import { useSettings } from './hooks/useSettings.js'
import { useHashRoute } from './hooks/useHashRoute.js'
import { useFoodVoice, FoodVoiceContext } from './hooks/useFoodVoice.js'
import { config } from './config.js'
import { logger } from './logic/logger.js'
import Header from './components/Header.jsx'
import AssistantPanel from './components/AssistantPanel.jsx'
import FilterBar from './components/FilterBar.jsx'
import ResultsList from './components/ResultsList.jsx'
import RestaurantMap from './components/RestaurantMap.jsx'
import MenuPage from './components/MenuPage.jsx'
import CartPanel from './components/CartPanel.jsx'
import CheckoutPage from './components/CheckoutPage.jsx'
import OrderStatusPage from './components/OrderStatusPage.jsx'
import SettingsPage from './components/SettingsPage.jsx'
import AnalyticsPage from './components/AnalyticsPage.jsx'
import HelpPage from './components/HelpPage.jsx'
import LocationConsent from './components/LocationConsent.jsx'
import RecentOrders from './components/RecentOrders.jsx'
import FrustrationBanner from './components/FrustrationBanner.jsx'
import MicButton from './components/MicButton.jsx'
import ConfirmDialog from './components/ConfirmDialog.jsx'

const isTyping = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
const isControl = (el) => el && ['BUTTON', 'A', 'SUMMARY'].includes(el.tagName)

function Home() {
  const fv = useContext(FoodVoiceContext)
  const settings = fv.settings
  return (
    <>
      <h1 className="page-title" tabIndex={-1}>
        Food near {settings.location?.label || config.origin.name}
      </h1>
      {settings.mode === 'voice' && <AssistantPanel />}
      {!fv.parsed && <RecentOrders />}
      <FilterBar touchOnly={settings.mode === 'touch'} />
      <div className={`home-grid ${settings.showMap ? '' : 'no-map'}`}>
        <ResultsList />
        {settings.showMap && (
          <RestaurantMap
            origin={{ ...fv.origin, name: settings.location?.label || config.origin.name }}
            radiusMeters={fv.controls.maxDistanceKm * 1000}
            items={fv.ranked.results}
            highlightTop={Math.min(fv.shown, fv.ranked.total)}
            onSelect={(r) => {
              logger.event('open_restaurant', { inputMode: 'map', detail: r.id })
              fv.navigate(`r/${r.id}`)
            }}
          />
        )}
      </div>
    </>
  )
}

export default function App() {
  const { restaurants, history, loading, error } = useAppData()
  const [settings, updateSettings] = useSettings()
  const [route, navigate] = useHashRoute()
  const fv = useFoodVoice({ restaurants, history, settings, navigate, route, updateSettings })

  // global keyboard: hold Space = push-to-talk, Esc = stop, "/" = type box
  const fvRef = useRef(fv)
  const spaceDown = useRef(0)
  useLayoutEffect(() => {
    fvRef.current = fv
  })
  useEffect(() => {
    const down = (e) => {
      const f = fvRef.current
      if (e.key === 'Escape') return f.interrupt()
      if (f.settings.mode !== 'voice' || isTyping(e.target)) return
      if (e.key === '/') {
        e.preventDefault()
        document.getElementById('cmd')?.focus()
      } else if (e.code === 'Space' && !isControl(e.target)) {
        e.preventDefault() // also stops the page scrolling while Space is held
        if (e.repeat) return
        if (f.status !== 'listening') {
          spaceDown.current = Date.now()
          f.startListening()
        }
      }
    }
    const up = (e) => {
      const f = fvRef.current
      if (e.code !== 'Space' || !spaceDown.current || isTyping(e.target) || isControl(e.target)) return
      if (Date.now() - spaceDown.current >= 350) f.stopListening()
      else f.armAutoStop()
      spaceDown.current = 0
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // move focus to the page heading on navigation (screen readers announce the new page)
  useEffect(() => {
    window.scrollTo(0, 0) // each page starts at the top (assistant reply strip visible)
    if (route.view === 'home') document.querySelector('.page-title')?.focus({ preventScroll: true })
  }, [route.view, route.id])

  // each screen gets its own tab title (screen readers and the tab strip announce it)
  useEffect(() => {
    const names = { menu: 'Menu', cart: 'Cart', checkout: 'Checkout', status: 'Order status', settings: 'Settings', analytics: 'Study analytics', help: 'Help' }
    document.title = names[route.view] ? `${names[route.view]} · FoodVoice` : 'FoodVoice'
  }, [route.view])

  let page
  if (loading) page = <p role="status">Loading restaurants…</p>
  else if (error) page = <p role="alert">Could not load restaurant data: {error}</p>
  else {
    switch (route.view) {
      case 'menu': page = <MenuPage />; break
      case 'cart': page = <CartPanel />; break
      case 'checkout': page = <CheckoutPage />; break
      case 'status': page = <OrderStatusPage />; break
      case 'settings': page = <SettingsPage settings={settings} update={updateSettings} />; break
      case 'analytics': page = <AnalyticsPage />; break
      case 'help': page = <HelpPage />; break
      default: page = <Home />
    }
  }

  return (
    <FoodVoiceContext.Provider value={fv}>
      <Header settings={settings} updateSettings={updateSettings} />
      {settings.mode === 'voice' && route.view !== 'home' && fv.reply && (
        <p className="reply-strip" aria-live="polite"><span className="label">FoodVoice:</span> {fv.reply}</p>
      )}
      {settings.mode === 'voice' && route.view !== 'home' && <MiniMic />}
      {route.view !== 'home' && (
        <div className="banner-wrap">
          <FrustrationBanner />
        </div>
      )}
      <main id="main" className={`view-${route.view}`}>{page}</main>
      <footer className="app-footer">
        <span>Restaurant data © OpenStreetMap contributors (ODbL). Menus, prices and orders are simulated.</span>
        <a href="#/analytics">Analytics</a>
      </footer>
      <ConfirmDialog />
      {!loading && !settings.location && (
        <LocationConsent
          onChoose={(loc) => updateSettings({ location: loc })}
          closeLabel="Skip: use NUST campus"
          onClose={() => updateSettings({ location: { ...config.origin, label: config.origin.name, source: 'default' } })}
        />
      )}
    </FoodVoiceContext.Provider>
  )
}

// Compact assistant bar on non-home pages so voice and typing work everywhere (menu, cart, checkout).
function MiniMic() {
  const fv = useContext(FoodVoiceContext)
  const [text, setText] = useState('')
  const listening = fv.status === 'listening'
  return (
    <div className="mini-mic" role="region" aria-label="Assistant">
      {/* same mic behaviour as the home screen (heuristic evaluation #4) */}
      <MicButton compact />
      <form
        className="type-row mini"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          fv.handleUtterance(text, 'text')
          setText('')
        }}
      >
        <label htmlFor="cmd" className="sr-only">Type a request</label>
        <input id="cmd" value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type: make that three, checkout…" autoComplete="off" />
        <button type="submit">Send</button>
      </form>
      {listening && fv.interim && <span className="interim">“{fv.interim}”</span>}
      {(fv.status === 'speaking' || fv.status === 'thinking') && (
        <button type="button" className="stop" onClick={fv.interrupt}>Stop</button>
      )}
      <span className="sr-only" role="status">{fv.status === 'idle' ? '' : fv.status}</span>
    </div>
  )
}
