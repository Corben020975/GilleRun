import { describe, expect, it } from 'vitest'
import { exerciseSeries, minutesPerWeek } from './progress'
import type { SessionLog } from '../types/session'

const log = (date: string, exercises: SessionLog['exercises']): SessionLog => ({
  sessionId: 's',
  sessionTitle: 'KB',
  modality: 'KB',
  startedAt: date,
  finishedAt: date,
  totalMs: 30 * 60000,
  blockLogs: [],
  exercises,
})

describe('exerciseSeries', () => {
  it('suit la charge max et le volume par séance, côtés fusionnés', () => {
    const logs = [
      log('2026-12-01T10:00:00Z', [
        { name: 'Swing', reps: 10, loadKg: 23 },
        { name: 'Swing', reps: 10, loadKg: 23 },
        { name: 'Clean gauche', reps: 5, loadKg: 23 },
        { name: 'Clean droite', reps: 5, loadKg: 23 },
      ]),
      log('2026-12-05T10:00:00Z', [{ name: 'Swing', reps: 10, loadKg: 32 }]),
    ]
    const series = exerciseSeries(logs, [])
    const swing = series.find((s) => s.name === 'Swing')!
    expect(swing.sessions).toBe(2)
    expect(swing.maxLoad.map((p) => p.value)).toEqual([23, 32])
    expect(swing.volume.map((p) => p.value)).toEqual([460, 320])
    expect(series.find((s) => s.key === 'clean')?.volume[0].value).toBe(230)
  })

  it('exercice au poids du corps : reps totales', () => {
    const s = exerciseSeries([log('2026-12-01T10:00:00Z', [{ name: 'Pompes', reps: 15 }])], [])
    expect(s[0].volumeUnit).toBe('reps')
    expect(s[0].maxLoad).toEqual([])
  })
})

describe('minutesPerWeek', () => {
  it('renvoie le nombre de semaines demandé', () => {
    expect(minutesPerWeek([], 8)).toHaveLength(8)
  })
})

import { newRecords, weekStreak } from './records'

describe('records', () => {
  it('détecte une charge plus lourde, pas un premier essai', () => {
    const prev = [log('2026-12-01T10:00:00Z', [{ name: 'Swing', reps: 10, loadKg: 23 }])]
    expect(newRecords([{ name: 'Swing', reps: 10, loadKg: 32 }, { name: 'Goblet', reps: 8, loadKg: 23 }], prev, [])).toEqual([
      'Swing : 32 kg (avant 23 kg)',
    ])
  })
  it('compte les semaines d’affilée', () => {
    const now = Date.now()
    const logs = [0, 7, 14].map((d) => log(new Date(now - d * 864e5).toISOString(), []))
    expect(weekStreak(logs)).toBe(3)
  })
})
