import { useState } from 'react'
import { inRange, Sparkline, toneOf } from '../Chart.tsx'
import { useData } from '../data.tsx'
import { fmt1, fmtDate, signed } from '../format.ts'
import { go } from '../router.ts'
import { byMuscle, progress, sessionsOf } from '../stats.ts'
import { IconButton } from '../ui.tsx'
import { ExerciseForm } from './ExerciseSheets.tsx'

export function Exercises() {
  const { exercises, workouts } = useData()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const shown = exercises.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <main className="page">
      <header className="title-bar">
        <h1>Übungen</h1>
        <IconButton icon="plus" label="Neue Übung" onClick={() => setCreating(true)} />
      </header>
      {exercises.length === 0 ? (
        <div className="empty">
          <p>Lege deine erste Übung an, z. B. Beinpresse oder Brustpresse.</p>
          <button className="primary" onClick={() => setCreating(true)}>Übung anlegen</button>
        </div>
      ) : (
        <>
          <input className="search" type="search" placeholder="Suchen" aria-label="Übung suchen"
            value={query} onChange={(e) => setQuery(e.target.value)} />
          {shown.length > 0 && <p className="list-label">Kraftwert, letzte 3 Monate</p>}
          {shown.length > 0 ? byMuscle(shown).map(([title, group]) => (
            <section className="group" key={title}>
            <h2>{title}</h2>
            <div className="list">
              {group.map((e) => {
                const sessions = sessionsOf(workouts, e.id)
                const values = progress(sessions, 'strength')
                const last = values[values.length - 1]
                const recent = inRange(values, '3m')
                const change = recent.length > 1 ? (recent[recent.length - 1].v / recent[0].v - 1) * 100 : null
                const tone = toneOf(change ?? 0)
                return (
                  <button key={e.id} className="row" onClick={() => go(`/exercise/${e.id}`)}>
                    <span className="row-main">
                      <span className="row-title">{e.name}</span>
                      <span className="row-sub">{sessions[0] ? fmtDate(sessions[0].t) : 'Noch nicht trainiert'}{e.oneArm && ' · Einarmig'}</span>
                    </span>
                    <Sparkline points={recent} tone={tone} />
                    <span className="quote">
                      <b>{last ? `${fmt1(last.v)} kg` : '–'}</b>
                      {change !== null && <span className={`text-${tone}`}>{signed(change)} %</span>}
                    </span>
                  </button>
                )
              })}
            </div>
            </section>
          )) : <p className="note">Keine Übung gefunden.</p>}
        </>
      )}
      {creating && <ExerciseForm onClose={() => setCreating(false)} />}
    </main>
  )
}
