// Counterbalanced study schedule (Module 7). Within-subjects, two factors:
//   Mode:    Voice-assisted vs Touch-only        (every task, one block per mode)
//   Ranking: AI-ranked vs distance-sorted         (the two search tasks, T1 and T4)
// 4 sequences = mode order (2) x ranking assignment (2). Participant n uses sequence ((n-1) % 4).
// Block 1 uses task variant "a", block 2 variant "b" (parallel wording, different food), so
// nobody repeats the identical task. Other tasks (T2, T3, T5) always use AI ranking.

export const TASK_IDS = ['T1', 'T2', 'T3', 'T4', 'T5']
export const RANKED_TASKS = ['T1', 'T4']

// Short labels for the researcher screen (full wording is in docs/eval/09-task-sheet.md)
export const TASK_LABELS = {
  T1a: 'Spicy main under PKR 700, open now: add to cart',
  T1b: 'Vegetarian main under PKR 600, within 2 km: add to cart',
  T2a: 'Two zinger burgers + a Pepsi, then make it three (stop at confirmation)',
  T2b: 'Two chicken shawarmas + a 7Up, then make it three (stop at confirmation)',
  T3a: 'Reorder your usual and place the order',
  T3b: 'Repeat your last order and place it',
  T4a: 'Family dinner: 3 desi mains, total under PKR 3,000, within 3 km, explain why',
  T4b: 'Office lunch: 4 fast-food mains, total under PKR 2,500, within 3 km, explain why',
  T5a: 'Ask in Roman Urdu/Urdu for something cheap nearby, add, undo',
  T5b: 'Ask in Roman Urdu/Urdu for tea nearby, add, undo',
}

const SEQUENCES = [
  { first: 'voice', rankingMap: 'M1' },
  { first: 'touch', rankingMap: 'M1' },
  { first: 'voice', rankingMap: 'M2' },
  { first: 'touch', rankingMap: 'M2' },
]
// M1: in Voice, T1 = AI and T4 = distance; in Touch the opposite. M2 is the mirror image.
const RANKING = {
  M1: { voice: { T1: 'ai', T4: 'distance' }, touch: { T1: 'distance', T4: 'ai' } },
  M2: { voice: { T1: 'distance', T4: 'ai' }, touch: { T1: 'ai', T4: 'distance' } },
}

/** Parse "P04" / "4" -> 4 (null if not a positive number). */
export function participantNumber(code) {
  const m = String(code || '').match(/(\d+)/)
  const n = m ? Number(m[1]) : NaN
  return n > 0 ? n : null
}

/**
 * Steps for one participant, in order. Each step:
 * { step, block, mode, task, variant, taskId ('T1a'), sortBy, label, practice }
 */
export function buildSchedule(code) {
  const n = participantNumber(code)
  if (!n) return []
  const seq = SEQUENCES[(n - 1) % 4]
  const modes = seq.first === 'voice' ? ['voice', 'touch'] : ['touch', 'voice']
  const steps = []
  modes.forEach((mode, b) => {
    const variant = b === 0 ? 'a' : 'b'
    steps.push({ block: b + 1, mode, task: 'P', variant: '', taskId: `P-${mode}`, sortBy: 'ai', label: `Practice (${mode === 'voice' ? 'Voice-assisted' : 'Touch-only'}), not analysed`, practice: true })
    for (const task of TASK_IDS) {
      const sortBy = RANKING[seq.rankingMap][mode][task] || 'ai'
      steps.push({ block: b + 1, mode, task, variant, taskId: `${task}${variant}`, sortBy, label: TASK_LABELS[`${task}${variant}`], practice: false })
    }
  })
  return steps.map((s, i) => ({ ...s, step: i + 1, sequence: (n - 1) % 4 + 1 }))
}

/** Human-readable summary for the plan document. */
export function describeSequence(i) {
  const seq = SEQUENCES[i]
  const r = RANKING[seq.rankingMap]
  return `${seq.first === 'voice' ? 'Voice → Touch' : 'Touch → Voice'}; Voice: T1 ${r.voice.T1}, T4 ${r.voice.T4}; Touch: T1 ${r.touch.T1}, T4 ${r.touch.T4}`
}
