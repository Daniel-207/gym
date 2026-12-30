import { useState } from 'react'
import { useData } from '../data.tsx'
import { go } from '../router.ts'
import { IconButton, Row } from '../ui.tsx'
import { TemplateForm } from './TemplateDetail.tsx'

export function Templates() {
  const { templates, exerciseById } = useData()
  const [creating, setCreating] = useState(false)
  return (
    <main className="page">
      <header className="title-bar">
        <h1>Vorlagen</h1>
        <IconButton icon="plus" label="Neue Vorlage" onClick={() => setCreating(true)} />
      </header>
      {templates.length === 0 ? (
        <div className="empty">
          <p>Speichere Trainings, die du öfter machst. Dann kannst du sie mit wenigen Tipps planen und starten.</p>
          <button className="primary" onClick={() => setCreating(true)}>Vorlage anlegen</button>
        </div>
      ) : (
        <div className="list">
          {templates.map((t) => (
            <Row key={t.id} title={t.name} onClick={() => go(`/template/${t.id}`)} value={t.exerciseIds.length || undefined}
              sub={t.exerciseIds.map((id) => exerciseById.get(id)?.name).filter(Boolean).join(', ') || 'Noch keine Übungen'} />
          ))}
        </div>
      )}
      {creating && <TemplateForm onClose={() => setCreating(false)} />}
    </main>
  )
}
