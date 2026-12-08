// Matches spoken/typed item names ("zinger", "pepsi", "2 biryanis") to SIMULATED menu items.
// Returns a confidence so the assistant can say when it is unsure instead of guessing.

// spoken word -> words that appear in our menu item names
const SYNONYMS = {
  pepsi: 'soft drink', coke: 'soft drink', 'coca cola': 'soft drink', cola: 'soft drink', sprite: 'soft drink',
  '7up': 'soft drink', 'seven up': 'soft drink', fanta: 'soft drink', dew: 'soft drink', 'mountain dew': 'soft drink',
  'cold drink': 'soft drink', drink: 'soft drink', soda: 'soft drink', water: 'mineral water', pani: 'mineral water',
  chai: 'chai', tea: 'chai', coffee: 'coffee', fries: 'fries', chips: 'fries', 'french fries': 'fries',
  roti: 'roti', naan: 'naan', nan: 'naan', biryani: 'biryani', biriyani: 'biryani', briyani: 'biryani',
  shawarma: 'shawarma', shwarma: 'shawarma', burger: 'burger', zinger: 'zinger', pizza: 'pizza',
  karahi: 'karahi', kadhai: 'karahi', tikka: 'tikka', kabab: 'kabab', kebab: 'kabab', seekh: 'seekh',
  wings: 'wings', nuggets: 'nuggets', broast: 'broast', pulao: 'pulao', palao: 'pulao', daal: 'daal', dal: 'daal',
  lassi: 'lassi', raita: 'raita', salad: 'salad', shake: 'shake', 'milk shake': 'shake', milkshake: 'shake',
  paratha: 'paratha', parontha: 'paratha', chowmein: 'chowmein', 'chow mein': 'chowmein', 'fried rice': 'fried rice',
  sandwich: 'sandwich', sub: 'sub', wrap: 'wrap', samosa: 'samosa', kheer: 'kheer', 'ice cream': 'ice cream',
}

const STOP = new Set(['a', 'an', 'the', 'some', 'of', 'with', 'and', 'please', 'one', 'piece', 'pieces', 'plate', 'pcs', 'regular', 'medium', 'large', 'small', 'half', 'full'])

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const stem = (w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)

function expand(query) {
  let q = norm(query)
  for (const [k, v] of Object.entries(SYNONYMS)) if (new RegExp(`\\b${k}s?\\b`).test(q)) q += ` ${v}`
  return [...new Set(q.split(' ').filter((w) => w && !STOP.has(w)).map(stem))]
}

/**
 * @returns { item, score (0..1), alternatives: item[] } or { item: null, score: 0, alternatives }
 * score >= 0.75 confident; 0.4..0.75 "did you mean"; below that: not found.
 */
export function matchItem(query, items = []) {
  const qWords = expand(query)
  if (!qWords.length || !items.length) return { item: null, score: 0, alternatives: [] }
  const scored = items
    .map((item) => {
      const words = norm(item.name).split(' ').filter((w) => !STOP.has(w)).map(stem)
      const hits = qWords.filter((w) => words.includes(w)).length
      // recall of the query's core words matters most; small bonus for precise names
      const recall = hits / qWords.length
      const precision = hits / (words.length || 1)
      return { item, score: hits ? Math.min(1, recall * 0.75 + precision * 0.35) : 0 }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  if (!scored.length) return { item: null, score: 0, alternatives: [] }
  const best = scored[0]
  return {
    item: best.score >= 0.4 ? best.item : null,
    score: Math.round(best.score * 100) / 100,
    alternatives: scored.slice(best.score >= 0.4 ? 1 : 0, 4).map((x) => x.item),
  }
}

export const CONFIDENT = 0.75
