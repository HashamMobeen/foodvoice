// Researcher controls for the usability study (Module 7).
// Planned mode: follows the counterbalanced schedule (src/logic/studySchedule.js) and sets
// the mode + result order automatically. Manual mode: free choice, for the pilot.
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import { logger, summarizeTasks } from '../logic/logger.js'
import { buildSchedule, TASK_LABELS } from '../logic/studySchedule.js'

const useLog = () => useSyncExternalStore(logger.subscribe, () => `${logger.all().length}|${JSON.stringify(logger.getSession())}`)
const MODE = { voice: 'Voice-assisted', touch: 'Touch-only' }
const SORT = { ai: 'AI-ranked', distance: 'Distance-sorted' }
const MANUAL_TASKS = ['P', ...Object.keys(TASK_LABELS)]

export default function StudyPanel({ settings, update }) {
  const fv = useFV()
  useLog()
  const session = logger.getSession()
  const [manualTask, setManualTask] = useState('T1a')
  const schedule = useMemo(() => buildSchedule(session.participant), [session.participant])
  const done = new Set(summarizeTasks(logger.all()).filter((r) => r.participant === session.participant && r.end).map((r) => r.task))
  const next = schedule.find((s) => !done.has(s.taskId))

  const begin = (taskId, mode, sortBy, extra = {}) => {
    update({ mode, sortBy })
    fv.cartAction({ type: 'clear' }, 'researcher')
    fv.resetSearch()
    logger.startTask(taskId, { mode, sort: sortBy, ...extra })
    window.location.hash = '#/'
  }

  return (
    <fieldset className="study">
      <legend>Study session (researcher)</legend>
      <label htmlFor="pid">Participant code</label>
      <input id="pid" value={session.participant} onChange={(e) => logger.setParticipant(e.target.value)} placeholder="e.g. P04 (no names)" />

      {session.current ? (
        <div className="task-running" role="status">
          <p>
            Running <strong>{session.current.task}</strong> ({MODE[session.current.mode]}, {SORT[session.current.sort]}). Hand the device to the
            participant.
          </p>
          <button type="button" className="primary" onClick={() => logger.endTask('success')}>End: success</button>
          <button type="button" onClick={() => logger.endTask('partial')}>End: partial</button>
          <button type="button" onClick={() => logger.endTask('fail')}>End: fail / gave up</button>
        </div>
      ) : schedule.length ? (
        <>
          <p>
            Sequence {schedule[0].sequence} of 4: {MODE[schedule[0].mode]} first. {done.size} of {schedule.length} steps done.
          </p>
          {next ? (
            <button type="button" className="primary" onClick={() => begin(next.taskId, next.mode, next.sortBy, { block: next.block, sequence: next.sequence })}>
              Start step {next.step}: {next.taskId} · {MODE[next.mode]} · {SORT[next.sortBy]}
            </button>
          ) : (
            <p><strong>All tasks done.</strong> Now give the SUS for the second mode and the final questions.</p>
          )}
          <details>
            <summary>Show full schedule</summary>
            <table className="schedule">
              <thead>
                <tr><th scope="col">#</th><th scope="col">Task</th><th scope="col">Mode</th><th scope="col">Results</th><th scope="col">What</th><th scope="col">Done</th></tr>
              </thead>
              <tbody>
                {schedule.map((s) => (
                  <tr key={s.step} className={next?.step === s.step ? 'next' : ''}>
                    <td>{s.step}</td><td>{s.taskId}</td><td>{MODE[s.mode]}</td><td>{SORT[s.sortBy]}</td><td>{s.label}</td><td>{done.has(s.taskId) ? '✓' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note">After the last task of each block, give the SUS questionnaire for that mode (paper or form).</p>
          </details>
        </>
      ) : (
        <p className="note">Enter a participant code with a number (P01, P02 …) to get the planned, counterbalanced schedule.</p>
      )}

      <details>
        <summary>Manual task (pilot / re-run)</summary>
        <div className="task-start">
          <label htmlFor="task">Task</label>
          <select id="task" value={manualTask} onChange={(e) => setManualTask(e.target.value)}>
            {MANUAL_TASKS.map((id) => <option key={id} value={id}>{id === 'P' ? 'Practice' : `${id} · ${TASK_LABELS[id]}`}</option>)}
          </select>
          <label htmlFor="sort">Results</label>
          <select id="sort" value={settings.sortBy} onChange={(e) => update({ sortBy: e.target.value })}>
            <option value="ai">AI-ranked</option>
            <option value="distance">Distance-sorted (baseline)</option>
          </select>
          <button type="button" disabled={!session.participant || !!session.current} onClick={() => begin(manualTask, settings.mode, settings.sortBy, { manual: true })}>
            Start in current mode ({MODE[settings.mode]})
          </button>
        </div>
      </details>
      <p><a href="#/analytics">Open analytics and CSV export</a></p>
    </fieldset>
  )
}
