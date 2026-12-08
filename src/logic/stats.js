// Small, dependency-free statistics for the usability study (n = 8-10).
// Exact Wilcoxon signed-rank test (enumerates all sign patterns), SUS scoring, descriptives.

export const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)
export function sd(xs) {
  if (xs.length < 2) return NaN
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}
export function quantile(xs, q) {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const pos = (s.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return s[lo] + (s[hi] - s[lo]) * (pos - lo)
}
export const median = (xs) => quantile(xs, 0.5)

/** SUS from 10 answers (1-5). Returns null if any answer is missing or invalid. */
export function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) return null
  let sum = 0
  for (let i = 0; i < 10; i++) {
    const a = Number(answers[i])
    if (!Number.isInteger(a) || a < 1 || a > 5) return null
    sum += i % 2 === 0 ? a - 1 : 5 - a // items 1,3,5,7,9 positive; 2,4,6,8,10 negative
  }
  return sum * 2.5
}

/** Average ranks (ties share the mean rank). */
function rank(values) {
  const idx = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
  const ranks = new Array(values.length)
  for (let i = 0; i < idx.length; ) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    const r = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) ranks[idx[k][1]] = r
    i = j + 1
  }
  return ranks
}

/**
 * Wilcoxon signed-rank test on paired samples a[i] vs b[i] (two-sided).
 * Zero differences are dropped (Wilcoxon's method). Exact p from all 2^n sign patterns
 * (n <= 20), so it is valid for small samples and ties. Effect size r = |Z| / sqrt(n).
 */
export function wilcoxonSignedRank(a, b) {
  const diffs = a.map((x, i) => x - b[i]).filter((d) => Number.isFinite(d) && d !== 0)
  const n = diffs.length
  if (n === 0) return { n: 0, wPlus: 0, wMinus: 0, p: 1, z: 0, r: 0, note: 'all differences are zero' }
  if (n > 20) throw new Error('exact test implemented for n <= 20')
  const ranks = rank(diffs.map(Math.abs))
  const wPlus = diffs.reduce((s, d, i) => s + (d > 0 ? ranks[i] : 0), 0)
  const total = ranks.reduce((s, r) => s + r, 0)
  const wMinus = total - wPlus
  // exact distribution of W+ under H0: each rank is + or - with probability 1/2
  const observedExtreme = Math.min(wPlus, wMinus)
  let atLeastAsExtreme = 0
  const patterns = 2 ** n
  for (let mask = 0; mask < patterns; mask++) {
    let w = 0
    for (let i = 0; i < n; i++) if (mask & (1 << i)) w += ranks[i]
    if (Math.min(w, total - w) <= observedExtreme + 1e-9) atLeastAsExtreme++
  }
  const p = Math.min(1, atLeastAsExtreme / patterns)
  const muW = (n * (n + 1)) / 4
  const sigma = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24)
  const z = (wPlus - muW) / sigma
  return { n, wPlus, wMinus, p, z, r: Math.abs(z) / Math.sqrt(n) }
}

/** Minimal CSV parser (quotes, commas, CRLF). Returns array of objects keyed by header. */
export function parseCSV(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const s = String(text || '').replace(/^\uFEFF/, '') // strip a byte-order mark (Excel CSVs)
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++
      row.push(field)
      if (row.some((f) => f !== '')) rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); if (row.some((f) => f !== '')) rows.push(row) }
  if (!rows.length) return []
  const [header, ...data] = rows
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}
