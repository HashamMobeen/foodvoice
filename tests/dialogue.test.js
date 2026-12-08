import { describe, it, expect } from 'vitest'
import { cartReducer, emptyCart, cartCount } from '../src/logic/cart.js'
import { matchItem } from '../src/logic/itemMatcher.js'
import { decide, findSelection } from '../src/logic/dialogueManager.js'
import { parseSync } from '../src/adapters/llm/rules.js'
import { logger, toCSV, summarizeTasks } from '../src/logic/logger.js'

// synthetic test restaurants + menus (not real data)
const R = { id: 'test-1', name: 'Test Burger Place' }
const R2 = { id: 'test-2', name: 'Test Pizza Place' }
const menus = {
  'test-1': {
    items: [
      { id: 'z', name: 'Zinger burger', category: 'main', price: 550 },
      { id: 'f', name: 'Regular fries', category: 'side', price: 250 },
      { id: 'd', name: 'Soft drink (345 ml)', category: 'drink', price: 120 },
    ],
  },
  'test-2': { items: [{ id: 'p', name: 'Chicken tikka pizza (medium)', category: 'main', price: 1300 }] },
}
const getMenu = (r) => menus[r.id]
const results = [{ restaurant: R, distanceM: 500 }, { restaurant: R2, distanceM: 900 }]
const ctxBase = (over = {}) => ({ view: 'home', restaurant: null, cart: emptyCart(), results, shown: 8, getMenu, pending: null, cartSummary: { total: 0 }, ...over })
const apply = (cart, actions) => actions.filter((a) => a.type === 'cart').reduce((c, a) => cartReducer(c, a.action), cart)

describe('cart with undo', () => {
  it('adds, merges, changes qty and undoes step by step', () => {
    let c = emptyCart()
    c = cartReducer(c, { type: 'add', restaurant: R, item: menus['test-1'].items[0], qty: 2 })
    c = cartReducer(c, { type: 'add', restaurant: R, item: menus['test-1'].items[0], qty: 1 })
    expect(cartCount(c)).toBe(3)
    c = cartReducer(c, { type: 'setQty', itemId: 'z', qty: 5 })
    expect(cartCount(c)).toBe(5)
    c = cartReducer(c, { type: 'undo' })
    expect(cartCount(c)).toBe(3)
    c = cartReducer(c, { type: 'undo' })
    c = cartReducer(c, { type: 'undo' })
    expect(cartCount(c)).toBe(0)
    expect(cartReducer(c, { type: 'undo' })).toBe(c)
  })
  it('switching restaurant replaces the cart (and can be undone)', () => {
    let c = cartReducer(emptyCart(), { type: 'add', restaurant: R, item: menus['test-1'].items[0] })
    c = cartReducer(c, { type: 'add', restaurant: R2, item: menus['test-2'].items[0] })
    expect(c.restaurantId).toBe('test-2')
    expect(c.lines).toHaveLength(1)
    expect(cartReducer(c, { type: 'undo' }).restaurantId).toBe('test-1')
  })
})

describe('item matcher', () => {
  const items = menus['test-1'].items
  it('matches names, plurals and brand synonyms', () => {
    expect(matchItem('zinger burgers', items).item.id).toBe('z')
    expect(matchItem('pepsi', items).item.id).toBe('d')
    expect(matchItem('chips', items).item.id).toBe('f')
  })
  it('admits when nothing matches', () => {
    expect(matchItem('sushi', items).item).toBeNull()
  })
})

describe('dialogue manager', () => {
  it('"two zinger burgers and a Pepsi" adds both from the best matching restaurant', () => {
    const out = decide(parseSync('two zinger burgers and a Pepsi'), ctxBase())
    const cart = apply(emptyCart(), out.actions)
    expect(cart.lines.map((l) => [l.item.id, l.qty])).toEqual([['z', 2], ['d', 1]])
    expect(out.actions.some((a) => a.type === 'open' && a.restaurant.id === 'test-1')).toBe(true)
  })
  it('"no, make that three" corrects the last item', () => {
    let cart = apply(emptyCart(), decide(parseSync('two zinger burgers'), ctxBase()).actions)
    const out = decide(parseSync('no, make that three'), ctxBase({ cart, restaurant: R }))
    cart = apply(cart, out.actions)
    expect(cart.lines[0].qty).toBe(3)
  })
  it('asks "three of which?" when the last request added several items, then applies the answer', () => {
    let cart = apply(emptyCart(), decide(parseSync('two zinger burgers and a Pepsi'), ctxBase()).actions)
    const ask = decide(parseSync('no, make that three'), ctxBase({ cart, restaurant: R }))
    expect(ask.reply).toMatch(/3 of which/)
    const pending = ask.actions.find((a) => a.type === 'setPending').pending
    expect(apply(cart, ask.actions)).toBe(cart) // nothing changed yet
    const answer = decide(parseSync('the burgers'), ctxBase({ cart, restaurant: R, pending }))
    cart = apply(cart, answer.actions)
    expect(cart.lines.find((l) => l.item.id === 'z').qty).toBe(3)
    expect(cart.lines.find((l) => l.item.id === 'd').qty).toBe(1)
  })
  it('undo removes a whole multi-item request in one step', () => {
    let cart = apply(emptyCart(), decide(parseSync('two zinger burgers and a Pepsi'), ctxBase()).actions)
    cart = cartReducer(cart, { type: 'undo' })
    expect(cart.lines).toHaveLength(0)
  })
  it('checkout asks for confirmation; only "yes" places the order', () => {
    const cart = apply(emptyCart(), decide(parseSync('one zinger burger'), ctxBase()).actions)
    const co = decide(parseSync('checkout'), ctxBase({ cart, cartSummary: { total: 550 } }))
    expect(co.actions.find((a) => a.type === 'setPending').pending.kind).toBe('placeOrder')
    expect(co.actions.some((a) => a.type === 'placeOrder')).toBe(false)
    const yes = decide(parseSync('yes'), ctxBase({ cart, pending: { kind: 'placeOrder' } }))
    expect(yes.actions.some((a) => a.type === 'placeOrder')).toBe(true)
    const no = decide(parseSync('no'), ctxBase({ cart, pending: { kind: 'placeOrder' } }))
    expect(no.actions.some((a) => a.type === 'placeOrder')).toBe(false)
  })
  it('asks before replacing a cart from another restaurant', () => {
    const cart = apply(emptyCart(), decide(parseSync('one zinger burger'), ctxBase()).actions)
    const out = decide(parseSync('add a chicken tikka pizza'), ctxBase({ cart, results: [results[1]] }))
    expect(out.actions[0]).toMatchObject({ type: 'setPending' })
    expect(out.reply).toMatch(/new cart/)
  })
  it('selects results by number, ordinal or name', () => {
    expect(findSelection('open number 2', results).restaurant.id).toBe('test-2')
    expect(findSelection('the first one', results).restaurant.id).toBe('test-1')
    expect(findSelection('open test pizza place', results).restaurant.id).toBe('test-2')
  })
  it('does not add a different dish when unsure; offers the closest instead', () => {
    const out = decide(parseSync('add a chicken burger'), ctxBase({ restaurant: R }))
    expect(apply(emptyCart(), out.actions).lines).toHaveLength(0)
    expect(out.error).toBe('item_unsure')
    expect(out.reply).toMatch(/Closest: Zinger burger/)
  })
  it('undo says what the cart looks like afterwards', () => {
    const cart = apply(emptyCart(), decide(parseSync('two zinger burgers'), ctxBase()).actions)
    expect(decide(parseSync('undo'), ctxBase({ cart })).reply).toMatch(/now empty/)
  })
  it('is honest about unknown requests and missing items', () => {
    expect(decide(parseSync('blorf'), ctxBase()).error).toBe('not_understood')
    expect(decide(parseSync('add sushi'), ctxBase()).error).toBe('item_not_found')
  })
})

describe('logger', () => {
  it('tracks a task with errors, retries and CSV export', () => {
    logger.clear()
    logger.setParticipant('P01')
    logger.startTask('T1', { mode: 'voice', sort: 'ai' })
    logger.event('input', { inputMode: 'voice', text: 'blorf' })
    logger.event('error', { error: 'not_understood' })
    logger.event('input', { inputMode: 'text', text: '=cmd' })
    logger.endTask('success')
    const [row] = summarizeTasks(logger.all())
    expect(row).toMatchObject({ participant: 'P01', task: 'T1', mode: 'voice', inputs: 2, voice: 1, text: 1, errors: 1, retries: 1, outcome: 'success' })
    const csv = toCSV(logger.all())
    expect(csv.split('\r\n')[0]).toMatch(/^ts,participant,task/)
    expect(csv).toContain("'=cmd") // spreadsheet formula injection neutralised
  })
})
