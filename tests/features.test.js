// AI features 4-7 (Module 6). Synthetic restaurants/orders; NEW Urdu sentences (not the bake-off set).
import { describe, it, expect } from 'vitest'
import { usualOrder, lastOrder, usualCompanions } from '../src/logic/recommendations.js'
import { decide, proactiveSuggestion } from '../src/logic/dialogueManager.js'
import { createFrustrationTracker } from '../src/logic/frustration.js'
import { parseSync } from '../src/adapters/llm/rules.js'
import { cartReducer, emptyCart } from '../src/logic/cart.js'
import { transliterateUrdu, numberPhrasesToDigits } from '../src/logic/urdu.js'

const R = { id: 'r1', name: 'Test Burger Place' }
const menu = {
  items: [
    { id: 'z', name: 'Zinger burger', category: 'main', price: 550 },
    { id: 'f', name: 'Regular fries', category: 'side', price: 250 },
    { id: 'd', name: 'Soft drink (345 ml)', category: 'drink', price: 120 },
  ],
}
const order = (id, items, day, rid = 'r1', name = 'Test Burger Place') => ({ id, restaurantId: rid, restaurantName: name, items, placedAt: `2026-11-${String(day).padStart(2, '0')}T12:00:00Z`, status: 'delivered' })
const z = { name: 'Zinger burger', qty: 1 }
const f = { name: 'Regular fries', qty: 1 }
const orders = [order('o1', [z, f], 1), order('o2', [z, f], 5), order('o3', [z], 9), order('o4', [{ name: 'Chicken biryani', qty: 2 }], 12, 'r2', 'Test Biryani')]
const ctx = (over = {}) => ({ restaurant: null, cart: emptyCart(), results: [{ restaurant: R }], getMenu: () => menu, pending: null, cartSummary: {}, orders, findRestaurant: (id) => (id === 'r1' ? R : null), ...over })
const apply = (cart, actions) => actions.filter((a) => a.type === 'cart').reduce((c, a) => cartReducer(c, a.action), cart)

describe('feature 4: recommendations and "my usual"', () => {
  it('finds the usual (most frequent place + combination) and the last order', () => {
    expect(usualOrder(orders)).toMatchObject({ restaurantId: 'r1', timesOrdered: 3, items: [z, f] })
    expect(lastOrder(orders).id).toBe('o4')
    expect(usualOrder([orders[0]])).toBeNull() // one order is not a habit
  })
  it('"order my usual" fills the cart (does not place the order) and says why', () => {
    const out = decide(parseSync('order my usual'), ctx())
    expect(out.actions.some((a) => a.type === 'placeOrder')).toBe(false)
    expect(apply(emptyCart(), out.actions).lines.map((l) => l.item.id)).toEqual(['z', 'f'])
    expect(out.reply).toMatch(/your usual .*3 times/)
  })
  it('is honest when there is no history', () => {
    expect(decide(parseSync('same as last time'), ctx({ orders: [] })).reply).toMatch(/don't see any past orders/)
  })
  it('"what should I eat?" is a search that leans on history', () => {
    const p = parseSync('what should I eat?')
    expect(p.intent).toBe('search')
    expect(p.weights.history).toBeGreaterThan(0.2)
  })
})

describe('feature 5: frustration detection', () => {
  it('offers touch mode after three misunderstandings in a row, then stays quiet for a while', () => {
    let t = 0
    const tr = createFrustrationTracker({ now: () => t })
    expect(tr.record({ type: 'error', text: 'a' }).offer).toBe(false)
    expect(tr.record({ type: 'error', text: 'b' }).offer).toBe(false)
    expect(tr.record({ type: 'error', text: 'c' })).toMatchObject({ offer: true, reason: 'repeated_misunderstanding' })
    for (const x of ['d', 'e', 'f']) tr.record({ type: 'error', text: x })
    expect(tr.record({ type: 'error', text: 'g' }).offer).toBe(false) // cooldown
    t = 4 * 60 * 1000 // cooldown over and still failing: offer again straight away
    expect(tr.record({ type: 'error', text: 'h' }).offer).toBe(true)
  })
  it('notices "no no" after a mistake, repeated requests, many undos and mic trouble', () => {
    const tr1 = createFrustrationTracker()
    tr1.record({ type: 'error', text: 'zinger' })
    expect(tr1.record({ type: 'success', text: 'no no not that' }).reason).toBe('negative_words')
    const tr2 = createFrustrationTracker()
    tr2.record({ type: 'error', text: 'two zinger burgers' })
    expect(tr2.record({ type: 'error', text: 'two zinger burgers!' }).reason).toBe('repeated_request')
    const tr3 = createFrustrationTracker()
    tr3.record({ type: 'undo' })
    tr3.record({ type: 'undo' })
    expect(tr3.record({ type: 'undo' }).reason).toBe('many_undos')
    const tr4 = createFrustrationTracker()
    tr4.record({ type: 'stt_error' })
    expect(tr4.record({ type: 'stt_error' }).reason).toBe('voice_trouble')
  })
  it('a plain "no" to a question is not frustration', () => {
    const tr = createFrustrationTracker()
    tr.record({ type: 'success', text: 'checkout' })
    expect(tr.record({ type: 'success', text: 'no' }).offer).toBe(false)
  })
  it('accepting by voice switches mode; declining dismisses', () => {
    const pending = { kind: 'offerTouch', actions: [{ type: 'switchMode', mode: 'touch' }], reply: 'Switched.' }
    expect(decide(parseSync('yes'), ctx({ pending })).actions.map((a) => a.type)).toEqual(['setPending', 'switchMode'])
    expect(decide(parseSync('no'), ctx({ pending })).actions.map((a) => a.type)).toContain('dismissFrustration')
  })
})

describe('feature 6: proactive suggestions', () => {
  it('learns "fries with zinger" from history (2 of 3 times)', () => {
    expect(usualCompanions('Zinger burger', orders)).toEqual([{ name: 'Regular fries', timesWith: 2, timesItem: 3 }])
  })
  it('asks once after adding a zinger burger; "yes" adds the fries', () => {
    const out = decide(parseSync('add one zinger burger'), ctx({ restaurant: R }))
    expect(out.reply).toMatch(/You usually get Regular fries with Zinger burger \(2 of 3 times\)/)
    const pending = out.actions.find((a) => a.type === 'setPending').pending
    const cart = apply(emptyCart(), out.actions)
    const yes = decide(parseSync('yes'), ctx({ restaurant: R, cart, pending }))
    expect(apply(cart, yes.actions).lines.map((l) => l.item.id)).toEqual(['z', 'f'])
  })
  it('does not repeat, does not suggest what is already in the cart, and is off in touch mode', () => {
    const key = 'r1:z:f'
    expect(proactiveSuggestion([{ item: menu.items[0], qty: 1 }], menu, R, { orders, wasSuggested: (k) => k === key })).toBeNull()
    expect(proactiveSuggestion([{ item: menu.items[0], qty: 1 }, { item: menu.items[1], qty: 1 }], menu, R, { orders })).toBeNull()
    expect(decide(parseSync('add one zinger burger'), ctx({ restaurant: R, suggestions: false })).reply).not.toMatch(/usually/)
  })
  it('an unanswered suggestion is dropped by the next unrelated request', () => {
    const pending = { kind: 'suggestion', actions: [], reply: '' }
    expect(decide(parseSync('pizza near me'), ctx({ pending })).actions[0]).toEqual({ type: 'setPending', pending: null })
  })
})

describe('feature 7: Urdu script and Roman Urdu (rules fallback, new sentences)', () => {
  it('reads Urdu digits and number phrases', () => {
    expect(transliterateUrdu('۵۰۰')).toBe('500')
    expect(numberPhrasesToDigits('paanch sau se kam')).toBe('500 se kam')
    expect(numberPhrasesToDigits('dedh hazar tak')).toBe('1500 tak')
  })
  it('understands Urdu-script searches and orders', () => {
    expect(parseSync('سستا پیزا قریب').filters).toMatchObject({ priceLevel: 'low', nearMe: true, cuisine: ['pizza'] })
    const add = parseSync('ایک چکن بریانی اور دو پیپسی')
    expect(add.intent).toBe('add_items')
    expect(add.items).toEqual([{ name: 'chicken biryani', quantity: 1, modifiers: [] }, { name: 'pepsi', quantity: 2, modifiers: [] }])
    expect(parseSync('کوئی تیکھا کھانا ابھی کھلا ہو').filters).toMatchObject({ spicy: true, openNow: true })
    expect(parseSync('ایک چکن بریانی').language).toBe('ur')
  })
  it('understands Roman Urdu corrections, budgets and modifiers', () => {
    expect(parseSync('teen kar do')).toMatchObject({ intent: 'correction', quantity: 3 })
    expect(parseSync('تین کر دو')).toMatchObject({ intent: 'correction', quantity: 3 })
    expect(parseSync('dedh hazar se kam mein karahi').filters.maxPrice).toBe(1500)
    expect(parseSync('bina pyaz shawarma chahiye').items[0].modifiers).toEqual(['no onion'])
  })
})
