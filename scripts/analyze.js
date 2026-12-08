// Usability study analysis. Runs ONLY on real data you collected.
//
//   npm run analyze -- --dir study-data [--out docs/eval/analysis-output.md]
//
// Reads from --dir:
//   foodvoice-tasks-*.csv   app export (Analytics -> Export task summary CSV), one or more files
//   sus_responses.csv       from docs/eval/templates (filled in)
//   observations.csv        from docs/eval/templates (filled in; optional but needed for H2 constraints)
// Rules: practice tasks (P-...) are excluded; if a task was run more than once, the LAST
// finished attempt is used (re-runs happen only after a bug). Observer outcome overrides
// the app outcome when present.

import fs from 'node:fs'
import path from 'node:path'
import { parseCSV, susScore, mean, sd, median, quantile, wilcoxonSignedRank } from '../src/logic/stats.js'

const arg = (name, def) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : def)
const dir = arg('dir', 'study-data')
const out = arg('out', 'docs/eval/analysis-output.md')

const read = (file) => (fs.existsSync(path.join(dir, file)) ? parseCSV(fs.readFileSync(path.join(dir, file), 'utf8')) : [])
if (!fs.existsSync(dir)) {
  console.error(`Folder "${dir}" not found. Put your exported CSVs there first (see docs/eval/templates/README.md).`)
  process.exit(1)
}
const taskFiles = fs.readdirSync(dir).filter((f) => /^foodvoice-tasks-.*\.csv$/.test(f))
let tasks = taskFiles.flatMap((f) => read(f))
if (!tasks.length) {
  console.error(`No task rows found in ${dir}/foodvoice-tasks-*.csv. Export them from the app (Analytics page).`)
  process.exit(1)
}

// ---- clean: drop practice + unfinished; keep last finished attempt per participant x task ----
const key = (r) => `${r.participant}|${r.task}`
const last = new Map()
for (const r of tasks) {
  if (!r.participant || !r.task || r.task.startsWith('P') || !r.end) continue
  const prev = last.get(key(r))
  if (!prev || Number(r.attempt) >= Number(prev.attempt)) last.set(key(r), r)
}
tasks = [...last.values()]
const obs = new Map(read('observations.csv').map((o) => [key(o), o]))
for (const r of tasks) {
  const o = obs.get(key(r))
  r.outcomeFinal = o?.observer_outcome || r.outcome
  r.allConstraints = o?.all_constraints_met || ''
  r.durationS = Number(r.durationS)
  for (const k of ['errors', 'retries', 'undos', 'showMore', 'whyOpens', 'switchedToTouch', 'aiParses', 'rulesParses', 'fallbacks']) r[k] = Number(r[k]) || 0
  r.firstOpenedRank = r.firstOpenedRank === '' ? null : Number(r.firstOpenedRank)
}
const participants = [...new Set(tasks.map((r) => r.participant))].sort()

// ---- helpers ----
const f1 = (x) => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toString() : '–')
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '–')
const pFmt = (p) => (p < 0.001 ? '< .001' : p.toFixed(3).replace(/^0/, ''))
const success = (r) => (r.outcomeFinal === 'success' ? 1 : 0)
const byP = (rows, fn) => participants.map((p) => {
  const mine = rows.filter((r) => r.participant === p)
  return mine.length ? fn(mine) : NaN
})
function paired(label, a, b, unit = '') {
  const ok = a.map((x, i) => Number.isFinite(x) && Number.isFinite(b[i]))
  const A = a.filter((_, i) => ok[i])
  const B = b.filter((_, i) => ok[i])
  if (A.length < 2) return `| ${label} | ${f1(mean(A))}${unit} | ${f1(mean(B))}${unit} | n < 2: not tested | |`
  const w = wilcoxonSignedRank(A, B)
  return `| ${label} | ${f1(mean(A))}${unit} (SD ${f1(sd(A))}) | ${f1(mean(B))}${unit} (SD ${f1(sd(B))}) | W+ = ${w.wPlus}, n = ${w.n}, p = ${pFmt(w.p)}${w.note ? ` (${w.note})` : ''} | r = ${f2(w.r)} |`
}

const lines = []
const push = (...l) => lines.push(...l)
push('# Usability study: analysis output', '', `Generated ${new Date().toISOString()} by \`npm run analyze\` from \`${dir}\`.`, '')
push(`**Participants:** ${participants.length} (${participants.join(', ')}). **Task attempts analysed:** ${tasks.length} (practice excluded; last finished attempt per task).`, '')
push('> Small sample: all tests are exploratory. Report effect sizes and descriptive statistics alongside p-values, and report non-significant results too.', '')

// ---- H1: mode ----
const V = tasks.filter((r) => r.mode === 'voice')
const T = tasks.filter((r) => r.mode === 'touch')
push('## H1: Voice-assisted vs Touch-only (per-participant means across the 5 tasks)', '')
push('| Measure | Voice-assisted | Touch-only | Wilcoxon signed-rank (paired) | Effect size |', '|---|---|---|---|---|')
push(paired('Completion rate (%)', byP(V, (m) => 100 * mean(m.map(success))), byP(T, (m) => 100 * mean(m.map(success))), '%'))
push(paired('Time on task (s)', byP(V, (m) => mean(m.map((r) => r.durationS))), byP(T, (m) => mean(m.map((r) => r.durationS))), ' s'))
push(paired('Errors per task', byP(V, (m) => mean(m.map((r) => r.errors))), byP(T, (m) => mean(m.map((r) => r.errors)))))
push(paired('Retries per task', byP(V, (m) => mean(m.map((r) => r.retries))), byP(T, (m) => mean(m.map((r) => r.retries)))))
push('')

// ---- SUS + trust ----
const sus = read('sus_responses.csv').map((s) => ({ ...s, sus: susScore([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => s[`q${i}`])), trust: Number(s.trust_1to7) || NaN }))
const susOf = (mode, field) => participants.map((p) => sus.find((s) => s.participant === p && s.mode === mode)?.[field] ?? NaN)
push('## SUS and trust per mode', '')
if (!sus.length) push('_No `sus_responses.csv` found or it is empty._', '')
else {
  const missing = sus.filter((s) => s.sus === null).map((s) => `${s.participant}/${s.mode}`)
  push('| Measure | Voice-assisted | Touch-only | Wilcoxon signed-rank (paired) | Effect size |', '|---|---|---|---|---|')
  push(paired('SUS (0-100)', susOf('voice', 'sus'), susOf('touch', 'sus')))
  push(paired('Trust (1-7)', susOf('voice', 'trust'), susOf('touch', 'trust')))
  push('')
  if (missing.length) push(`SUS not computed (missing/invalid answers): ${missing.join(', ')}.`, '')
  push('Per participant:', '', '| Participant | SUS voice | SUS touch | Trust voice | Trust touch |', '|---|---|---|---|---|')
  participants.forEach((p, i) => push(`| ${p} | ${f1(susOf('voice', 'sus')[i])} | ${f1(susOf('touch', 'sus')[i])} | ${f1(susOf('voice', 'trust')[i])} | ${f1(susOf('touch', 'trust')[i])} |`))
  push('')
}

// ---- H2: ranking (T1, T4 only) ----
const S = tasks.filter((r) => /^T[14]/.test(r.task))
const AI = S.filter((r) => r.sort === 'ai')
const D = S.filter((r) => r.sort === 'distance')
const yes = (r) => (r.allConstraints === 'yes' ? 1 : r.allConstraints === 'no' ? 0 : NaN)
push('## H2: AI-ranked vs distance-sorted (search tasks T1 and T4; each participant has 2 of each)', '')
push('| Measure | AI-ranked | Distance-sorted | Wilcoxon signed-rank (paired) | Effect size |', '|---|---|---|---|---|')
push(paired('Choice met all constraints (%)', byP(AI, (m) => 100 * mean(m.map(yes).filter(Number.isFinite))), byP(D, (m) => 100 * mean(m.map(yes).filter(Number.isFinite))), '%'))
push(paired('Rank of first place opened', byP(AI, (m) => mean(m.map((r) => r.firstOpenedRank).filter(Number.isFinite))), byP(D, (m) => mean(m.map((r) => r.firstOpenedRank).filter(Number.isFinite)))))
push(paired('"Show more" uses', byP(AI, (m) => mean(m.map((r) => r.showMore))), byP(D, (m) => mean(m.map((r) => r.showMore)))))
push(paired('Time on task (s)', byP(AI, (m) => mean(m.map((r) => r.durationS))), byP(D, (m) => mean(m.map((r) => r.durationS))), ' s'))
push('')
if (!obs.size) push('_No `observations.csv`: the constraint row needs it._', '')

// ---- H3 (descriptive) ----
push('## H3: "Why this?" and trust (correlational, descriptive)', '')
const whyBy = (mode) => participants.map((p) => tasks.filter((r) => r.participant === p && r.mode === mode).reduce((s, r) => s + r.whyOpens, 0))
push('| Participant | Why-this opens (voice) | Why-this opens (touch) | Trust voice | Trust touch |', '|---|---|---|---|---|')
participants.forEach((p, i) => push(`| ${p} | ${whyBy('voice')[i]} | ${whyBy('touch')[i]} | ${f1(susOf('voice', 'trust')[i])} | ${f1(susOf('touch', 'trust')[i])} |`))
push('', 'Opening "Why this?" was the participant\'s choice, so any link with trust is correlational.', '')

// ---- per task ----
push('## Per task and mode', '', '| Task | Mode | n | Success | Partial | Fail | Median time (s) [IQR] | Mean errors |', '|---|---|---|---|---|---|---|---|')
for (const t of ['T1', 'T2', 'T3', 'T4', 'T5']) {
  for (const mode of ['voice', 'touch']) {
    const rs = tasks.filter((r) => r.task.startsWith(t) && r.mode === mode)
    if (!rs.length) continue
    const times = rs.map((r) => r.durationS)
    const c = (o) => rs.filter((r) => r.outcomeFinal === o).length
    push(`| ${t} | ${mode} | ${rs.length} | ${c('success')} | ${c('partial')} | ${c('fail') + c('abandoned') + c('incomplete')} | ${f1(median(times))} [${f1(quantile(times, 0.25))}-${f1(quantile(times, 0.75))}] | ${f1(mean(rs.map((r) => r.errors)))} |`)
  }
}
push('')

// ---- AI health & behaviour ----
const aiTotal = tasks.reduce((s, r) => s + r.aiParses, 0)
const rulesTotal = tasks.reduce((s, r) => s + r.rulesParses, 0)
push('## System behaviour during the study', '')
push(`- Requests understood by the AI vs on-device rules: ${aiTotal} vs ${rulesTotal} (rules also handle short commands like "yes" by design). AI fallbacks logged: ${tasks.reduce((s, r) => s + r.fallbacks, 0)}.`)
push(`- Voice tasks where the participant switched to touch: ${V.filter((r) => r.switchedToTouch > 0).length} of ${V.length} (scored under the planned mode, intention-to-treat).`)
push(`- Undos used: ${tasks.reduce((s, r) => s + r.undos, 0)} in total.`)
push('')

fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, lines.join('\n') + '\n')
console.log(`Analysed ${participants.length} participants, ${tasks.length} task attempts. Wrote ${out}`)
