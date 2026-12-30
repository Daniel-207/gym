import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, setPhoto } from '../db.ts'
import { shrinkPhoto } from '../photo.ts'
import { ask, Icon, Sheet } from '../ui.tsx'

export const usePhoto = (exerciseId?: string) =>
  useLiveQuery(async () => (exerciseId ? (await db.photos.get(exerciseId))?.data : undefined), [exerciseId])

const failed = () => ask({ title: 'Foto nicht gespeichert', message: 'Das hat nicht geklappt. Versuche es mit einem anderen Foto.', actions: [], cancel: 'OK' })

/** Öffnet auf dem iPhone die Auswahl zwischen Kamera und Fotos. */
function PhotoButton({ label, className, onPhoto }: { label: string; className: string; onPhoto: (data: string) => void | Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return (
    <label className={`photo-button ${className}`}>
      <input type="file" accept="image/*" aria-label={label} disabled={busy} onChange={async (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        setBusy(true)
        try {
          await onPhoto(await shrinkPhoto(file))
        } catch {
          failed()
        } finally {
          setBusy(false)
        }
      }} />
      {!className.includes('primary') && <Icon name="camera" size={20} />}{busy ? 'Wird verkleinert …' : label}
    </label>
  )
}

/** Foto im Formular. Gespeichert wird erst mit der Übung. */
export function PhotoField({ data, onChange }: { data?: string | null; onChange: (data: string | null) => void }) {
  if (!data) return <PhotoButton label="Foto hinzufügen" className="field" onPhoto={onChange} />
  return (
    <div className="photo-field">
      <img src={data} alt="Foto der Übung" />
      <PhotoButton label="Ersetzen" className="secondary" onPhoto={onChange} />
      <button type="button" className="text-button text-loss" onClick={() => onChange(null)}>Entfernen</button>
    </div>
  )
}

function PhotoSheet({ exerciseId, name, data, onClose }: { exerciseId: string; name: string; data: string; onClose: () => void }) {
  return (
    <Sheet title={name} onClose={onClose}>
      <img className="photo-full" src={data} alt={`Foto zu ${name}`} />
      <div className="buttons">
        <PhotoButton label="Ersetzen" className="secondary" onPhoto={(d) => setPhoto(exerciseId, d)} />
        <button type="button" className="secondary text-loss" onClick={() => ask({
          title: 'Foto löschen?',
          actions: [{ label: 'Löschen', destructive: true, onClick: async () => { onClose(); await setPhoto(exerciseId, null) } }],
        })}>Löschen</button>
      </div>
    </Sheet>
  )
}

/** Foto auf der Seite der Übung, speichert sofort. `thumb`: kleines Bild im Training, ohne Foto erscheint dort nichts. */
export function ExercisePhoto({ exerciseId, name, thumb }: { exerciseId: string; name: string; thumb?: boolean }) {
  const data = usePhoto(exerciseId)
  const [open, setOpen] = useState(false)
  if (!data) return thumb ? null : <PhotoButton label="Foto hinzufügen" className="photo-add" onPhoto={(d) => setPhoto(exerciseId, d)} />
  return (
    <>
      <button className={thumb ? 'photo-thumb' : 'photo-preview'} aria-label={`Foto zu ${name} öffnen`} onClick={() => setOpen(true)}>
        <img src={data} alt="" />
      </button>
      {open && <PhotoSheet exerciseId={exerciseId} name={name} data={data} onClose={() => setOpen(false)} />}
    </>
  )
}
