import { useLayoutEffect, useRef, useState } from 'react'
import { inRange, LineChart, RANGES, type Range } from '../Chart.tsx'
import { useData } from '../data.tsx'
import { db, removeExercise } from '../db.ts'
import { fmt, fmt1, fmtDate, fmtSplit } from '../format.ts'
import { back, go } from '../router.ts'
import { mostlySingle, ofArm, progress, sessionsOf, type Metric } from '../stats.ts'
import type { Exercise } from '../types.ts'
import { ask, Icon, IconButton, Section, Segmented, SubPage } from '../ui.tsx'
import { ExerciseForm } from './ExerciseSheets.tsx'
import { ExercisePhoto } from './Photo.tsx'

const METRICS: [Metric, string][] = [['strength', 'Kraftwert'], ['weight6', 'Gewicht ab 6 Wdh.']]
type Arm = 'double' | 'single'
const ARMS: [Arm, string][] = [['double', 'Double'], ['single', 'Single']]
const EXPLAIN: Record<Metric, string> = {
  strength: 'Verbindet Gewicht und Wiederholungen: das geschätzte Gewicht, das du einmal schaffen würdest. Es zählt der beste Satz pro Training, ohne Wiederholungen mit Hilfe.',
  weight6: 'Das höchste Gewicht pro Training, das du mindestens 6-mal ohne Hilfe geschafft hast.',
}

/** Freitext zum Aufbau der Übung. Speichert beim Tippen und wächst mit dem Text. */
function SetupNote({ exercise }: { exercise: Exercise }) {
  const [text, setText] = useState(exercise.description)
  const saved = useRef(exercise.description)
  const field = useRef<HTMLTextAreaElement>(null)
  // Übernimmt Änderungen aus „Übung bearbeiten“.
  if (exercise.description !== saved.current && document.activeElement !== field.current) {
    saved.current = exercise.description
    setText(exercise.description)
  }
  useLayoutEffect(() => {
    const el = field.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text])
  return (
    <label className="setup">
      <span>Aufbau</span>
      <textarea ref={field} rows={1} maxLength={1000} value={text}
        placeholder="Welche Bank, welcher Griff, welche Sitzhöhe?"
        onChange={(e) => {
          setText(e.target.value)
          saved.current = e.target.value
          db.exercises.update(exercise.id, { description: e.target.value })
        }} />
    </label>
  )
}

export function ExerciseDetail({ id }: { id: string }) {
  const { exerciseById, workouts } = useData()
  const [metric, setMetric] = useState<Metric>('strength')
  const [arm, setArm] = useState<Arm>()
  const [range, setRange] = useState<Range>('all')
  const [editing, setEditing] = useState(false)
  const exercise = exerciseById.get(id)
  if (!exercise) return <SubPage parent="/exercises"><p className="note">Diese Übung gibt es nicht mehr.</p></SubPage>

  const sessions = sessionsOf(workouts, id)
  const both = ofArm(sessions, true).length > 0 && ofArm(sessions, false).length > 0
  const shownArm = (both && arm) || (mostlySingle(sessions) ? 'single' : 'double')
  const all = progress(ofArm(sessions, shownArm === 'single'), metric)
  const points = inRange(all, range)
  const best = all.length ? all.reduce((a, b) => (b.v > a.v ? b : a)) : null
  const label = METRICS.find(([m]) => m === metric)![1]

  const remove = () => ask({
    title: `„${exercise.name}“ löschen?`,
    message: 'Die Übung verschwindet aus Liste und Vorlagen. Vergangene Trainings bleiben erhalten.',
    actions: [{ label: 'Löschen', destructive: true, onClick: async () => { back('/exercises'); await removeExercise(id) } }],
  })

  return (
    <SubPage parent="/exercises" right={!exercise.archived && (
      <IconButton icon="more" label="Mehr" onClick={() => ask({
        actions: [
          { label: 'Übung bearbeiten', onClick: () => setEditing(true) },
          { label: 'Übung löschen', destructive: true, onClick: remove },
        ],
      })} />
    )}>
      <h1 className="detail-title">{exercise.name}</h1>
      {!exercise.archived && (
        <button className="tags" onClick={() => setEditing(true)}>
          {exercise.muscle ?? 'Muskelgruppe wählen'}<Icon name="chevron" size={16} />
        </button>
      )}
      <SetupNote key={id} exercise={exercise} />
      <ExercisePhoto key={`photo-${id}`} exerciseId={id} name={exercise.name} />

      {sessions.length === 0 ? (
        <div className="empty"><p>Sobald du diese Übung trainiert hast, siehst du hier deinen Verlauf.</p></div>
      ) : (
        <>
          {both && <Segmented label="Single oder Double" value={shownArm} options={ARMS} onChange={setArm} />}
          {points.length ? (
            <LineChart points={points} label={label} action={
              <button className="info" aria-label={`Was bedeutet ${label}?`}
                onClick={() => ask({ title: label, message: EXPLAIN[metric], actions: [], cancel: 'Verstanden' })}>
                <Icon name="info" size={20} />
              </button>
            } />
          ) : <p className="chart-empty">{all.length ? 'Keine Werte in diesem Zeitraum.' : 'Noch kein Satz mit 6 eigenen Wiederholungen.'}</p>}
          <Segmented label="Zeitraum" value={range} options={RANGES} onChange={setRange} />

          <Section title="Messwert">
            <Segmented label="Messwert" value={metric} options={METRICS} onChange={setMetric} />
            <dl className="facts">
              {best && <div><dt>Bestwert</dt><dd>{fmt1(best.v)} kg<small>{fmtDate(best.t)}</small></dd></div>}
              <div><dt>Trainings mit dieser Übung</dt><dd>{sessions.length}</dd></div>
            </dl>
          </Section>

          <Section title="Verlauf">
            <div className="list">
              {sessions.map((s) => (
                <button key={s.workoutId} className="row history" onClick={() => go(`/workout/${s.workoutId}`)}>
                  <span className="history-date">{fmtDate(s.t)}</span>
                  <span className="history-sets">
                    {s.sets.map((x) => (
                      <span key={x.id}><b>{fmt(x.weight!)} kg</b>{x.split && <em> ({fmtSplit(x)})</em>} × {x.reps ?? 0}{x.assisted ? <em> +{x.assisted} mit Hilfe</em> : null}{x.oneArm && <em> Single</em>}</span>
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </Section>
        </>
      )}
      {editing && <ExerciseForm exercise={exercise} onClose={() => setEditing(false)} />}
    </SubPage>
  )
}
