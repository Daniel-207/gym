import { useState } from 'react'
import { useData } from '../data.tsx'
import { planWorkout, startWorkout } from '../db.ts'
import { isoDay } from '../format.ts'
import { go } from '../router.ts'
import type { Template } from '../types.ts'
import { Row, Sheet } from '../ui.tsx'

const useTemplateSub = () => {
  const { exerciseById } = useData()
  return (t: Template) => t.exerciseIds.map((id) => exerciseById.get(id)?.name).filter(Boolean).join(', ') || 'Noch keine Übungen'
}

/** Training sofort starten, leer oder aus einer Vorlage. */
export function StartSheet({ onClose }: { onClose: () => void }) {
  const { templates } = useData()
  const sub = useTemplateSub()
  const start = async (name: string, ids?: string[]) => {
    const id = await startWorkout(name, ids)
    onClose()
    go(`/workout/${id}`)
  }
  return (
    <Sheet title="Training starten" done="Schließen" onClose={onClose}>
      <div className="list">
        <Row title="Leeres Training" sub="Übungen selbst zusammenstellen" onClick={() => start('Training')} />
        {templates.map((t) => <Row key={t.id} title={t.name} sub={sub(t)} onClick={() => start(t.name, t.exerciseIds)} />)}
      </div>
    </Sheet>
  )
}

/** Training für einen Tag vormerken. */
export function PlanSheet({ date: initial = isoDay(), templateId, onClose }: {
  date?: string; templateId?: string; onClose: () => void
}) {
  const { templates } = useData()
  const sub = useTemplateSub()
  const [date, setDate] = useState(initial)
  const [choice, setChoice] = useState(templateId ?? templates[0]?.id ?? '')
  const template = templates.find((t) => t.id === choice)

  const save = async () => {
    const id = await planWorkout(template?.name ?? 'Training', date, template?.exerciseIds)
    onClose()
    // Ohne Vorlage fehlen noch die Übungen, deshalb gleich öffnen.
    if (!template) go(`/workout/${id}`)
  }
  const option = (id: string, title: string, text: string) => (
    <button type="button" key={id} className="row" aria-pressed={choice === id} onClick={() => setChoice(id)}>
      <span className="row-main"><span className="row-title">{title}</span><span className="row-sub">{text}</span></span>
      <span className={`radio ${choice === id ? 'on' : ''}`} />
    </button>
  )

  return (
    <Sheet title="Training planen" done="Planen" canSave={!!date} onSave={save} onClose={onClose}>
      <label className="form-row"><span>Tag</span>
        <input type="date" value={date} min={isoDay()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <h2 className="sheet-label">Training</h2>
      <div className="list">
        {templates.map((t) => option(t.id, t.name, sub(t)))}
        {option('', 'Ohne Vorlage', 'Übungen selbst zusammenstellen')}
      </div>
    </Sheet>
  )
}
