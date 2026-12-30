import { useState } from 'react'
import { inRange, LineChart, RANGES, type Range } from '../Chart.tsx'
import { useData } from '../data.tsx'
import { db } from '../db.ts'
import { clock, dayToTime, fmt, fmtDate, isoDay } from '../format.ts'
import type { BodyWeight } from '../types.ts'
import { IconButton, NumberInput, Row, Section, Segmented, Sheet } from '../ui.tsx'

export function Weight() {
  const { bodyWeights } = useData()
  const [range, setRange] = useState<Range>('all')
  const [editing, setEditing] = useState<BodyWeight | 'new' | null>(null)
  const points = inRange(bodyWeights.map((b) => ({ t: dayToTime(b.date), v: b.weight })).reverse(), range)

  return (
    <main className="page">
      <header className="title-bar">
        <h1>Gewicht</h1>
        <IconButton icon="plus" label="Gewicht eintragen" onClick={() => setEditing('new')} />
      </header>
      {bodyWeights.length === 0 ? (
        <div className="empty">
          <p>Trage ab und zu dein Körpergewicht ein, dann siehst du hier die Entwicklung.</p>
          <button className="primary" onClick={() => setEditing('new')}>Gewicht eintragen</button>
        </div>
      ) : (
        <>
          {points.length ? <LineChart points={points} label="Körpergewicht" judge={false} />
            : <p className="chart-empty">Keine Werte in diesem Zeitraum.</p>}
          <Segmented label="Zeitraum" value={range} options={RANGES} onChange={setRange} />
          <Section title="Einträge">
            <div className="list">
              {bodyWeights.map((b) => (
                <Row key={b.date} title={fmtDate(dayToTime(b.date))} sub={b.time && `${b.time} Uhr`} value={`${fmt(b.weight)} kg`} onClick={() => setEditing(b)} />
              ))}
            </div>
          </Section>
        </>
      )}
      {editing && <WeightForm entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </main>
  )
}

function WeightForm({ entry, onClose }: { entry?: BodyWeight; onClose: () => void }) {
  const { bodyWeights } = useData()
  const [weight, setWeight] = useState<number | null>(entry?.weight ?? null)
  const [date, setDate] = useState(entry?.date ?? isoDay())
  const [time, setTime] = useState(entry ? entry.time ?? '' : clock())
  const [timeChosen, setTimeChosen] = useState(!!entry)
  const pickDate = (d: string) => {
    setDate(d)
    // Die vorgeschlagene aktuelle Uhrzeit passt nur zu heute.
    if (!timeChosen) setTime(d === isoDay() ? clock() : '')
  }
  const existing = bodyWeights.find((b) => b.date === date && b.date !== entry?.date)

  return (
    <Sheet title={entry ? 'Eintrag bearbeiten' : 'Gewicht eintragen'} done="Sichern" canSave={!!weight && !!date}
      onClose={onClose} onSave={async () => {
        await db.transaction('rw', db.bodyWeights, async () => {
          if (entry && entry.date !== date) await db.bodyWeights.delete(entry.date)
          await db.bodyWeights.put({ date, weight: weight!, ...(time && { time }) })
        })
        onClose()
      }}>
      <div className="fields">
        <label className="form-row"><span>Gewicht in kg</span>
          <NumberInput label="Gewicht in kg" autoFocus value={weight} onChange={setWeight} hint={bodyWeights[0]?.weight} />
        </label>
        <label className="form-row"><span>Datum</span>
          <input type="date" value={date} max={isoDay()} onChange={(e) => pickDate(e.target.value)} />
        </label>
        <label className="form-row"><span>Uhrzeit</span>
          <input type="time" value={time} onChange={(e) => { setTime(e.target.value); setTimeChosen(true) }} />
        </label>
      </div>
      {existing && <p className="note">Ersetzt den Eintrag mit {fmt(existing.weight)} kg an diesem Tag.</p>}
      {entry && (
        <button type="button" className="secondary wide destructive"
          onClick={async () => { await db.bodyWeights.delete(entry.date); onClose() }}>Eintrag löschen</button>
      )}
    </Sheet>
  )
}
