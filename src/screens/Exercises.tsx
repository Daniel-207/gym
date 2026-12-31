import { useState } from 'react'
import { inRange, Sparkline, toneOf } from '../Chart.tsx'
import { useData } from '../data.tsx'
import { fmt, fmtDate, signed } from '../format.ts'
import { go } from '../router.ts'
import { byMuscle, mostlySingle, ofArm, progress, sessionsOf } from '../stats.ts'
import { IconButton } from '../ui.tsx'
import { ExerciseForm } from './ExerciseSheets.tsx'

// Bleibt beim Öffnen einer Übung erhalten, damit man danach in derselben Gruppe weitermacht.
let savedGroup: string | null = null

export function Exercises() {
  const { exercises, workouts } = useData()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [picked, setPicked] = useState(savedGroup)
  const groups = byMuscle(exercises).map(([title]) => title)
  const group = picked && groups.includes(picked) ? picked : null
  const pick = (g: string | null) => { savedGroup = g; setPicked(g) }
  const shown = byMuscle(exercises.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase())))
    .filter(([title]) => !group || title === group)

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
          {groups.length > 1 && (
            <div className="filter" role="group" aria-label="Nach Muskelgruppe filtern">
              {[null, ...groups].map((g) => (
                <button key={g ?? 'Alle'} aria-pressed={g === group} onClick={() => pick(g)}>{g ?? 'Alle'}</button>
              ))}
            </div>
          )}
          {shown.length > 0 && <p className="list-label">Höchstes Gewicht pro Training, letzte 3 Monate</p>}
          {shown.length > 0 ? shown.map(([title, list]) => (
            <section className="group" key={title}>
            {!group && <h2>{title}</h2>}
            <div className="list">
              {list.map((e) => {
                const sessions = sessionsOf(workouts, e.id)
                const single = mostlySingle(sessions)
                const values = progress(ofArm(sessions, single))
                const last = values[values.length - 1]
                const recent = inRange(values, '3m')
                const change = recent.length > 1 ? (recent[recent.length - 1].v / recent[0].v - 1) * 100 : null
                const tone = toneOf(change ?? 0)
                return (
                  <button key={e.id} className="row" onClick={() => go(`/exercise/${e.id}`)}>
                    <span className="row-main">
                      <span className="row-title">{e.name}</span>
                      <span className="row-sub">{sessions[0] ? fmtDate(sessions[0].t) : 'Noch nicht trainiert'}{single && ' · Single'}</span>
                    </span>
                    <Sparkline points={recent} tone={tone} />
                    <span className="quote">
                      <b>{last ? `${fmt(last.v)} kg` : '–'}</b>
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
