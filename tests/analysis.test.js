// Checks the statistics against hand-calculable values. SYNTHETIC numbers, for testing the maths only.
import { describe, it, expect } from 'vitest'
import { susScore, wilcoxonSignedRank, parseCSV, median, quantile } from '../src/logic/stats.js'
import { buildSchedule, participantNumber } from '../src/logic/studySchedule.js'
import { summarizeTasks } from '../src/logic/logger.js'

describe('SUS scoring', () => {
  it('matches the standard formula', () => {
    expect(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 2])).toBe(75)
    expect(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100)
    expect(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0)
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50)
  })
  it('refuses missing or invalid answers instead of guessing', () => {
    expect(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4])).toBeNull()
    expect(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 6])).toBeNull()
    expect(susScore([4, 2, 4, 2, '', 2, 4, 2, 4, 2])).toBeNull()
  })
})

describe('exact Wilcoxon signed-rank', () => {
  it('all 5 differences positive: p = 2/32', () => {
    const w = wilcoxonSignedRank([2, 3, 4, 5, 6], [1, 1, 1, 1, 1])
    expect(w).toMatchObject({ n: 5, wPlus: 15, wMinus: 0 })
    expect(w.p).toBeCloseTo(0.0625, 6)
  })
  it('all 8 differences positive: p = 2/256', () => {
    expect(wilcoxonSignedRank([2, 3, 4, 5, 6, 7, 8, 9], Array(8).fill(1)).p).toBeCloseTo(0.0078125, 7)
  })
  it('drops zero differences and handles ties', () => {
    const w = wilcoxonSignedRank([5, 5, 5, 6], [5, 4, 4, 4]) // diffs 0,1,1,2 -> n=3, ranks 1.5,1.5,3
    expect(w).toMatchObject({ n: 3, wPlus: 6, wMinus: 0 })
    expect(w.p).toBeCloseTo(0.25, 6)
  })
  it('balanced differences give p = 1', () => {
    expect(wilcoxonSignedRank([1, 3], [2, 2]).p).toBe(1)
  })
})

describe('CSV and quantiles', () => {
  it('parses quotes, commas and CRLF', () => {
    const rows = parseCSV('a,b\r\n"x, y","say ""hi"""\r\n1,2\r\n')
    expect(rows).toEqual([{ a: 'x, y', b: 'say "hi"' }, { a: '1', b: '2' }])
  })
  it('median and quartiles', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75)
  })
})

describe('counterbalanced schedule', () => {
  it('gives 12 steps (2 practice + 10 tasks) with alternating mode order', () => {
    const s1 = buildSchedule('P01')
    const s2 = buildSchedule('P02')
    expect(s1).toHaveLength(12)
    expect(s1[0].mode).toBe('voice')
    expect(s2[0].mode).toBe('touch')
    expect(s1.filter((s) => !s.practice).map((s) => s.taskId)).toEqual(['T1a', 'T2a', 'T3a', 'T4a', 'T5a', 'T1b', 'T2b', 'T3b', 'T4b', 'T5b'])
  })
  it('balances ranking: every participant sees AI and distance once in each mode, mirrored across sequences', () => {
    for (const p of ['P01', 'P02', 'P03', 'P04']) {
      const s = buildSchedule(p).filter((x) => ['T1', 'T4'].includes(x.task))
      for (const mode of ['voice', 'touch']) expect(s.filter((x) => x.mode === mode).map((x) => x.sortBy).sort()).toEqual(['ai', 'distance'])
    }
    const v1 = buildSchedule('P01').find((x) => x.task === 'T1' && x.mode === 'voice').sortBy
    const v3 = buildSchedule('P03').find((x) => x.task === 'T1' && x.mode === 'voice').sortBy
    expect(v1).not.toBe(v3)
    // 8 participants: each of the 4 sequences used twice
    const seqs = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => buildSchedule(`P0${n}`)[0].sequence)
    expect(seqs.sort()).toEqual([1, 1, 2, 2, 3, 3, 4, 4])
    expect(participantNumber('p10')).toBe(10)
    expect(buildSchedule('Ali')).toEqual([])
  })
})

describe('task summary measures', () => {
  it('records first opened rank, show more, switches and AI vs rules', () => {
    const ev = (type, extra = {}) => ({ ts: '2026-12-12T10:00:00Z', participant: 'P01', task: 'T1a', attempt: 1, block: 1, sequence: 1, mode: 'voice', sort: 'ai', type, ...extra })
    const rows = summarizeTasks([
      ev('task_start'),
      ev('parse', { intent: 'search', detail: 'src=groq' }),
      ev('parse', { intent: 'more', detail: 'src=rules' }),
      ev('open_restaurant', { detail: 'osm-1 rank=4' }),
      ev('open_restaurant', { detail: 'osm-2 rank=1' }),
      ev('frustration_offer'),
      ev('frustration_accept'),
      ev('task_end', { ts: '2026-12-12T10:01:30Z', outcome: 'success' }),
    ])
    expect(rows[0]).toMatchObject({ firstOpenedRank: 4, opens: 2, showMore: 1, aiParses: 1, rulesParses: 1, frustrationOffers: 1, switchedToTouch: 1, durationS: 90, block: 1 })
  })
})
