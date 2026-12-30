import { useState, type ReactNode } from 'react'
import { backupDue, exportBackup, lastBackup } from '../backup.ts'
import { useData } from '../data.tsx'
import { startPlanned } from '../db.ts'
import { addDays, count, dayToTime, fmtDate, fmtWeek, isoDay, weekStart } from '../format.ts'
import { go } from '../router.ts'
import type { Workout } from '../types.ts'
import { Icon, IconButton, Section } from '../ui.tsx'
import { useToday } from '../useToday.ts'
import { PlanSheet, StartSheet } from './PlanSheets.tsx'
import { Settings } from './Settings.tsx'

const isoOf = (t: number) => isoDay(new Date(t))
const setCount = (w: Workout) => w.items.reduce((n, i) => n + i.sets.length, 0)

function DayRow({ date, title, sub, value, muted, today, onClick, label }: {
  date: string; title: string; sub?: string; value?: ReactNode; muted?: boolean; today?: boolean; onClick?: () => void; label?: string
}) {
  const d = new Date(dayToTime(date))
  return (
    <button className={`row day-row ${muted ? 'muted' : ''} ${today ? 'today' : ''}`} disabled={!onClick} onClick={onClick} aria-label={label}>
      <span className="day"><small>{d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</small><b>{d.getDate()}</b></span>
      <span className="row-main"><span className="row-title">{title}</span>{sub && <span className="row-sub">{sub}</span>}</span>
      {value && <span className="row-value">{value}</span>}
    </button>
  )
}

function BackupReminder({ last, onSaved }: { last: number | null; onSaved: () => void }) {
  const [failed, setFailed] = useState(false)
  const save = async () => {
    try {
      if (await exportBackup()) onSaved()
    } catch {
      setFailed(true)
    }
  }
  return (
    <div className="reminder">
      <span className="row-main">
        <span className="row-title">Backup fällig</span>
        <span className="row-sub" role="status">
          {failed ? 'Das hat nicht geklappt. Versuche es noch einmal.' : last ? `Zuletzt: ${fmtDate(last)}` : 'Noch nie gesichert'}
        </span>
      </span>
      <button className="primary" onClick={save}>Sichern</button>
    </div>
  )
}

export function Training() {
  const { workouts, active, planned, exerciseById } = useData()
  const today = useToday()
  const [open, setOpen] = useState<'settings' | 'start' | null>(null)
  const [planFor, setPlanFor] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)
  const [, refresh] = useState(0)
  const last = lastBackup()

  const names = (w: Workout) => w.items.map((i) => exerciseById.get(i.exerciseId)?.name).filter(Boolean).join(', ')
  const openWorkout = (w: Workout) => go(`/workout/${w.id}`)

  const todays = planned.filter((w) => w.planned === today)
  const doneToday = workouts.filter((w) => w.finishedAt !== null && isoOf(w.startedAt) === today)
  const next = todays[0]
  const more = active ? todays : todays.slice(1)

  const monday = addDays(weekStart(today), offset * 7)
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const weekTitle = { '-1': 'Letzte Woche', '0': 'Diese Woche', '1': 'Nächste Woche' }[String(offset)] ?? fmtWeek(monday)

  /** Alles, was an einem Tag gemacht, geplant oder verpasst wurde. Ein leerer Tag ist ein Rest Day. */
  const dayRows = (day: string) => {
    const isToday = day === today
    const items = workouts.filter((w) => (w.planned ?? isoDay(new Date(w.startedAt))) === day).reverse()
    if (!items.length) {
      return [
        <DayRow key={day} date={day} title="Rest Day" muted today={isToday}
          value={day >= today && <Icon name="plus" size={18} />}
          label={day >= today ? `${fmtDate(dayToTime(day))}: Rest Day, Training planen` : undefined}
          onClick={day >= today ? () => setPlanFor(day) : undefined} />,
      ]
    }
    return items.map((w) => (
      <DayRow key={w.id} date={day} title={w.name} today={isToday} muted={!!w.planned && day < today}
        sub={w.planned && day < today ? 'Nicht gemacht' : names(w) || 'Noch keine Übungen'}
        value={w.finishedAt !== null ? <span className="done-mark"><Icon name="check" size={16} /></span>
          : <Icon name="chevron" size={18} />}
        label={`${fmtDate(dayToTime(day))}: ${w.name}, ${w.finishedAt !== null ? 'erledigt' : !w.planned ? 'läuft' : day < today ? 'nicht gemacht' : 'geplant'}`}
        onClick={() => openWorkout(w)} />
    ))
  }

  const planRow = (w: Workout) => (
    <DayRow key={w.id} date={w.planned!} title={w.name} sub={names(w) || 'Noch keine Übungen'}
      value={<Icon name="chevron" size={18} />} onClick={() => openWorkout(w)} />
  )

  return (
    <main className="page">
      <header className="title-bar">
        <span className="overline">{new Date(dayToTime(today)).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <IconButton icon="gear" label="Einstellungen und Backup" onClick={() => setOpen('settings')} />
      </header>

      <div className="hero">
        {active ? (
          <>
            <h1>{active.name}</h1>
            <p className="gain">Läuft seit {new Date(active.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</p>
            <div className="buttons"><button className="primary" onClick={() => openWorkout(active)}>Fortsetzen</button></div>
          </>
        ) : next ? (
          <>
            <h1>{next.name}</h1>
            <p>{names(next) || 'Noch keine Übungen'}</p>
            <div className="buttons">
              <button className="primary" onClick={async () => { await startPlanned(next.id); openWorkout(next) }}>Starten</button>
              <button className="secondary" onClick={() => openWorkout(next)}>Bearbeiten</button>
            </div>
          </>
        ) : (
          <>
            <h1>{doneToday.length ? doneToday[0].name : 'Nichts geplant'}</h1>
            <p className={doneToday.length ? 'gain' : ''}>
              {doneToday.length ? `Erledigt, ${count(setCount(doneToday[0]), 'Satz', 'Sätze')}` : 'Starte spontan oder plane dein nächstes Training.'}
            </p>
            <div className="buttons">
              <button className="primary" onClick={() => setOpen('start')}>Starten</button>
              <button className="secondary" onClick={() => setPlanFor(today)}>Planen</button>
            </div>
          </>
        )}
      </div>
      {!active && backupDue(workouts, last, today) && <BackupReminder last={last} onSaved={() => refresh((n) => n + 1)} />}
      {more.length > 0 && <div className="list">{more.map(planRow)}</div>}

      <Section title={weekTitle} action={
        <span className="week-nav">
          <IconButton icon="back" label="Woche davor" onClick={() => setOffset(offset - 1)} />
          <IconButton icon="chevron" label="Woche danach" onClick={() => setOffset(offset + 1)} />
        </span>
      }>
        <div className="list">{week.flatMap(dayRows)}</div>
      </Section>

      {open === 'settings' && <Settings onClose={() => setOpen(null)} />}
      {open === 'start' && <StartSheet onClose={() => setOpen(null)} />}
      {planFor && <PlanSheet date={planFor} onClose={() => setPlanFor(null)} />}
    </main>
  )
}
