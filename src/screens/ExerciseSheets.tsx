import { useState } from 'react'
import { useData } from '../data.tsx'
import { createExercise, db, setPhoto } from '../db.ts'
import { byMuscle } from '../stats.ts'
import { MUSCLES, type Exercise, type Muscle } from '../types.ts'
import { Icon, Sheet } from '../ui.tsx'
import { PhotoField, usePhoto } from './Photo.tsx'

const key = (s: string) => s.trim().toLocaleLowerCase('de')

function CheckRow({ title, sub, checked, onChange }: { title: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check-row">
      <span className="row-main"><span className="row-title">{title}</span><span className="row-sub">{sub}</span></span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="check-box"><Icon name="check" size={18} /></span>
    </label>
  )
}

/** Übung anlegen oder bearbeiten. */
export function ExerciseForm({ exercise, initialName = '', onClose, onCreated }: {
  exercise?: Exercise; initialName?: string; onClose: () => void; onCreated?: (id: string) => void
}) {
  const { exerciseById } = useData()
  const [name, setName] = useState(exercise?.name ?? initialName)
  const [description, setDescription] = useState(exercise?.description ?? '')
  const [multiStage, setMultiStage] = useState(exercise?.kind === 'triple')
  const [muscle, setMuscle] = useState<Muscle | undefined>(exercise?.muscle)
  const savedPhoto = usePhoto(exercise?.id)
  /** undefined = unverändert, null = entfernt */
  const [photo, setNewPhoto] = useState<string | null>()
  const twin = [...exerciseById.values()].find((e) => e.id !== exercise?.id && key(e.name) === key(name))
  // Eine gelöschte Übung gleichen Namens wird beim Anlegen samt Verlauf zurückgeholt.
  const revive = !exercise && twin?.archived ? twin : undefined
  const duplicate = twin && !twin.archived

  const save = async () => {
    const values = {
      name: name.trim(), description: description.trim(), muscle,
      kind: multiStage ? 'triple' as const : undefined,
    }
    if (exercise) {
      await db.exercises.update(exercise.id, values)
      if (photo !== undefined) await setPhoto(exercise.id, photo)
    } else if (revive) {
      await db.exercises.update(revive.id, {
        ...values, description: values.description || revive.description, muscle: muscle ?? revive.muscle, archived: false,
      })
      if (photo) await setPhoto(revive.id, photo)
      onCreated?.(revive.id)
    } else {
      // Erst speichern, dann melden: In onCreated?.(await …) würde ohne onCreated gar nicht gespeichert.
      const id = await createExercise(values)
      if (photo) await setPhoto(id, photo)
      onCreated?.(id)
    }
    onClose()
  }

  return (
    <Sheet title={exercise ? 'Übung bearbeiten' : 'Neue Übung'} done="Sichern"
      canSave={!!name.trim() && !duplicate} onSave={save} onClose={onClose}>
      <div className="fields">
        <input className="field" placeholder="Name" aria-label="Name" data-autofocus={!exercise || undefined} maxLength={80}
          value={name} onChange={(e) => setName(e.target.value)} />
        <textarea className="field" placeholder="Aufbau: Welche Bank, welcher Griff, welche Sitzhöhe?" aria-label="Aufbau" maxLength={1000}
          rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        <PhotoField data={photo === undefined ? savedPhoto : photo} onChange={setNewPhoto} />
        <div className="chips" role="group" aria-label="Muskelgruppe">
          {MUSCLES.map((m) => (
            <button type="button" key={m} aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? undefined : m)}>{m}</button>
          ))}
        </div>
        <CheckRow title="Multi-Stage-Gewicht" sub="Gewicht auf 3 Stufen verteilen" checked={multiStage} onChange={setMultiStage} />
      </div>
      {duplicate && <p className="note">Diese Übung gibt es schon.</p>}
      {revive && <p className="note">Diese Übung gab es schon einmal. Ihr Verlauf wird wiederhergestellt.</p>}
    </Sheet>
  )
}

/** Mehrere Übungen auswählen oder direkt eine neue anlegen. */
export function ExercisePicker({ onPick, onClose }: { onPick: (ids: string[]) => void; onClose: () => void }) {
  const { exercises } = useData()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const shown = exercises.filter((e) => key(e.name).includes(key(query)))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  return (
    <>
      <Sheet title="Übungen" done={picked.length ? `Hinzufügen (${picked.length})` : 'Hinzufügen'}
        canSave={picked.length > 0} onSave={() => { onPick(picked); onClose() }} onClose={onClose}>
        {exercises.length > 0 && (
          <input className="search" type="search" placeholder="Suchen" aria-label="Übung suchen"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        <div className="list">
          <button type="button" className="row accent" onClick={() => setCreating(true)}>
            <Icon name="plus" size={20} />
            <span className="row-title">{query.trim() && !shown.length ? `„${query.trim()}“ anlegen` : 'Neue Übung'}</span>
          </button>
        </div>
        {byMuscle(shown).map(([title, group]) => (
          <section className="group" key={title}>
            <h3>{title}</h3>
            <div className="list">
              {group.map((e) => {
                const n = picked.indexOf(e.id)
                return (
                  <button type="button" key={e.id} className="row" aria-pressed={n >= 0} onClick={() => toggle(e.id)}>
                    <span className="row-main">
                      <span className="row-title">{e.name}</span>
                    </span>
                    <span className={`pick ${n >= 0 ? 'on' : ''}`}>{n >= 0 && n + 1}</span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </Sheet>
      {creating && (
        <ExerciseForm initialName={shown.length ? '' : query.trim()} onClose={() => setCreating(false)}
          onCreated={(id) => { setPicked((p) => [...p, id]); setQuery('') }} />
      )}
    </>
  )
}
