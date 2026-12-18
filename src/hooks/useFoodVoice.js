// Central app state + the assistant loop. Voice, typed text and touch all go through
// the same functions here, so the study compares input MODES, not different logic.
//
// Assistant status: 'idle' | 'listening' | 'thinking' | 'speaking' | 'error'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { config } from '../config.js'
import { getLLM } from '../adapters/llm/index.js'
import { getSTT } from '../adapters/stt/index.js'
import { getTTS } from '../adapters/tts/index.js'
import { rankRestaurants } from '../logic/rankRestaurants.js'
import { isRestaurantOpen } from '../logic/openingHours.js'
import { menuStore } from '../logic/menuGenerator.js'
import { cartReducer, emptyCart, cartLinesForDeals, canUndo } from '../logic/cart.js'
import { applyDeals } from '../logic/deals.js'
import { orderStore } from '../logic/orderHistory.js'
import { decide, buildReorder } from '../logic/dialogueManager.js'
import { RECOMMEND_WEIGHTS, usualOrder, lastOrder } from '../logic/recommendations.js'
import { createFrustrationTracker, REASONS } from '../logic/frustration.js'
import { resultsSummary, describeFilters } from '../logic/replies.js'
import { logger } from '../logic/logger.js'
import { emptyFilters } from '../adapters/llm/contract.js'

export const FoodVoiceContext = createContext(null)
export const useFV = () => useContext(FoodVoiceContext)

// Filter controls shown on screen (Nielsen: visibility of system status + user control).
export const defaultControls = () => ({
  maxDistanceKm: config.radiusMeters / 1000,
  maxPrice: null,
  minRating: null,
  openNow: false,
  vegetarian: false,
  spicy: false,
  cuisine: [], // cuisine tags
  dish: [], // dish words from the request (biryani, burger)
  keyword: '', // plain name search (touch-only baseline; no AI)
})

export function controlsFromFilters(f = emptyFilters()) {
  return {
    ...defaultControls(),
    // "near me" and "cheap" raise the distance/price WEIGHTS (set by the parser) instead of
    // cutting places off; only explicit numbers ("within 2 km", "under 800") are hard limits.
    maxDistanceKm: f.maxDistanceKm || config.radiusMeters / 1000,
    maxPrice: f.maxPrice || null,
    minRating: f.minRating,
    openNow: !!f.openNow,
    vegetarian: !!f.vegetarian,
    spicy: !!f.spicy,
    cuisine: f.cuisine || [],
    dish: f.dish || [],
  }
}

const CART_KEY = 'fv.cart.v1'
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || 'null')
    if (saved && Array.isArray(saved.lines)) return { ...emptyCart(), ...saved, past: saved.past || [] }
  } catch {
    /* ignore corrupt or unavailable storage */
  }
  return emptyCart()
}
function saveCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart))
  } catch {
    /* ignore */
  }
}

export function useFoodVoice({ restaurants, history: initialHistory, settings, navigate, route, updateSettings = () => {} }) {
  const llm = useMemo(() => getLLM(config.llm, (e) => logger.event('llm_fallback', { detail: `${e.adapter}.${e.method}: ${e.error}` })), [])
  const [brain, setBrain] = useState(null) // which adapter understood the last request (AI honesty)
  const [aiReasons, setAiReasons] = useState({}) // restaurantId -> { text, source } for the top results
  const explainSeq = useRef(0)
  const tracker = useMemo(() => createFrustrationTracker(), [])
  const suggested = useRef(new Set()) // feature 6: each suggestion is offered once per session
  const [frustration, setFrustration] = useState(null) // { reason } while the touch-mode offer is showing
  const stt = useMemo(() => getSTT(), [])
  const tts = useMemo(() => getTTS(), [])

  const [parsed, setParsed] = useState(null) // last understood request
  const [controls, setControls] = useState(defaultControls)
  const [shown, setShown] = useState(config.pageSize)
  const [voiceFrom, setVoiceFrom] = useState(0) // how far voice has read
  const [cart, dispatchCart] = useReducer(cartReducer, undefined, loadCart)
  useEffect(() => saveCart(cart), [cart]) // survives an accidental page refresh
  const [pending, setPending] = useState(null)
  const [status, setStatus] = useState('idle')
  const [interim, setInterim] = useState('')
  const [lastHeard, setLastHeard] = useState('')
  const [reply, setReply] = useState('')
  const [orders, setOrders] = useState(initialHistory || [])
  const utterSeq = useRef(0)
  const [confirmRequest, setConfirmRequest] = useState(null) // in-app yes/no dialog for touch actions
  const [failures, setFailures] = useState(0) // consecutive misunderstandings (frustration detection, Module 6)

  // order history arrives after data loads: adopt it (React "derive state from props" pattern)
  const [historySeen, setHistorySeen] = useState(initialHistory)
  if (historySeen !== initialHistory) {
    setHistorySeen(initialHistory)
    setOrders(initialHistory || [])
  }

  const origin = settings.location || config.origin
  const settingsRef = useRef(settings)
  useLayoutEffect(() => {
    settingsRef.current = settings
  })
  const restaurantById = useMemo(() => new Map(restaurants.map((r) => [r.id, r])), [restaurants])
  const currentRestaurant = route.view === 'menu' ? restaurantById.get(route.id) || null : null

  // ---------- ranking ----------
  const rank = useCallback(
    (p, c) => {
      const filters = {
        ...(p?.filters || emptyFilters()),
        maxDistanceKm: c.maxDistanceKm,
        maxPrice: c.maxPrice,
        minRating: c.minRating,
        openNow: c.openNow,
        vegetarian: c.vegetarian,
        spicy: c.spicy,
        cuisine: c.cuisine,
        dish: c.dish,
      }
      let pool = restaurants
      if (c.keyword.trim()) {
        const k = c.keyword.trim().toLowerCase()
        pool = pool.filter((r) => `${r.name} ${r.nameAlt || ''} ${(r.cuisine || []).join(' ')}`.toLowerCase().includes(k))
      }
      // no request yet: "recommended for you" leans on order history (feature 4)
      return rankRestaurants(pool, { ...(p || { weights: RECOMMEND_WEIGHTS }), filters }, {
        origin,
        radiusMeters: config.radiusMeters,
        isOpen: isRestaurantOpen,
        priceOf: (r) => menuStore.priceOf(r),
        minPriceOf: (r) => menuStore.minPriceOf(r),
        menuTagsOf: (r) => menuStore.menuTagsOf(r),
        history: orders,
        sortBy: settings.sortBy,
      })
    },
    [restaurants, origin, orders, settings.sortBy],
  )
  const ranked = useMemo(() => rank(parsed, controls), [rank, parsed, controls])

  // ---------- cart totals ----------
  const cartMenu = cart.restaurantId ? menuStore.getMenu(restaurantById.get(cart.restaurantId) || { id: cart.restaurantId, cuisine: [] }) : null
  const totals = useMemo(() => applyDeals(cartLinesForDeals(cart), cartMenu?.deals || []), [cart, cartMenu])

  // ---------- speech out ----------
  const say = useCallback(
    (text) => {
      setReply(text || '')
      if (!text) return setStatus('idle')
      if (settings.mode === 'voice' && settings.speakReplies && tts.isSupported()) {
        tts.speak(text, {
          rate: settings.speechRate,
          lang: settings.speechLang,
          onStart: () => setStatus('speaking'),
          onEnd: () => setStatus((s) => (s === 'speaking' ? 'idle' : s)),
        })
        setStatus('speaking')
      } else setStatus('idle')
    },
    [settings.mode, settings.speakReplies, settings.speechRate, settings.speechLang, tts],
  )

  const interrupt = useCallback(() => {
    tts.cancel()
    stt.abort?.()
    setInterim('')
    setStatus('idle')
    logger.event('interrupt')
  }, [tts, stt])

  // ---------- placing orders (always after explicit confirmation) ----------
  const placeOrder = useCallback(
    (inputMode = 'touch') => {
      if (!cart.lines.length) return null
      const order = {
        id: `o-${Date.now().toString(36)}`,
        restaurantId: cart.restaurantId,
        restaurantName: cart.restaurantName,
        cuisine: restaurantById.get(cart.restaurantId)?.cuisine || [],
        items: cart.lines.map((l) => ({ itemId: l.item.id, name: l.item.name, qty: l.qty, price: l.item.price, modifiers: l.modifiers })),
        subtotal: totals.subtotal,
        discount: totals.discount,
        deal: totals.applied?.label || null,
        total: totals.total,
        deliverTo: settings.location?.label || config.origin.name,
        placedAt: new Date().toISOString(),
        status: 'placed',
        simulated: true,
      }
      setOrders(orderStore.add(order))
      dispatchCart({ type: 'clear' })
      setPending(null)
      logger.event('order_placed', { inputMode, detail: `${order.id} total=${order.total}` })
      if (inputMode === 'touch') setReply('')
      navigate(`order/${order.id}`)
      return order
    },
    [cart, totals, restaurantById, settings.location, navigate],
  )

  const cancelOrder = useCallback((id) => {
    setOrders(orderStore.update(id, { status: 'cancelled' }))
    logger.event('order_cancelled', { detail: id })
  }, [])

  // ---------- touch actions (logged as touch) ----------
  const cartAction = useCallback((action, inputMode = 'touch') => {
    dispatchCart(action)
    if (action.type === 'undo') tracker.record({ type: 'undo' })
    logger.event(action.type === 'undo' ? 'undo' : 'cart', { inputMode, detail: `${action.type}${action.item ? ` ${action.item.name}` : ''}${action.qty != null ? ` qty=${action.qty}` : ''}` })
  }, [tracker])

  const setControlsLogged = useCallback((patch, inputMode = 'touch', log = true) => {
    setControls((c) => ({ ...c, ...patch }))
    setShown(config.pageSize)
    if (log) logger.event('filter', { inputMode, detail: JSON.stringify(patch) })
  }, [])

  // Ranking step 3: the AI writes short reasons for the top results (only from the facts we
  // send). Runs in the background; the card shows the rules' reason until it arrives.
  const explainTop = useCallback(
    (results, p) => {
      const top = results.slice(0, 5)
      const seq = ++explainSeq.current
      setAiReasons({})
      if (!top.length || p.source === 'rules' || settingsRef.current.sortBy !== 'ai') return
      const rows = top.map((r) => ({ ...r, price: menuStore.priceOf(r.restaurant), open: isRestaurantOpen(r.restaurant, new Date()) }))
      llm
        .explain(rows, p)
        .then((reasons) => {
          if (seq !== explainSeq.current || !Array.isArray(reasons) || reasons.length !== top.length) return
          setAiReasons(Object.fromEntries(top.map((r, i) => [r.restaurant.id, { text: String(reasons[i]).slice(0, 200), source: p.source }])))
        })
        .catch(() => {}) // reasons are optional: the rules' reason stays
    },
    [llm],
  )

  // ---------- the assistant loop: text in -> understanding -> actions -> reply ----------
  // latest state for the async assistant loop (read after awaiting the LLM)
  const ctxRef = useRef({})
  useLayoutEffect(() => {
    ctxRef.current = { cart, pending, ranked, shown, currentRestaurant, route, totals, controls, voiceFrom, parsed, reply, orders }
  })

  const handleUtterance = useCallback(
    async (text, inputMode = 'text') => {
      const clean = String(text || '').trim()
      if (!clean) return
      setLastHeard(clean)
      setInterim('')
      setStatus('thinking')
      logger.event('input', { inputMode, text: clean })
      const seq = ++utterSeq.current // a newer request makes this one stale
      const c = ctxRef.current
      let p
      try {
        p = await llm.parse(clean, {
          cart: c.cart.lines.map((l) => ({ name: l.item.name, qty: l.qty })),
          pendingConfirmation: !!c.pending,
          pendingQuestion: c.pending ? c.reply : undefined,
          menuItems: c.currentRestaurant ? menuStore.getMenu(c.currentRestaurant).items.map((i) => i.name) : undefined,
          lastIntent: c.parsed?.intent,
        })
      } catch (err) {
        if (seq !== utterSeq.current) return
        logger.event('error', { error: 'parse_failed', detail: err.message })
        return say("Sorry, something went wrong understanding that. Please try again or use the buttons.")
      }
      if (seq !== utterSeq.current) {
        // the user already asked something else: don't let this older answer overwrite it
        logger.event('stale_reply_ignored', { inputMode, detail: clean.slice(0, 60) })
        return
      }
      setBrain({ source: p.source, fellBack: !!p.fellBack })
      const meta = p.meta ? ` model=${p.meta.model} ms=${p.meta.ms} tokens=${p.meta.tokens}` : ''
      logger.event('parse', { inputMode, intent: p.intent, detail: `conf=${p.confidence} src=${p.source}${p.fellBack ? ' fallback' : ''}${meta}` })

      const decision = decide(p, {
        view: c.route.view,
        restaurant: c.currentRestaurant,
        cart: c.cart,
        results: c.ranked.results,
        shown: c.shown,
        getMenu: (r) => menuStore.getMenu(r),
        pending: c.pending,
        cartSummary: c.totals,
        orders: c.orders,
        findRestaurant: (id) => restaurantById.get(id),
        wasSuggested: (key) => suggested.current.has(key),
        suggestions: settingsRef.current.mode === 'voice',
      })

      let replyText = decision.reply
      for (const a of decision.actions) {
        switch (a.type) {
          case 'search': {
            const nextControls = controlsFromFilters(a.parsed.filters)
            setParsed(a.parsed)
            setControls(nextControls)
            setShown(config.pageSize)
            const res = rank(a.parsed, nextControls)
            const n = config.voiceTopN
            setVoiceFrom(n)
            replyText = resultsSummary(res.results, { n, total: res.total, filtersText: describeFilters(a.parsed.filters) })
            if (a.parsed.filters.openNow && res.total) {
              const unknown = res.results.filter((r) => r.flags.includes('hours_unknown')).length
              if (unknown) replyText += ` Note: I only know the opening hours of ${res.total - unknown} of these, so please check the others.`
            }
            if (a.parsed.filters.exclude.length) {
              replyText += ` I can't check ingredients on these sample menus, so mention "no ${a.parsed.filters.exclude[0]}" when you order.`
            }
            if (a.parsed.unsure) replyText = `I'm not completely sure I understood, so here is my best guess. ${replyText}`
            if (res.total === restaurants.length) replyText += ' Tell me a food type or a budget to narrow this down.'
            logger.event('results', { detail: `total=${res.total}` })
            explainTop(res.results, a.parsed)
            break
          }
          case 'showMore': {
            const from = c.voiceFrom
            setShown((s) => Math.max(s, from + config.voiceTopN))
            setVoiceFrom(from + config.voiceTopN)
            replyText = resultsSummary(c.ranked.results, { from, n: config.voiceTopN, total: c.ranked.total })
            break
          }
          case 'open': {
            menuStore.getMenu(a.restaurant)
            const rank = c.ranked.results.findIndex((r) => r.restaurant.id === a.restaurant.id) + 1
            if (!c.currentRestaurant || c.currentRestaurant.id !== a.restaurant.id) {
              logger.event('open_restaurant', { inputMode, detail: `${a.restaurant.id}${rank ? ` rank=${rank}` : ''}` })
            }
            navigate(`r/${a.restaurant.id}`)
            break
          }
          case 'why':
            logger.event('why_open', { inputMode, detail: a.restaurant.id })
            break
          case 'navigate':
            if (a.to === 'home' && c.route.view !== 'home') navigate('')
            else if (a.to !== 'home') navigate(a.to)
            break
          case 'cart':
            dispatchCart(a.action)
            logger.event(a.action.type === 'undo' ? 'undo' : 'cart', { inputMode, detail: `${a.action.type}${a.action.item ? ` ${a.action.item.name}` : ''}` })
            break
          case 'setPending':
            setPending(a.pending)
            break
          case 'placeOrder':
            placeOrder(inputMode)
            break
          case 'stopSpeaking':
            tts.cancel()
            setStatus('idle')
            return
          case 'switchMode':
            setFrustration(null)
            logger.event('frustration_accept', { inputMode, detail: 'voice' })
            updateSettings({ mode: a.mode })
            break
          case 'markSuggested':
            suggested.current.add(a.key)
            logger.event('suggestion_offer', { inputMode, detail: a.key })
            break
          case 'dismissFrustration':
            tracker.dismiss()
            setFrustration(null)
            logger.event('frustration_dismiss', { inputMode })
            break
          default:
        }
      }
      if (decision.error) {
        logger.event('error', { inputMode, error: decision.error })
        setFailures((f) => f + 1)
      } else setFailures(0)

      // feature 5: frustration detection (offer only; never switch by itself)
      if (p.intent === 'undo') tracker.record({ type: 'undo' })
      const f = tracker.record({ type: decision.error ? 'error' : 'success', text: clean })
      const decisionAsks = decision.actions.some((a) => a.type === 'setPending' && a.pending)
      if (f.offer && settingsRef.current.mode === 'voice' && !decisionAsks) {
        setFrustration({ reason: f.reason })
        setPending({ kind: 'offerTouch', actions: [{ type: 'switchMode', mode: 'touch' }], reply: 'Switched to touch controls. Your cart is still here.' })
        logger.event('frustration_offer', { inputMode, detail: f.reason })
        replyText = `${replyText ? `${replyText} ` : ''}This doesn't seem to be going smoothly. Would you like to switch to touch controls? Your cart stays the same. Say yes or no.`
      }
      say(replyText)
    },
    [llm, rank, navigate, placeOrder, say, tts, explainTop, restaurants, restaurantById, tracker, updateSettings],
  )

  // Touch "Order again" (feature 4): same logic as saying "my usual", never places the order
  const reorderFrom = useCallback(
    (kind) => {
      const order = kind === 'usual' ? usualOrder(orders) : lastOrder(orders)
      if (!order) return
      const label = kind === 'usual' ? 'your usual' : 'your last order'
      const out = buildReorder(order, { cart, getMenu: (r) => menuStore.getMenu(r), findRestaurant: (id) => restaurantById.get(id) }, label)
      const run = (actions, reply) => {
        for (const a of actions) {
          if (a.type === 'cart') dispatchCart(a.action)
          if (a.type === 'open') navigate(`r/${a.restaurant.id}`)
        }
        logger.event('reorder', { inputMode: 'touch', detail: `${kind} ${order.restaurantId}` })
        setReply(reply)
      }
      if (out.actions[0]?.type === 'setPending') {
        // replacing a cart from another restaurant: ask first, in the app's own dialog (heuristic #5)
        const pending = out.actions[0].pending
        setConfirmRequest({ message: out.reply, confirmLabel: 'Replace cart', onConfirm: () => run(pending.actions, pending.reply) })
        return
      }
      run(out.actions, out.reply)
    },
    [orders, cart, restaurantById, navigate],
  )

  // ---------- speech in (push-to-talk) ----------
  const startListening = useCallback(() => {
    if (tts.isSpeaking()) tts.cancel() // barge-in: talking interrupts the assistant
    if (!stt.isSupported()) {
      setStatus('error')
      setReply('Voice input is not supported in this browser. Please use Chrome, or type your request.')
      logger.event('error', { inputMode: 'voice', error: 'stt_unsupported' })
      return
    }
    setInterim('')
    setStatus('listening')
    logger.event('listen_start', { inputMode: 'voice' })
    stt.start({
      lang: settings.speechLang,
      onInterim: (t) => setInterim(t),
      onFinal: (t) => handleUtterance(t, 'voice'),
      onError: (e) => {
        // shown AND spoken (someone not looking at the screen still finds out), then the
        // indicator stays on "Problem" until the next try
        let msg = e.message || 'Sorry, I could not hear that.'
        const f = e.code === 'aborted' ? { offer: false } : tracker.record({ type: 'stt_error' })
        if (f.offer) {
          setFrustration({ reason: f.reason })
          logger.event('frustration_offer', { inputMode: 'voice', detail: f.reason })
          msg += ' You can also switch to touch controls with the button below.'
        }
        say(msg)
        if (!tts.isSpeaking()) setStatus('error')
        logger.event('error', { inputMode: 'voice', error: e.code || 'stt_error', detail: e.message })
      },
      onEnd: () => setStatus((s) => (s === 'listening' ? 'idle' : s)),
    })
  }, [stt, tts, settings.speechLang, handleUtterance, say, tracker])

  const stopListening = useCallback(() => stt.stop(), [stt])
  // tap-to-talk: stop by itself after a short silence
  const armAutoStop = useCallback(() => stt.armAutoStop?.(), [stt])

  // when switching to touch-only, silence the assistant
  useEffect(() => {
    if (settings.mode === 'touch') {
      tts.cancel() // its onEnd callback returns the status to idle
      stt.abort?.()
    }
  }, [settings.mode, tts, stt])

  const resetSearch = useCallback(() => {
    setParsed(null)
    setControls(defaultControls())
    setShown(config.pageSize)
    setVoiceFrom(0)
    setReply('')
  }, [])

  return {
    restaurants, restaurantById, origin, settings,
    parsed, controls, setControls: setControlsLogged, resetSearch,
    ranked, shown, setShown,
    cart, cartAction, totals, canUndo: canUndo(cart), cartMenu,
    pending, setPending, placeOrder, cancelOrder, orders,
    status, interim, lastHeard, reply, failures, aiReasons, reorderFrom, confirmRequest, setConfirmRequest,
    frustration, frustrationReason: frustration ? REASONS[frustration.reason] : null,
    acceptTouch: () => {
      logger.event('frustration_accept', { inputMode: 'touch', detail: frustration?.reason })
      setFrustration(null)
      setPending(null)
      updateSettings({ mode: 'touch' })
    },
    dismissFrustration: () => {
      logger.event('frustration_dismiss', { inputMode: 'touch' })
      tracker.dismiss()
      setFrustration(null)
      setPending((p) => (p?.kind === 'offerTouch' ? null : p))
    },
    handleUtterance, startListening, stopListening, armAutoStop, interrupt, say,
    sttName: stt.name, sttInterim: stt.providesInterim !== false, brain,
    currentRestaurant, navigate, route,
  }
}
