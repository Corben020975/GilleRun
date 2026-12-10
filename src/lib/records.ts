import { exercisesOfLog, keyOf } from './progress'
import type { ExerciseDone, Session, SessionLog } from '../types/session'

/**
 * Records battus par une séance, comparés à tout l'historique précédent :
 * charge max (kg) pour un exercice chargé, sinon reps max en une série.
 */
export function newRecords(done: ExerciseDone[], previous: SessionLog[], inbox: Session[]): string[] {
  const best = new Map<string, { load: number; reps: number }>()
  for (const log of previous) {
    for (const ex of exercisesOfLog(log, inbox)) {
      const k = keyOf(ex.name)
      const cur = best.get(k) ?? { load: 0, reps: 0 }
      cur.load = Math.max(cur.load, (ex.loadKg ?? 0) + (ex.vestKg ?? 0))
      cur.reps = Math.max(cur.reps, ex.reps ?? 0)
      best.set(k, cur)
    }
  }
  const out = new Map<string, string>()
  for (const ex of done) {
    if (ex.dropped) continue
    const k = keyOf(ex.name)
    const prev = best.get(k)
    if (!prev) continue // premier essai : pas un record
    const load = (ex.loadKg ?? 0) + (ex.vestKg ?? 0)
    if (load > 0 && load > prev.load) out.set(k, `${ex.name} : ${load} kg (avant ${prev.load} kg)`)
    else if (load === 0 && prev.load === 0 && (ex.reps ?? 0) > prev.reps)
      out.set(k, `${ex.name} : ${ex.reps} reps d’affilée (avant ${prev.reps})`)
  }
  return [...out.values()]
}

/** Semaines d'affilée (lundi → dimanche) avec au moins une séance, en comptant la semaine en cours si elle en a une */
export function weekStreak(logs: SessionLog[]): number {
  const mondayKey = (d: Date) => {
    const x = new Date(d)
    x.setHours(0, 0, 0, 0)
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
    return x.getTime()
  }
  const weeks = new Set(logs.map((l) => mondayKey(new Date(l.finishedAt))))
  let w = mondayKey(new Date())
  const week = 7 * 864e5
  if (!weeks.has(w)) w -= week
  let n = 0
  // marge d'une heure pour les changements d'heure
  while ([...weeks].some((x) => Math.abs(x - w) < 3600e3)) {
    n++
    w -= week
  }
  return n
}

/** Séances terminées depuis lundi */
export function sessionsThisWeek(logs: SessionLog[], now = new Date()): number {
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return logs.filter((l) => new Date(l.finishedAt) >= monday).length
}
