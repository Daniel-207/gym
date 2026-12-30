import { useState } from 'react'
import { useData } from '../data.tsx'
import { db, editWorkout, newItem, saveTemplate, startWorkout } from '../db.ts'
import { back, go } from '../router.ts'
import { move } from '../stats.ts'
import { ask, IconButton, Section, Sheet, SortableList, SubPage } from '../ui.tsx'
import { PlanSheet } from './PlanSheets.tsx'
import { ExercisePicker } from './ExerciseSheets.tsx'

/** Name für eine neue Vorlage, optional mit Übungen aus einem Training. */
export function TemplateForm({ exerciseIds = [], initialName = '', open = true, onClose }: {
  exerciseIds?: string[]; initialName?: string; open?: boolean; onClose: () => void
}) {
  const [name, setName] = useState(initialName)
  return (
    <Sheet title="Neue Vorlage" done="Sichern" canSave={!!name.trim()} onClose={onClose}
      onSave={async () => {
        const id = await saveTemplate(name.trim(), exerciseIds)
        onClose()
        if (open) go(`/template/${id}`)
      }}>
      <div className="fields">
        <input className="field" placeholder="Name, z. B. Beine" aria-label="Name" data-autofocus maxLength={60}
          value={name} onChange={(e) => setName(e.target.value)} />
      </div>
    </Sheet>
  )
}

export function TemplateDetail({ id }: { id: string }) {
  const { templates, exerciseById, active } = useData()
  const [picking, setPicking] = useState(false)
  const [planning, setPlanning] = useState(false)
  const template = templates.find((t) => t.id === id)
  if (!template) return <SubPage parent="/templates"><p className="note">Diese Vorlage gibt es nicht mehr.</p></SubPage>
  const ids = template.exerciseIds
  const edit = (change: (ids: string[]) => string[]) =>
    db.templates.where('id').equals(id).modify((t) => { t.exerciseIds = change(t.exerciseIds) })

  const start = async () => {
    if (active) {
      await editWorkout(active.id, (w) => { w.items.push(...ids.map(newItem)) })
      go(`/workout/${active.id}`, true)
    } else go(`/workout/${await startWorkout(template.name, ids)}`, true)
  }

  return (
    <SubPage parent="/templates" right={
      <IconButton icon="more" label="Mehr" onClick={() => ask({
        actions: [{
          label: 'Vorlage löschen', destructive: true, onClick: () => ask({
            title: `„${template.name}“ löschen?`, message: 'Deine Trainings und Übungen bleiben erhalten.',
            actions: [{ label: 'Löschen', destructive: true, onClick: async () => { back('/templates'); await db.templates.delete(id) } }],
          }),
        }],
      })} />
    }>
      <input className="title-input" aria-label="Name der Vorlage" maxLength={60} defaultValue={template.name}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={(e) => {
          const name = e.target.value.trim()
          if (name) db.templates.update(id, { name })
          else e.target.value = template.name
        }} />
      <div className="buttons">
        <button className="primary" disabled={!ids.length} onClick={start}>{active ? 'Zum Training hinzufügen' : 'Starten'}</button>
        <button className="secondary" onClick={() => setPlanning(true)}>Planen</button>
      </div>
      <Section title="Übungen">
        {ids.length > 0 && (
          <SortableList items={ids.map((e) => ({ id: e, name: exerciseById.get(e)?.name ?? 'Gelöschte Übung' }))}
            onMove={(from, to) => edit((x) => move(x, from, to))}
            onRemove={(i) => edit((x) => x.filter((_, n) => n !== i))} />
        )}
        <button className="secondary wide" onClick={() => setPicking(true)}>Übungen hinzufügen</button>
      </Section>
      {planning && <PlanSheet templateId={id} onClose={() => { setPlanning(false) }} />}
      {picking && (
        <ExercisePicker onClose={() => setPicking(false)}
          onPick={(add) => edit((x) => [...x, ...add.filter((a) => !x.includes(a))])} />
      )}
    </SubPage>
  )
}
