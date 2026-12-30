import { useState } from 'react'
import { useData } from '../data.tsx'
import { createExercise, db } from '../db.ts'
import type { Exercise } from '../types.ts'
import { Icon, Sheet } from '../ui.tsx'

const key = (s: string) => s.trim().toLocaleLowerCase('de')

/** Übung anlegen oder bearbeiten. */
export function ExerciseForm({ exercise, initialName = '', onClose, onCreated }: {
  exercise?: Exercise; initialName?: string; onClose: () => void; onCreated?: (id: string) => void
}) {
  const { exerciseById } = useData()
  const [name, setName] = useState(exercise?.name ?? initialName)
  const [description, setDescription] = useState(exercise?.description ?? '')
  const [multiStage, setMultiStage] = useState(exercise?.kind === 'triple')
  const twin = [...exerciseById.values()].find((e) => e.id !== exercise?.id && key(e.name) === key(name))
  // Eine gelöschte Übung gleichen Namens wird beim Anlegen samt Verlauf zurückgeholt.
  const revive = !exercise && twin?.archived ? twin : undefined
  const duplicate = twin && !twin.archived

  const save = async () => {
    const values = { name: name.trim(), description: description.trim(), kind: multiStage ? 'triple' as const : undefined }
    if (exercise) await db.exercises.update(exercise.id, values)
    else if (revive) {
      await db.exercises.update(revive.id, {
        ...values, description: values.description || revive.description, archived: false,
      })
      onCreated?.(revive.id)
    } else {
      // Erst speichern, dann melden: In onCreated?.(await …) würde ohne onCreated gar nicht gespeichert.
      const id = await createExercise(values)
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
        <label className="check-row">
          <span className="row-main">
            <span className="row-title">Multi-Stage-Gewicht</span>
            <span className="row-sub">Gewicht auf 3 Stufen verteilen</span>
          </span>
          <input type="checkbox" checked={multiStage} onChange={(e) => setMultiStage(e.target.checked)} />
          <span className="check-box"><Icon name="check" size={18} /></span>
        </label>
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
          {shown.map((e) => {
            const n = picked.indexOf(e.id)
            return (
              <button type="button" key={e.id} className="row" aria-pressed={n >= 0} onClick={() => toggle(e.id)}>
                <span className="row-main"><span className="row-title">{e.name}</span></span>
                <span className={`pick ${n >= 0 ? 'on' : ''}`}>{n >= 0 && n + 1}</span>
              </button>
            )
          })}
        </div>
      </Sheet>
      {creating && (
        <ExerciseForm initialName={shown.length ? '' : query.trim()} onClose={() => setCreating(false)}
          onCreated={(id) => { setPicked((p) => [...p, id]); setQuery('') }} />
      )}
    </>
  )
}
