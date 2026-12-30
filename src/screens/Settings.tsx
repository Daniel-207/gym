import { useRef, useState } from 'react'
import { exportBackup, lastBackup, parseBackup, restoreBackup } from '../backup.ts'
import { count, fmtDate } from '../format.ts'
import { ask, Sheet } from '../ui.tsx'

export function Settings({ onClose }: { onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState('')
  const last = lastBackup()

  const save = async () => {
    try {
      if (await exportBackup()) setStatus('Backup erstellt.')
    } catch {
      setStatus('Das Backup konnte nicht erstellt werden.')
    }
  }

  const load = async (f: File) => {
    try {
      const data = parseBackup(await f.text())
      ask({
        title: 'Alle Daten ersetzen?',
        message: `Das Backup enthält ${count(data.workouts.length, 'Training', 'Trainings')} und ${count(data.exercises.length, 'Übung', 'Übungen')}. Die Daten auf diesem Gerät werden überschrieben.`,
        actions: [{
          label: 'Ersetzen', destructive: true, onClick: () =>
            restoreBackup(data).then(() => setStatus('Backup wiederhergestellt.'), () => setStatus('Wiederherstellen fehlgeschlagen. Deine Daten sind unverändert.')),
        }],
      })
    } catch (e) {
      setStatus((e as Error).message)
    }
  }

  return (
    <Sheet title="Backup" onClose={onClose}>
      <p className="note">Deine Daten liegen nur auf diesem Gerät. Löschst du die App, sind sie weg. Sichere sie ab und zu, z. B. in iCloud Drive.</p>
      <div className="buttons">
        <button type="button" className="primary" onClick={save}>Sichern</button>
        <button type="button" className="secondary" onClick={() => file.current!.click()}>Wiederherstellen</button>
      </div>
      <p className="note" role="status">{status || (last ? `Letztes Backup: ${fmtDate(last)}` : 'Noch kein Backup erstellt.')}</p>
      <input ref={file} type="file" accept=".json,application/json" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) load(f) }} />
    </Sheet>
  )
}
