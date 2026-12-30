import type { SetEntry } from './types.ts'

const num = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, useGrouping: false })
const num1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, useGrouping: false })

export const fmt = (n: number) => num.format(n)
export const fmt1 = (n: number) => num1.format(n)

/** Akzeptiert Komma und Punkt. Leere oder ungültige Eingabe ergibt null. */
export function parseNumber(text: string, integer = false): number | null {
  const t = text.trim().replace(',', '.')
  if (!(integer ? /^\d+$/ : /^(\d+\.?\d*|\.\d+)$/).test(t)) return null
  return Math.min(Number(t), 9999)
}

export function fmtDate(t: number): string {
  const d = new Date(t)
  const today = new Date()
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
  if (days === 0) return 'Heute'
  if (days === 1) return 'Gestern'
  if (days === -1) return 'Morgen'
  return d.toLocaleDateString('de-DE', {
    weekday: 'short', day: 'numeric', month: 'short',
    ...(d.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
  })
}

/** Aktuelle Uhrzeit als HH:MM, wie sie ein Zeitfeld erwartet. */
export const clock = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Mittags, damit Zeitumstellungen den Tag nicht verschieben. */
export const dayToTime = (day: string) => new Date(`${day}T12:00:00`).getTime()

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return isoDay(d)
}

/** Montag der Woche, in der der Tag liegt. */
export const weekStart = (day: string) => addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7))

export const fmtWeek = (monday: string) => {
  const f = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })
  return `${f(monday)} – ${f(addDays(monday, 6))}`
}

export const signed = (n: number, digits = fmt1) => `${n > 0.049 ? '+' : n < -0.049 ? '−' : '±'}${digits(Math.abs(n))}`

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Verteilung auf die 3 Stufen, z. B. 20/20/10. */
export const fmtSplit = (s: SetEntry) => s.split?.map((v) => fmt(v ?? 0)).join('/')

export const fmtSet = (s: SetEntry) =>
  `${fmt(s.weight ?? 0)}${s.split ? ` (${fmtSplit(s)})` : ''} × ${s.reps ?? 0}${s.assisted ? ` +${s.assisted}` : ''}${s.oneArm ? ' Single' : ''}`
