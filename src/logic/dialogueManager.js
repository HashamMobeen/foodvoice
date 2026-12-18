// Dialogue manager (basic version, Module 3; extended in Module 5 with missing-slot
// questions and LLM context). PURE: decide(parsed, ctx) -> { actions, reply, error }.
// The React hook applies the actions, so voice, typed text and touch share one logic path.
//
// ctx: {
//   view: 'home'|'menu'|'checkout'|'status'|..., restaurant (open menu or null),
//   cart (cart state), results (ranked list), shown (number shown), voiceTopN,
//   getMenu(restaurant), cartSummary: { total, text }, pending (awaiting yes/no) | null,
//   orders (order history), findRestaurant(id)
// }
// actions: { type: 'search', parsed } | { type: 'showMore' } | { type: 'open', restaurant }
//   | { type: 'navigate', to } | { type: 'cart', action } | { type: 'placeOrder' }
//   | { type: 'setPending', pending } | { type: 'stopSpeaking' }

import { matchItem, CONFIDENT } from './itemMatcher.js'
import { HELP_TEXT, notUnderstood } from './replies.js'
import { describeLine, cartCount } from './cart.js'
import { extractItems } from '../adapters/llm/rules.js'
import { lastOrder, usualOrder, usualCompanions } from './recommendations.js'
import { WHY_RE, whyTarget, whyReply } from './whyQuestion.js'
import { formatDistance } from './geo.js'

/**
 * Feature 4: put a past order (or "the usual") back in the cart. Shared by voice/text
 * ("my usual") and the touch "Order again" button. Never places the order itself.
 */
export function buildReorder(order, ctx, label = 'your last order') {
  const restaurant = ctx.findRestaurant?.(order.restaurantId)
  if (!restaurant) return { actions: [], reply: `I can't find ${order.restaurantName} in the current restaurant list.`, error: 'reorder_failed' }
  const menu = ctx.getMenu(restaurant)
  const entries = []
  const missing = []
  for (const it of order.items) {
    const m = matchItem(it.name, menu.items)
    if (m.item && m.score >= CONFIDENT) entries.push({ item: m.item, qty: it.qty || 1, modifiers: it.modifiers || [] })
    else missing.push(it.name)
  }
  if (!entries.length) return { actions: [], reply: `${restaurant.name}'s menu has changed, so I couldn't find ${label}.`, error: 'reorder_failed' }
  const what = entries.map((e) => `${e.qty} ${e.item.name}`).join(', ')
  const add = [{ type: 'cart', action: { type: 'addMany', restaurant, entries } }, { type: 'open', restaurant }]
  const reply = `Added ${label} from ${restaurant.name}: ${what}.${missing.length ? ` ${missing.join(' and ')} is no longer on the menu.` : ''} Say checkout to order it, or change anything first.`
  if (ctx.cart.lines.length && ctx.cart.restaurantId !== restaurant.id) {
    return {
      actions: [{ type: 'setPending', pending: { kind: 'switchRestaurant', actions: [{ type: 'cart', action: { type: 'clear' } }, ...add], reply } }],
      reply: `Your cart has items from ${ctx.cart.restaurantName}. Replace them with ${label} from ${restaurant.name}?`,
    }
  }
  return { actions: add, reply }
}

function reorder(parsed, ctx) {
  const orders = ctx.orders || []
  const wantsLast = /\b(last|previous|pichli|before|again)\b/i.test(parsed.raw || '')
  const usual = usualOrder(orders)
  const last = lastOrder(orders)
  if (!last) return { actions: [], reply: "I don't see any past orders yet, so I can't repeat one.", error: 'no_history' }
  if (!wantsLast && usual) return buildReorder(usual, ctx, `your usual (you've ordered from there ${usual.timesOrdered} times)`)
  if (!wantsLast && !usual) {
    const r = buildReorder(last, ctx, 'your last order')
    return { ...r, reply: `You don't have a regular order yet, so I used your last one. ${r.reply}` }
  }
  return buildReorder(last, ctx, 'your last order')
}

const ORDINALS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, pehla: 1, pehli: 1, doosra: 2, doosri: 2, teesra: 3, teesri: 3 }

/** "open number 2", "the second one", "go to Biryani Hut" -> a result, or null */
export function findSelection(text, results = []) {
  if (!results.length) return null
  const t = String(text || '').toLowerCase()
  const num = t.match(/\b(?:number|no\.?|#|nambar)\s*(\d{1,2})\b/) || t.match(/^(?:open\s+)?(\d{1,2})$/)
  if (num) return results[Number(num[1]) - 1] || null
  for (const [w, n] of Object.entries(ORDINALS)) if (new RegExp(`\\b${w}\\b( one| wala| wali)?`).test(t) && /\b(open|one|go|select|show|choose|wala|wali|kholo|that|order|place|restaurant)\b/.test(t)) return results[n - 1] || null
  if (/\b(open|go to|show me|select|choose|kholo)\b/.test(t)) {
    const hit = results.find((r) => {
      const name = r.restaurant.name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '')
      return name.length > 2 && t.includes(name)
    })
    if (hit) return hit
  }
  return null
}

/** choose the restaurant whose (simulated) menu best matches the requested items */
/** First place in ranked order (best / nearest first) whose menu has EVERY item. Looks wider
 *  than the visible list, because near campus the top places are mostly cafés. */
function firstRestaurantWithAll(items, ctx, excludeId, limit = 80) {
  for (const r of ctx.results.slice(0, limit)) {
    if (r.restaurant.id === excludeId) continue
    const menu = ctx.getMenu(r.restaurant)
    if (items.every((it) => matchItem(it.name, menu.items).score >= CONFIDENT)) return { restaurant: r.restaurant, menu }
  }
  return null
}

function bestRestaurantFor(items, ctx) {
  const pool = ctx.results.slice(0, 15)
  let best = null
  for (const [rank, r] of pool.entries()) {
    const menu = ctx.getMenu(r.restaurant)
    const score = items.reduce((s, it) => s + matchItem(it.name, menu.items).score, 0) / items.length
    if (score >= 0.4 && (!best || score > best.score + 0.05)) best = { restaurant: r.restaurant, menu, score, rank }
  }
  return best
}

function addItems(parsed, ctx) {
  const actions = []
  let restaurant = ctx.restaurant || null
  let menu = restaurant ? ctx.getMenu(restaurant) : null
  if (!restaurant && ctx.cart.restaurantId) {
    const r = ctx.results.find((x) => x.restaurant.id === ctx.cart.restaurantId)?.restaurant
    if (r) { restaurant = r; menu = ctx.getMenu(r) }
  }
  if (!restaurant) {
    const best = bestRestaurantFor(parsed.items, ctx)
    if (!best) {
      return { actions: [], reply: `I couldn't find ${parsed.items.map((i) => i.name).join(' or ')} on the menus near you. Try searching first, for example "burgers near me".`, error: 'item_not_found' }
    }
    restaurant = best.restaurant
    menu = best.menu
  }

  const added = []
  const unsure = []
  const missing = []
  const entries = []
  for (const it of parsed.items) {
    const m = matchItem(it.name, menu.items)
    if (!m.item) { missing.push({ name: it.name, alternatives: m.alternatives }); continue }
    if (m.score < CONFIDENT) {
      // not sure it's the same dish (e.g. "chicken biryani" vs "Aloo biryani"): don't guess, offer options
      unsure.push({ name: it.name, options: [m.item, ...m.alternatives].slice(0, 3) })
      continue
    }
    entries.push({ item: m.item, qty: it.quantity, modifiers: it.modifiers })
    added.push({ ...it, item: m.item })
  }
  // one request = one cart batch = one undo step
  if (entries.length) actions.push({ type: 'cart', action: { type: 'addMany', restaurant, entries } })

  // the open restaurant lacks some of it, but a nearby one has ALL of it: offer to go there
  // (live test 2026-11-30: "two chicken biryani and a coke" at a pizza place only added the coke)
  if (ctx.restaurant && (missing.length || unsure.length)) {
    const lacking = [...missing, ...unsure].map((m) => m.name)
    const other = firstRestaurantWithAll(parsed.items, ctx, restaurant.id)
    if (other) {
      const there = addItems(parsed, { ...ctx, restaurant: other.restaurant, cart: { ...ctx.cart, lines: [] } })
      const clear = ctx.cart.lines.length && ctx.cart.restaurantId !== other.restaurant.id ? [{ type: 'cart', action: { type: 'clear' } }] : []
      return {
        actions: [{ type: 'setPending', pending: { kind: 'switchRestaurant', actions: [...clear, ...there.actions, { type: 'open', restaurant: other.restaurant }], reply: there.reply } }],
        reply: `${restaurant.name} doesn't have ${lacking.join(' or ')}. ${other.restaurant.name} nearby has everything you asked for. Order there instead${clear.length ? ' and start a new cart' : ''}?`,
        error: 'item_not_found',
      }
    }
  }

  const parts = []
  if (added.length) parts.push(`Added ${added.map((a) => `${a.quantity} ${a.item.name}${a.modifiers.length ? `, ${a.modifiers.join(', ')}` : ''}`).join(' and ')} from ${restaurant.name}.`)
  if (unsure.length) parts.push(unsure.map((u) => `I couldn't find exactly "${u.name}" at ${restaurant.name}. Closest: ${u.options.map((o) => o.name).join(', ')}. Say "add one" and the name if you want one.`).join(' '))
  if (missing.length) parts.push(missing.map((m) => `I couldn't find "${m.name}" at ${restaurant.name}${m.alternatives.length ? `. Closest: ${m.alternatives.slice(0, 2).map((a) => a.name).join(' or ')}` : ''}.`).join(' '))
  if (!actions.length) return { actions: ctx.restaurant ? [] : [{ type: 'open', restaurant }], reply: parts.join(' '), error: unsure.length ? 'item_unsure' : 'item_not_found' }

  // switching restaurant would replace a non-empty cart: ask first
  if (ctx.cart.lines.length && ctx.cart.restaurantId !== restaurant.id) {
    return {
      actions: [{ type: 'setPending', pending: { kind: 'switchRestaurant', actions: [{ type: 'cart', action: { type: 'clear' } }, ...actions, { type: 'open', restaurant }], reply: parts.join(' ') } }],
      reply: `Your cart has items from ${ctx.cart.restaurantName}. Start a new cart from ${restaurant.name} instead?`,
    }
  }
  if (!ctx.restaurant || ctx.restaurant.id !== restaurant.id) actions.push({ type: 'open', restaurant })
  // feature 6: "you usually get fries with this" (only from real order-history patterns)
  const suggestion = ctx.suggestions === false ? null : proactiveSuggestion(entries, menu, restaurant, ctx)
  if (suggestion) {
    actions.push({ type: 'setPending', pending: suggestion.pending }, { type: 'markSuggested', key: suggestion.key })
    parts.push(suggestion.question)
  } else parts.push('Say checkout when you are ready.')
  return { actions, reply: parts.join(' '), error: missing.length ? 'item_not_found' : unsure.length ? 'item_unsure' : null }
}

const sameDish = (a, b) => matchItem(a, [{ id: 'x', name: b }]).score >= CONFIDENT

/** Exported for tests. Returns { key, question, pending } or null. */
export function proactiveSuggestion(entries, menu, restaurant, ctx) {
  const inCart = new Set([...(ctx.cart?.lines || []).map((l) => l.item.id), ...entries.map((e) => e.item.id)])
  for (const e of entries.filter((x) => x.item.category === 'main')) {
    for (const c of usualCompanions(e.item.name, ctx.orders || [], sameDish)) {
      const m = matchItem(c.name, menu.items)
      if (!m.item || m.score < CONFIDENT || inCart.has(m.item.id)) continue
      const key = `${restaurant.id}:${e.item.id}:${m.item.id}`
      if (ctx.wasSuggested?.(key)) continue
      return {
        key,
        question: `You usually get ${m.item.name} with ${e.item.name} (${c.timesWith} of ${c.timesItem} times). Add one for PKR ${m.item.price}?`,
        pending: { kind: 'suggestion', actions: [{ type: 'cart', action: { type: 'add', restaurant, item: m.item, qty: 1 } }], reply: `Added ${m.item.name}. Say checkout when you are ready.` },
      }
    }
  }
  return null
}

function findCartLine(parsed, cart) {
  if (parsed.items?.length) {
    const m = matchItem(parsed.items[0].name, cart.lines.map((l) => l.item))
    if (m.item) return cart.lines.find((l) => l.item.id === m.item.id)
  }
  return cart.lines.find((l) => l.item.id === cart.lastChangedItemId) || cart.lines[cart.lines.length - 1] || null
}

// A yes/no question nobody answered must not be answered by a later, unrelated "yes".
const SOFT_QUESTIONS = new Set(['suggestion', 'offerTouch', 'slot_item'])

export function decide(parsed, ctx) {
  const out = decideInner(parsed, ctx)
  const answered = ['confirm', 'deny'].includes(parsed.intent)
  const setsPending = out.actions.some((a) => a.type === 'setPending')
  if (ctx.pending && SOFT_QUESTIONS.has(ctx.pending.kind) && !answered && !setsPending) {
    return { ...out, actions: [{ type: 'setPending', pending: null }, ...out.actions] }
  }
  return out
}

function decideInner(parsed, ctx) {
  const intent = parsed.intent
  const raw = parsed.raw || ''

  // pending "which item?" question after an ambiguous correction
  if (ctx.pending?.kind === 'clarifyQty') {
    const options = ctx.cart.lines.filter((l) => ctx.pending.itemIds.includes(l.item.id))
    const t = raw.toLowerCase()
    const ord = Object.entries(ORDINALS).find(([w]) => new RegExp(`\\b${w}\\b`).test(t))
    const pick = ord ? options[ord[1] - 1] : options.find((l) => l.item.id === matchItem(raw, options.map((o) => o.item)).item?.id)
    if (pick) {
      return {
        actions: [{ type: 'setPending', pending: null }, { type: 'cart', action: { type: 'setQty', itemId: pick.item.id, qty: ctx.pending.quantity } }],
        reply: `Changed to ${ctx.pending.quantity} ${pick.item.name}.`,
      }
    }
    if (!['search', 'add_items', 'checkout', 'undo', 'stop', 'help', 'remove_item'].includes(intent)) {
      return { actions: [{ type: 'setPending', pending: null }], reply: `Sorry, I still don't know which one. Please use the + and − buttons in your cart.`, error: 'unclear_correction' }
    }
    // the user moved on to something else: drop the question and carry on below
  }

  // pending "what would you like to add?" (missing slot)
  if (ctx.pending?.kind === 'slot_item' && ['add_items', 'search', 'unknown', 'deny'].includes(intent)) {
    if (intent === 'deny') return { actions: [{ type: 'setPending', pending: null }], reply: 'Okay, nothing added.' }
    const items = parsed.items.length ? parsed.items : extractItems(raw.toLowerCase().replace(/[^a-z0-9\s,]/g, ' '))
    if (items.length) {
      const out = addItems({ ...parsed, intent: 'add_items', items }, ctx)
      return { ...out, actions: [{ type: 'setPending', pending: null }, ...out.actions] }
    }
  }

  // pending yes/no question takes priority
  if (ctx.pending && (intent === 'confirm' || intent === 'deny')) {
    const kind = ctx.pending.kind
    if (intent === 'deny') {
      const replies = {
        placeOrder: 'Okay, I have not placed the order. You can keep editing.',
        offerTouch: "Okay, let's keep going by voice.",
        suggestion: 'Okay, nothing added.',
      }
      return { actions: [{ type: 'setPending', pending: null }, ...(kind === 'offerTouch' ? [{ type: 'dismissFrustration' }] : [])], reply: replies[kind] || 'Okay, I kept your cart as it was.' }
    }
    if (kind === 'placeOrder') return { actions: [{ type: 'setPending', pending: null }, { type: 'placeOrder' }], reply: 'Order placed. You can follow it on the status screen.' }
    if (ctx.pending.actions) return { actions: [{ type: 'setPending', pending: null }, ...ctx.pending.actions], reply: ctx.pending.reply }
  }

  // "why this place?" / "why C3 Cafe?"
  if (['unknown', 'search', 'help', 'more', 'confirm', 'deny'].includes(intent) && WHY_RE.test(raw)) {
    const hit = whyTarget(raw, ctx.results, ctx.restaurant)
    if (!hit) return { actions: [], reply: 'Search for food first, then ask me why I suggested a place.', error: 'nothing_to_explain' }
    return { actions: [{ type: 'why', restaurant: hit.restaurant }], reply: whyReply(hit, ctx.results.indexOf(hit) + 1, formatDistance(hit.distanceM)) }
  }

  // selecting a result by number or name ("open number 2", "the second one")
  if (['search', 'unknown', 'more', 'confirm'].includes(intent) || (intent === 'add_items' && !parsed.items.length)) {
    const sel = findSelection(raw, ctx.results)
    if (sel) return { actions: [{ type: 'open', restaurant: sel.restaurant }], reply: `Opening ${sel.restaurant.name}. Tell me what to add, for example "add one ${ctx.getMenu(sel.restaurant).items[0].name}".` }
  }

  switch (intent) {
    case 'stop':
      return { actions: [{ type: 'stopSpeaking' }], reply: null }
    case 'reorder':
      return reorder(parsed, ctx)
    case 'help':
      return { actions: [], reply: HELP_TEXT }
    case 'search':
      return { actions: [{ type: 'search', parsed }, { type: 'navigate', to: 'home' }], reply: null } // reply built from results by the hook
    case 'more':
      return { actions: [{ type: 'showMore' }, { type: 'navigate', to: 'home' }], reply: null }
    case 'add_items':
      if (!parsed.items.length) return { actions: [{ type: 'setPending', pending: { kind: 'slot_item' } }], reply: 'What would you like to add?', error: 'missing_items' }
      return addItems(parsed, ctx)
    case 'correction': {
      if (!ctx.cart.lines.length) return { actions: [], reply: 'Your cart is empty, so there is nothing to change yet.', error: 'nothing_to_correct' }
      const batch = (ctx.cart.lastBatchIds || []).filter((id) => ctx.cart.lines.some((l) => l.item.id === id))
      if (parsed.quantity != null && !parsed.items.length && batch.length > 1) {
        // "two zinger burgers and a Pepsi" ... "make that three": three of WHICH? Ask instead of guessing.
        const names = batch.map((id) => ctx.cart.lines.find((l) => l.item.id === id).item.name)
        return {
          actions: [{ type: 'setPending', pending: { kind: 'clarifyQty', quantity: parsed.quantity, itemIds: batch } }],
          reply: `${parsed.quantity} of which: ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}?`,
        }
      }
      const line = findCartLine(parsed, ctx.cart)
      if (parsed.quantity != null && line) {
        return { actions: [{ type: 'cart', action: { type: 'setQty', itemId: line.item.id, qty: parsed.quantity } }], reply: `Changed to ${parsed.quantity} ${line.item.name}.` }
      }
      if (parsed.items.length && line) {
        // "no, make that a pizza": replace the last line
        const menu = ctx.getMenu({ id: ctx.cart.restaurantId, ...(ctx.restaurant || {}) })
        const m = ctx.restaurant ? matchItem(parsed.items[0].name, menu.items) : { item: null }
        // never swap in a look-alike dish (pilot: "zinger burger" must not become "grilled chicken burger")
        if (m.item && m.score < CONFIDENT) return { actions: [], reply: `There is no exact "${parsed.items[0].name}" on this menu. The closest is ${m.item.name}. Say "add one ${m.item.name}" if you want it.`, error: 'item_unsure' }
        if (m.item) return { actions: [{ type: 'cart', action: { type: 'remove', itemId: line.item.id } }, { type: 'cart', action: { type: 'add', restaurant: ctx.restaurant, item: m.item, qty: parsed.items[0].quantity || line.qty } }], reply: `Replaced ${line.item.name} with ${m.item.name}.` }
      }
      return { actions: [], reply: 'What should I change it to? For example, "make that three".', error: 'unclear_correction' }
    }
    case 'remove_item': {
      if (!ctx.cart.lines.length) return { actions: [], reply: 'Your cart is already empty.' }
      const line = findCartLine(parsed, ctx.cart)
      return { actions: [{ type: 'cart', action: { type: 'remove', itemId: line.item.id } }], reply: `Removed ${line.item.name}. Say undo to bring it back.` }
    }
    case 'undo': {
      if (!ctx.cart.past.length) return { actions: [], reply: 'There is nothing to undo.' }
      const prev = ctx.cart.past[ctx.cart.past.length - 1]
      const now = prev.lines.length ? `Your cart now has ${prev.lines.map(describeLine).join(', ')}.` : 'Your cart is now empty.'
      return { actions: [{ type: 'cart', action: { type: 'undo' } }], reply: `Undone. ${now}` }
    }
    case 'checkout': {
      if (!cartCount(ctx.cart)) return { actions: [], reply: 'Your cart is empty. Add something first.', error: 'empty_cart' }
      const items = ctx.cart.lines.map(describeLine).join(', ')
      return {
        actions: [{ type: 'navigate', to: 'checkout' }, { type: 'setPending', pending: { kind: 'placeOrder' } }],
        reply: `Your order from ${ctx.cart.restaurantName}: ${items}. Total ${ctx.cartSummary?.total ?? ''} rupees. Shall I place it? Say yes or no.`,
      }
    }
    case 'confirm':
      return { actions: [], reply: 'There is nothing to confirm right now.' }
    case 'deny':
      return { actions: [], reply: 'Okay.' }
    default:
      // a vague meal request: ask for the missing details instead of just failing
      if (/\b(dinner|lunch|breakfast|family|colleagues|party|khana)\b/i.test(raw))
        return { actions: [], reply: 'What kind of food would you like, and what is your budget? For example, "desi food within 3 km" or "biryani under 800".', error: 'missing_details' }
      return { actions: [], reply: notUnderstood(raw), error: 'not_understood' }
  }
}
