// Small analytics view over the local study log, plus CSV export.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { logger, toCSV, summarizeTasks } from '../logic/logger.js'
import { useFV } from '../hooks/useFoodVoice.js'

const useEvents = () => {
  const json = useSyncExternalStore(logger.subscribe, () => JSON.stringify(logger.all().length))
  return useMemo(() => logger.all(), [json]) // eslint-disable-line react-hooks/exhaustive-deps
}

function download(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const mean = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : '–')

export default function AnalyticsPage() {
  const fv = useFV()
  const h = useRef(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  const events = useEvents()
  const rows = summarizeTasks(events)
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')

  const byCondition = {}
  // practice tasks (P-…) are never analysed
  for (const r of rows.filter((x) => x.end && !String(x.task).startsWith('P'))) {
    const k = `${r.mode || '?'} / ${r.sort || '?'}`
    ;(byCondition[k] ||= []).push(r)
  }

  return (
    <section className="analytics" aria-labelledby="an-h">
      <h1 id="an-h" tabIndex={-1} ref={h}>Study analytics</h1>
      <p>{events.length} logged events, {rows.length} task attempts. Stored only in this browser.</p>
      <div className="row">
        <button type="button" className="primary" onClick={() => download(`foodvoice-events-${stamp}.csv`, toCSV(events))} disabled={!events.length}>
          Export events CSV
        </button>
        <button
          type="button"
          onClick={() => download(`foodvoice-tasks-${stamp}.csv`, toCSV(rows, Object.keys(rows[0] || { task: '' })))}
          disabled={!rows.length}
        >
          Export task summary CSV
        </button>
        <button type="button" onClick={() => fv.setConfirmRequest({ message: 'Delete ALL study logs in this browser? Export the CSV first. This cannot be undone.', confirmLabel: 'Delete logs', onConfirm: () => logger.clear() })}>
          Clear logs
        </button>
      </div>

      <h2>By condition (finished tasks, practice excluded)</h2>
      <p className="note">A quick check while testing. Use <code>npm run analyze</code> on the exported CSVs for the report.</p>
      {Object.keys(byCondition).length === 0 ? (
        <p>No finished tasks yet. Start one in Settings → Study session.</p>
      ) : (
        <table>
          <thead>
            <tr><th scope="col">Mode / order</th><th scope="col">Tasks</th><th scope="col">Success</th><th scope="col">Mean time (s)</th><th scope="col">Mean errors</th><th scope="col">Mean retries</th><th scope="col">Mean 1st opened rank</th></tr>
          </thead>
          <tbody>
            {Object.entries(byCondition).map(([k, rs]) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                <td>{rs.length}</td>
                <td>{rs.filter((r) => r.outcome === 'success').length}</td>
                <td>{mean(rs.map((r) => r.durationS))}</td>
                <td>{mean(rs.map((r) => r.errors))}</td>
                <td>{mean(rs.map((r) => r.retries))}</td>
                <td>{mean(rs.map((r) => r.firstOpenedRank).filter((x) => x !== ''))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Task attempts</h2>
      {rows.length === 0 ? (
        <p>None yet.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {['Participant', 'Task', 'Try', 'Block', 'Mode', 'Order', 'Time (s)', 'Outcome', 'Voice', 'Text', 'Chip', 'Taps', 'Errors', 'Retries', 'Undos', 'Why?', 'Show more', '1st rank', 'Frustr.', '→Touch', 'AI/rules', 'Ordered'].map((c) => <th scope="col" key={c}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.participant}</td><td>{r.task}</td><td>{r.attempt}</td><td>{r.block}</td><td>{r.mode}</td><td>{r.sort}</td>
                  <td>{r.durationS ?? 'running'}</td><td>{r.outcome}</td><td>{r.voice}</td><td>{r.text}</td><td>{r.chip}</td><td>{r.taps}</td>
                  <td>{r.errors}</td><td>{r.retries}</td><td>{r.undos}</td><td>{r.whyOpens}</td>
                  <td>{r.showMore}</td><td>{r.firstOpenedRank}</td><td>{r.frustrationOffers}</td><td>{r.switchedToTouch}</td><td>{r.aiParses}/{r.rulesParses}</td><td>{r.ordered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">Voice / Text / Chip = requests to the assistant. Taps = direct touch actions (cart buttons, filters, opening a place). Retries = a new request right after an error.</p>
    </section>
  )
}
