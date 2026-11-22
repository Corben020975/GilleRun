import { useEffect, useMemo, useState } from 'react'
import { listLibrary, type LibraryItem } from '../lib/notion'

/** Liste de la Training base, avec recherche et filtre par type */
export function LibraryPicker({
  onPick,
  busyId,
}: {
  onPick: (item: LibraryItem) => void
  /** Entraînement en cours de transformation par Claude */
  busyId: string | null
}) {
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [type, setType] = useState<string | null>(null)

  async function load(force = false) {
    setError(null)
    try {
      setItems(await listLibrary(force))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const types = useMemo(
    () => [...new Set((items ?? []).map((i) => i.type).filter((t): t is string => Boolean(t)))],
    [items],
  )

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (items ?? []).filter(
      (i) =>
        (!type || i.type === type) &&
        (!q || `${i.title} ${i.tags.join(' ')} ${i.detail}`.toLowerCase().includes(q)),
    )
  }, [items, query, type])

  if (error) {
    return (
      <div className="panel">
        <p className="error-text" style={{ marginTop: 0 }}>
          {error}
        </p>
        <button type="button" className="btn btn-block" onClick={() => void load(true)}>
          Réessayer
        </button>
      </div>
    )
  }
  if (!items) return <p className="hint">Chargement de ta Training base…</p>

  return (
    <div>
      <label className="field">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher : swing, complex, EMOM…" />
      </label>
      <div className="chips" style={{ marginTop: 0 }}>
        <button type="button" className={`chip ${type === null ? 'chip-on' : ''}`} onClick={() => setType(null)}>
          Tout ({items.length})
        </button>
        {types.map((t) => (
          <button key={t} type="button" className={`chip ${type === t ? 'chip-on' : ''}`} onClick={() => setType(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="session-list">
        {shown.map((i) => (
          <button
            key={i.id}
            type="button"
            className="session-card"
            disabled={busyId != null}
            onClick={() => onPick(i)}
          >
            <div className="session-card-top">
              <h3>{busyId === i.id ? 'Claude prépare la séance…' : i.title}</h3>
              {i.type && <span className="modality-pill">{i.type}</span>}
            </div>
            <div className="session-meta">
              {i.durationMin != null && <span>{i.durationMin} min</span>}
              {i.intensity && <span>{i.intensity}</span>}
              {i.tags.slice(0, 4).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </button>
        ))}
        {shown.length === 0 && <p className="hint">Rien ne correspond.</p>}
      </div>
      <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => void load(true)}>
        Recharger depuis Notion
      </button>
    </div>
  )
}
