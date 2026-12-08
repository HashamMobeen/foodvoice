// Cart state with UNDO. Pure reducer (no React) so it is unit-testable and shared by
// touch, typed and voice input. One restaurant per cart (like real delivery apps).
//
// state: { restaurantId, restaurantName, lines: [{ item, qty, modifiers }], past: [snapshot], lastChangedItemId }
// actions:
//   { type: 'add', restaurant, item, qty=1, modifiers=[] }      // switching restaurant replaces the cart (undoable)
//   { type: 'setQty', itemId, qty }                             // qty 0 removes
//   { type: 'remove', itemId }
//   { type: 'clear' }
//   { type: 'undo' }

const MAX_UNDO = 30

export const emptyCart = () => ({ restaurantId: null, restaurantName: null, lines: [], past: [], lastChangedItemId: null, lastBatchIds: [] })

const snapshot = (s) => ({ restaurantId: s.restaurantId, restaurantName: s.restaurantName, lines: s.lines, lastChangedItemId: s.lastChangedItemId, lastBatchIds: s.lastBatchIds || [] })
const withPast = (prev, next) => ({ ...next, past: [...prev.past, snapshot(prev)].slice(-MAX_UNDO) })

export function cartReducer(state, action) {
  switch (action.type) {
    case 'add': {
      const { restaurant, item } = action
      const qty = Math.max(1, Math.round(action.qty || 1))
      const modifiers = action.modifiers || []
      const sameRestaurant = state.restaurantId === restaurant.id
      const lines = sameRestaurant ? state.lines : []
      const i = lines.findIndex((l) => l.item.id === item.id && sameMods(l.modifiers, modifiers))
      const nextLines =
        i >= 0 ? lines.map((l, j) => (j === i ? { ...l, qty: l.qty + qty } : l)) : [...lines, { item, qty, modifiers }]
      return withPast(state, { restaurantId: restaurant.id, restaurantName: restaurant.name, lines: nextLines, lastChangedItemId: item.id, lastBatchIds: [item.id] })
    }
    case 'addMany': {
      // one spoken/typed request = one batch = one undo step
      let s = { ...state, past: [] }
      for (const e of action.entries) s = cartReducer(s, { type: 'add', restaurant: action.restaurant, item: e.item, qty: e.qty, modifiers: e.modifiers })
      const ids = [...new Set(action.entries.map((e) => e.item.id))]
      return withPast(state, { restaurantId: s.restaurantId, restaurantName: s.restaurantName, lines: s.lines, lastChangedItemId: ids[ids.length - 1], lastBatchIds: ids })
    }
    case 'setQty': {
      const qty = Math.max(0, Math.round(action.qty))
      if (!state.lines.some((l) => l.item.id === action.itemId)) return state
      const lines = qty === 0 ? state.lines.filter((l) => l.item.id !== action.itemId) : state.lines.map((l) => (l.item.id === action.itemId ? { ...l, qty } : l))
      return withPast(state, { ...state, lines, lastChangedItemId: action.itemId, ...(lines.length ? {} : { restaurantId: null, restaurantName: null }) })
    }
    case 'remove':
      return cartReducer(state, { type: 'setQty', itemId: action.itemId, qty: 0 })
    case 'clear':
      if (!state.lines.length) return state
      return withPast(state, { ...emptyCart() })
    case 'undo': {
      if (!state.past.length) return state
      const prev = state.past[state.past.length - 1]
      return { ...prev, past: state.past.slice(0, -1) }
    }
    default:
      return state
  }
}

const sameMods = (a = [], b = []) => a.length === b.length && a.every((m) => b.includes(m))

export const cartCount = (s) => s.lines.reduce((n, l) => n + l.qty, 0)
export const canUndo = (s) => s.past.length > 0
export const cartLinesForDeals = (s) => s.lines.map((l) => ({ item: l.item, qty: l.qty }))
export const describeLine = (l) => `${l.qty} × ${l.item.name}${l.modifiers?.length ? ` (${l.modifiers.join(', ')})` : ''}`
