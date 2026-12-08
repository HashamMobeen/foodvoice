// Built-in study logger. Records per-task events locally (localStorage only, never sent
// anywhere). No audio is ever logged; only text the user typed or that speech-to-text produced.
//
// logger.startTask(taskId, condition) / logger.endTask(outcome) / logger.event(type, data)
// event: { ts, participant, session, task, attempt, mode, sort, type, inputMode, intent, text, detail, error, retry, outcome }

const KEY = 'fv.log.v1'
const SESSION_KEY = 'fv.logSession.v1'

const ls = () => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

let memoryEvents = []
let session = { participant: '', current: null, lastWasError: false }

function load() {
  const raw = ls()?.getItem(KEY)
  if (raw) {
    try {
      return JSON.parse(raw)
    } catch {
      /* corrupted: start fresh */
    }
  }
  return memoryEvents
}
function save(events) {
  memoryEvents = events
  try {
    ls()?.setItem(KEY, JSON.stringify(events))
  } catch {
    /* storage full: keep memory copy */
  }
}
function saveSession() {
  try {
    ls()?.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* ignore */
  }
}
try {
  const s = ls()?.getItem(SESSION_KEY)
  if (s) session = { ...session, ...JSON.parse(s) }
} catch {
  /* ignore */
}

const listeners = new Set()
const notify = () => listeners.forEach((fn) => fn())

export const logger = {
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  getSession: () => ({ ...session }),
  setParticipant(id) {
    session.participant = String(id || '').trim()
    saveSession()
    notify()
  },
  /** condition: { mode: 'voice'|'touch', sort: 'ai'|'distance', block?, sequence?, manual? } */
  startTask(task, condition = {}) {
    if (session.current) this.endTask('abandoned')
    const events = load()
    const attempt = events.filter((e) => e.type === 'task_start' && e.task === task && e.participant === session.participant).length + 1
    session.current = { task, attempt, mode: condition.mode || '', sort: condition.sort || '', block: condition.block || '', sequence: condition.sequence || '', manual: !!condition.manual, startedAt: Date.now() }
    session.lastWasError = false
    saveSession()
    this.event('task_start')
  },
  endTask(outcome = 'success') {
    if (!session.current) return
    this.event('task_end', { outcome, detail: `durationMs=${Date.now() - session.current.startedAt}` })
    session.current = null
    saveSession()
    notify()
  },
  currentTask: () => session.current,
  /** data: { inputMode, intent, text, detail, error, outcome } */
  event(type, data = {}) {
    const c = session.current || {}
    const isInput = type === 'input'
    const retry = isInput && session.lastWasError
    if (isInput) session.lastWasError = false
    if (type === 'error') session.lastWasError = true
    const e = {
      ts: new Date().toISOString(),
      participant: session.participant,
      task: c.task || '',
      attempt: c.attempt || '',
      mode: data.mode ?? c.mode ?? '',
      sort: data.sort ?? c.sort ?? '',
      block: c.block || '',
      sequence: c.sequence || '',
      type,
      inputMode: data.inputMode || '',
      intent: data.intent || '',
      text: data.text || '',
      detail: data.detail || '',
      error: data.error || '',
      retry,
      outcome: data.outcome || '',
    }
    save([...load(), e])
    notify()
    return e
  },
  all: () => load(),
  clear() {
    save([])
    session.current = null
    saveSession()
    notify()
  },
}

export const CSV_COLUMNS = ['ts', 'participant', 'task', 'attempt', 'block', 'sequence', 'mode', 'sort', 'type', 'inputMode', 'intent', 'text', 'detail', 'error', 'retry', 'outcome']

const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v)
  // also neutralise spreadsheet formula injection
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function toCSV(events, columns = CSV_COLUMNS) {
  return [columns.join(','), ...events.map((e) => columns.map((c) => csvCell(e[c])).join(','))].join('\r\n')
}

/** One row per task attempt: the numbers the usability study needs. */
export function summarizeTasks(events) {
  const rows = []
  let cur = null
  for (const e of events) {
    if (e.type === 'task_start') {
      cur = {
        participant: e.participant, task: e.task, attempt: e.attempt, block: e.block ?? '', sequence: e.sequence ?? '', mode: e.mode, sort: e.sort,
        start: e.ts, end: null, durationS: null, outcome: 'incomplete',
        inputs: 0, voice: 0, text: 0, chip: 0, taps: 0, errors: 0, retries: 0, undos: 0, whyOpens: 0,
        showMore: 0, opens: 0, firstOpenedRank: '', frustrationOffers: 0, switchedToTouch: 0, suggestions: 0, reorders: 0,
        aiParses: 0, rulesParses: 0, fallbacks: 0, ordered: 0,
      }
      rows.push(cur)
      continue
    }
    if (!cur || e.task !== cur.task) continue
    if (e.type === 'input') {
      cur.inputs++
      if (cur[e.inputMode] !== undefined) cur[e.inputMode]++
      if (e.retry) cur.retries++
    }
    else if (e.inputMode === 'touch' && e.type !== 'task_end') cur.taps++ // direct touch actions (cart, filters, opening places)
    if (e.type === 'error') cur.errors++
    if (e.type === 'undo') cur.undos++
    if (e.type === 'why_open') cur.whyOpens++
    if (e.type === 'show_more' || (e.type === 'parse' && e.intent === 'more')) cur.showMore++
    if (e.type === 'open_restaurant') {
      cur.opens++
      const rank = /rank=(\d+)/.exec(e.detail || '')?.[1]
      if (cur.firstOpenedRank === '' && rank) cur.firstOpenedRank = Number(rank) // H2: how far down the list they had to go
    }
    if (e.type === 'frustration_offer') cur.frustrationOffers++
    if (e.type === 'frustration_accept' || (e.type === 'mode_change' && e.detail === 'touch')) cur.switchedToTouch++
    if (e.type === 'suggestion_offer') cur.suggestions++
    if (e.type === 'reorder' || (e.type === 'parse' && e.intent === 'reorder')) cur.reorders++
    if (e.type === 'parse') /src=rules/.test(e.detail) ? cur.rulesParses++ : cur.aiParses++
    if (e.type === 'llm_fallback') cur.fallbacks++
    if (e.type === 'order_placed') cur.ordered++
    if (e.type === 'task_end') {
      cur.end = e.ts
      cur.durationS = Math.round((new Date(e.ts) - new Date(cur.start)) / 100) / 10
      cur.outcome = e.outcome
      cur = null
    }
  }
  return rows
}
