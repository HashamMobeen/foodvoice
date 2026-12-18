// Regressions from the pilot session (18 Dec 2026), using the participant's own phrases.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { decide } from '../src/logic/dialogueManager.js'
import { createWebSpeechAdapter } from '../src/adapters/stt/webspeech.js'
import { emptyCart, cartReducer } from '../src/logic/cart.js'

const result = (id, name) => ({ restaurant: { id, name }, score: 0.7, distanceM: 800, flags: ['hours_unknown'], breakdown: [{ factor: 'distance', contribution: 0.4 }, { factor: 'price', contribution: 0.2 }] })
const results = [result('a', 'Desi Dhaba'), result('b', 'C3 Cafe')]
const menu = { items: [{ id: 'g', name: 'Grilled chicken burger', price: 660, category: 'main' }, { id: 'p', name: 'Chicken patty burger', price: 490, category: 'main' }] }
const ctx = (over = {}) => ({ results, restaurant: null, cart: emptyCart(), pending: null, orders: [], getMenu: () => menu, ...over })
const said = (raw, intent = 'unknown', extra = {}) => ({ raw, intent, items: [], quantity: null, ...extra })

describe('"why this place?" by voice (task T4)', () => {
  it.each(['why this place', 'why did you suggest this', 'kyun yeh'])('%s explains the top result', (raw) => {
    const out = decide(said(raw), ctx())
    expect(out.error).toBeFalsy()
    expect(out.reply).toContain('Desi Dhaba is number 1')
    expect(out.actions).toEqual([{ type: 'why', restaurant: results[0].restaurant }])
  })

  it('accepts the misheard "Y C3 Cafe" and explains that place', () => {
    expect(decide(said('Y C3 Cafe'), ctx()).reply).toContain('C3 Cafe is number 2')
  })

  it('"order at the first place you found" opens number 1', () => {
    const out = decide(said('order at the first place you found for the family dinner'), ctx())
    expect(out.actions[0]).toMatchObject({ type: 'open', restaurant: { id: 'a' } })
  })

  it('a vague "order family dinner" asks for details', () => {
    expect(decide(said('order family dinner'), ctx()).error).toBe('missing_details')
  })
})

describe('no look-alike swaps (task T2)', () => {
  it('does not turn "zinger burger" into a grilled chicken burger', () => {
    const restaurant = { id: 'a', name: 'Desi Dhaba' }
    const cart = cartReducer(emptyCart(), { type: 'add', restaurant, item: menu.items[1], qty: 2 })
    const out = decide(said('not that, zinger burger', 'correction', { items: [{ name: 'zinger burger', quantity: 1, modifiers: [] }] }), ctx({ restaurant, cart }))
    expect(out.actions).toEqual([])
    expect(out.reply).toContain('no exact "zinger burger"')
  })
})

describe('mic state on the second recording', () => {
  afterEach(() => delete globalThis.window)

  it('starting again does not replay the old onEnd', () => {
    let rec
    globalThis.window = {
      SpeechRecognition: class {
        constructor() {
          rec = this
        }
        start() {}
        stop() {}
        abort() {}
      },
    }
    const stt = createWebSpeechAdapter()
    const first = vi.fn()
    stt.start({ onEnd: first })
    rec.onend()
    stt.start({ onEnd: vi.fn() })
    expect(first).toHaveBeenCalledTimes(1)
    stt.abort()
  })
})
