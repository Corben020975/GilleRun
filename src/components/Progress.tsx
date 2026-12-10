import { useMemo, useState } from 'react'
import { exerciseSeries, minutesPerWeek, rpeSeries, type Point } from '../lib/progress'
import { getInbox } from '../lib/storage'
import { monthLabel, shareMonthlyReport } from '../lib/report'
import type { SessionLog } from '../types/session'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })

/** Courbe simple en SVG : points reliés, valeurs min/max et dates aux extrémités */
function LineChart({ points, unit, bars = false }: { points: Point[]; unit: string; bars?: boolean }) {
  if (points.length === 0) return <p className="hint">Pas encore de données.</p>
  const W = 320
  const H = 140
  const pad = { l: 34, r: 10, t: 12, b: 22 }
  const values = points.map((p) => p.value)
  const max = Math.max(...values)
  // Valeurs toutes égales : on part de 0 pour garder une échelle lisible
  const min = bars || Math.min(...values) === max ? 0 : Math.min(...values)
  const span = max - min || 1
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1))
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b)
  const last = points[points.length - 1]
  const first = points[0]
  const delta = last.value - first.value
  const u = (v: number) => `${Math.round(v)}${unit.startsWith('/') ? '' : ' '}${unit}`
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Évolution en ${unit}`}>
        <line x1={pad.l} x2={W - pad.r} y1={y(max)} y2={y(max)} className="chart-grid" />
        <line x1={pad.l} x2={W - pad.r} y1={y(min)} y2={y(min)} className="chart-grid" />
        <text x={pad.l - 6} y={y(max) + 4} className="chart-label" textAnchor="end">
          {Math.round(max)}
        </text>
        <text x={pad.l - 6} y={y(min) + 4} className="chart-label" textAnchor="end">
          {Math.round(min)}
        </text>
        {bars ? (
          points.map((p, i) => {
            const w = Math.max(6, (W - pad.l - pad.r) / points.length - 8)
            return (
              <rect
                key={p.date}
                x={x(i) - w / 2}
                y={y(p.value)}
                width={w}
                height={Math.max(0, y(0) - y(p.value))}
                rx={3}
                className="chart-bar"
              />
            )
          })
        ) : (
          <>
            <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} className="chart-line" />
            {points.map((p, i) => (
              <circle key={p.date + i} cx={x(i)} cy={y(p.value)} r={3.5} className="chart-dot" />
            ))}
          </>
        )}
        <text x={x(0)} y={H - 4} className="chart-label" textAnchor={points.length === 1 ? 'middle' : 'start'}>
          {shortDate(first.date)}
        </text>
        {points.length > 1 && (
          <text x={x(points.length - 1)} y={H - 4} className="chart-label" textAnchor="end">
            {shortDate(last.date)}
          </text>
        )}
      </svg>
      {!bars && points.length > 1 && (
        <p className="hint" style={{ margin: '4px 0 0' }}>
          Dernière : {u(last.value)} · {delta === 0 ? 'stable' : `${delta > 0 ? '+' : '−'}${u(Math.abs(delta))}`} depuis le{' '}
          {shortDate(first.date)}
        </p>
      )}
    </div>
  )
}

export function Progress({ logs }: { logs: SessionLog[] }) {
  const series = useMemo(() => exerciseSeries(logs, getInbox()), [logs])
  const [selected, setSelected] = useState<string | null>(null)
  const current = series.find((s) => s.key === selected) ?? series[0]
  const rpe = rpeSeries(logs)
  const weeks = minutesPerWeek(logs)

  const [pdfError, setPdfError] = useState('')
  const now = new Date()
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const months = [0, 1, 2].map((k) => ym(new Date(now.getFullYear(), now.getMonth() - k, 1)))

  return (
    <div>
      <p className="section-label">Minutes par semaine</p>
      <div className="panel">
        <LineChart points={weeks} unit="min" bars />
      </div>

      <p className="section-label">Ressenti des séances</p>
      <div className="panel">
        <LineChart points={rpe} unit="/10" />
      </div>

      <p className="section-label">Par exercice</p>
      {series.length === 0 ? (
        <div className="empty-state">
          <strong>Pas encore de courbe</strong>
          Elles se dessinent dès tes prochaines séances terminées.
        </div>
      ) : (
        <div className="panel">
          <div className="chips">
            {series.slice(0, 24).map((s) => (
              <button
                key={s.key}
                type="button"
                className={`chip${current?.key === s.key ? ' chip-on' : ''}`}
                onClick={() => setSelected(s.key)}
              >
                {s.name} <small>{s.sessions}</small>
              </button>
            ))}
          </div>
          {current && (
            <>
              {current.maxLoad.length > 0 && (
                <>
                  <p className="hint">Charge max (kg)</p>
                  <LineChart points={current.maxLoad} unit="kg" />
                </>
              )}
              <p className="hint">
                {current.volumeUnit === 'kg'
                  ? 'Volume : reps × charge (kg)'
                  : current.volumeUnit === 's'
                    ? 'Temps total (s)'
                    : 'Reps totales'}
              </p>
              <LineChart points={current.volume} unit={current.volumeUnit} />
            </>
          )}
        </div>
      )}
      <p className="section-label">Bilan PDF</p>
      <div className="panel">
        <p className="hint" style={{ marginTop: 0 }}>
          Séances, temps, ressenti et records du mois, à partager.
        </p>
        <div className="chips">
          {months.map((m) => (
            <button
              key={m}
              type="button"
              className="chip"
              onClick={() => void shareMonthlyReport(m).catch(() => setPdfError('PDF impossible à créer'))}
            >
              {monthLabel(m)}
            </button>
          ))}
        </div>
        {pdfError && <p className="error-text">{pdfError}</p>}
      </div>
    </div>
  )
}
