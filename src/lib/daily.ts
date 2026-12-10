// « Séance du jour » : demande à Claude une séance adaptée à la récupération
// (historique récent) et, si Fuel 51 l'a transmis, à ce qui a été mangé aujourd'hui.

import { getLogs } from './storage'

const FUEL_KEY = 'arena51.fuelDay'

export type FuelDay = { day: string; kcal: number; goal?: number; prot?: number; protGoal?: number }

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Lit arena51://jour?day=…&kcal=… envoyé par Fuel 51. Renvoie true si c'était ce lien. */
export function readFuelLink(url: string | undefined | null): boolean {
  if (!url || !url.startsWith('arena51://jour')) return false
  try {
    const p = new URL(url.replace('arena51://', 'https://arena51/')).searchParams
    const num = (k: string) => {
      const v = Number(p.get(k))
      return p.get(k) != null && Number.isFinite(v) && v >= 0 && v < 20000 ? Math.round(v) : undefined
    }
    const day = p.get('day') ?? ''
    const kcal = num('kcal')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || kcal == null) return true
    const data: FuelDay = { day, kcal, goal: num('goal'), prot: num('prot'), protGoal: num('protGoal') }
    localStorage.setItem(FUEL_KEY, JSON.stringify(data))
  } catch {
    /* lien illisible */
  }
  return true
}

/** Bilan Fuel 51 du jour, s'il a été envoyé aujourd'hui */
export function fuelToday(): FuelDay | null {
  try {
    const d = JSON.parse(localStorage.getItem(FUEL_KEY) || 'null') as FuelDay | null
    return d && d.day === todayISO() ? d : null
  } catch {
    return null
  }
}

/** État de récupération en une phrase, d'après l'historique */
export function recoveryLine(): string {
  const logs = getLogs()
  if (!logs.length) return 'Aucune séance récente.'
  const last = logs[0]
  const days = Math.floor((Date.now() - new Date(last.finishedAt).getTime()) / 864e5)
  const week = logs.filter((l) => Date.now() - new Date(l.finishedAt).getTime() < 7 * 864e5)
  const minutes = Math.round(week.reduce((a, l) => a + l.totalMs, 0) / 60000)
  const rpes = logs.slice(0, 3).map((l) => l.rpe).filter((r): r is number => r != null)
  const avg = rpes.length ? Math.round((rpes.reduce((a, r) => a + r, 0) / rpes.length) * 10) / 10 : null
  const drops = logs.slice(0, 3).reduce((a, l) => a + l.blockLogs.filter((b) => b.dropped).length, 0)
  const bits = [
    days === 0 ? 'dernière séance aujourd’hui' : days === 1 ? 'dernière séance hier' : `dernière séance il y a ${days} jours`,
    `${week.length} séance(s) et ${minutes} min sur 7 jours`,
  ]
  if (avg != null) bits.push(`ressenti moyen des 3 dernières : ${avg}/10`)
  if (drops) bits.push(`${drops} exercice(s) allégé(s) sur les 3 dernières`)
  return bits.join(', ') + '.'
}

/** Demande envoyée à Claude */
export function dailyRequest(): string {
  const parts = [
    'Propose ma séance du jour.',
    `Récupération : ${recoveryLine()}`,
    'Si la fatigue est élevée (ressenti moyen ≥ 8, allègements, ou séance hier très dure), fais une séance plus légère ou de mobilité ; si je suis reposé, une séance plus exigeante.',
  ]
  const fuel = fuelToday()
  if (fuel) {
    const food = [`${fuel.kcal} kcal mangées aujourd’hui${fuel.goal ? ` sur un objectif de ${fuel.goal}` : ''}`]
    if (fuel.prot != null) food.push(`${fuel.prot} g de protéines${fuel.protGoal ? ` sur ${fuel.protGoal}` : ''}`)
    parts.push(
      `Alimentation (Fuel 51) : ${food.join(', ')}. Si l’apport est très bas, évite une séance longue et très intense.`,
    )
  }
  return parts.join('\n')
}
