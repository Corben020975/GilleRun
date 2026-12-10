import { effectiveBlock } from './adjust'
import type { ExerciseDone, Session, SessionLog } from '../types/session'

/** Exercices réellement faits pendant une séance (allègements compris, exercices sautés exclus) */
export function exercisesDone(session: Session, blockLogs: SessionLog['blockLogs']): ExerciseDone[] {
  const out: ExerciseDone[] = []
  session.blocks.forEach((_, i) => {
    const b = effectiveBlock(session.blocks, i, blockLogs)
    const log = blockLogs.find((l) => l.blockId === session.blocks[i].id)
    if (!b || !log || log.dropKind === 'skip') return
    out.push({
      name: b.name,
      reps: b.reps,
      durationSec: b.durationSec,
      loadKg: b.loadKg,
      vestKg: b.vestKg,
      dropped: log.dropped || undefined,
    })
  })
  return out
}

/** Détail d'une séance : enregistré, sinon reconstruit depuis la séance si elle existe encore */
export function exercisesOfLog(log: SessionLog, inbox: Session[]): ExerciseDone[] {
  if (log.exercises) return log.exercises
  const session = inbox.find((s) => s.id === log.sessionId)
  return session ? exercisesDone(session, log.blockLogs) : []
}

export type Point = { date: string; value: number }

export type ExerciseSeries = {
  key: string
  name: string
  sessions: number
  /** Charge max par séance (kg), si l'exercice est chargé */
  maxLoad: Point[]
  /** Volume par séance : reps × charge si chargé, sinon reps (ou secondes) */
  volume: Point[]
  volumeUnit: 'kg' | 'reps' | 's'
}

export const keyOf = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(gauche|droite|g|d|l|r)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Une série par exercice, de la plus ancienne à la plus récente séance */
export function exerciseSeries(logs: SessionLog[], inbox: Session[]): ExerciseSeries[] {
  const map = new Map<string, ExerciseSeries & { loaded: boolean; timed: boolean }>()
  const ordered = [...logs].sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
  for (const log of ordered) {
    const perLog = new Map<string, { name: string; maxLoad: number; kgVolume: number; reps: number; secs: number }>()
    for (const ex of exercisesOfLog(log, inbox)) {
      const key = keyOf(ex.name)
      if (!key) continue
      const load = (ex.loadKg ?? 0) + (ex.vestKg ?? 0)
      const cur = perLog.get(key) ?? { name: ex.name, maxLoad: 0, kgVolume: 0, reps: 0, secs: 0 }
      cur.maxLoad = Math.max(cur.maxLoad, load)
      cur.reps += ex.reps ?? 0
      cur.secs += ex.durationSec ?? 0
      cur.kgVolume += (ex.reps ?? 0) * load
      perLog.set(key, cur)
    }
    const date = log.finishedAt
    for (const [key, v] of perLog) {
      let s = map.get(key)
      if (!s) {
        s = { key, name: v.name, sessions: 0, maxLoad: [], volume: [], volumeUnit: 'reps', loaded: false, timed: false }
        map.set(key, s)
      }
      s.sessions++
      if (v.maxLoad > 0) s.loaded = true
      if (v.reps === 0 && v.secs > 0) s.timed = true
      s.maxLoad.push({ date, value: v.maxLoad })
      s.volume.push({ date, value: v.kgVolume || v.reps || v.secs })
    }
  }
  return [...map.values()]
    .map(({ loaded, timed, ...s }) => ({
      ...s,
      maxLoad: loaded ? s.maxLoad.filter((p) => p.value > 0) : [],
      volumeUnit: (loaded ? 'kg' : timed ? 's' : 'reps') as ExerciseSeries['volumeUnit'],
    }))
    .sort(
      (a, b) =>
        b.sessions - a.sessions || Number(b.maxLoad.length > 0) - Number(a.maxLoad.length > 0) || a.name.localeCompare(b.name),
    )
}

/** Ressenti par séance */
export function rpeSeries(logs: SessionLog[]): Point[] {
  return logs
    .filter((l) => l.rpe != null)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
    .map((l) => ({ date: l.finishedAt, value: l.rpe as number }))
}

/** Minutes d'entraînement par semaine (lundi), sur les n dernières semaines */
export function minutesPerWeek(logs: SessionLog[], weeks = 8): Point[] {
  const monday = (d: Date) => {
    const x = new Date(d)
    x.setHours(0, 0, 0, 0)
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
    return x
  }
  const start = monday(new Date())
  const out: Point[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const from = new Date(start)
    from.setDate(from.getDate() - i * 7)
    const to = new Date(from)
    to.setDate(to.getDate() + 7)
    const ms = logs
      .filter((l) => {
        const t = new Date(l.finishedAt)
        return t >= from && t < to
      })
      .reduce((a, l) => a + l.totalMs, 0)
    out.push({ date: from.toISOString(), value: Math.round(ms / 60000) })
  }
  return out
}
