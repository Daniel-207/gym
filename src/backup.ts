import { db } from './db.ts'
import { addDays, isoDay } from './format.ts'
import { isPhoto } from './photo.ts'
import { armToSets } from './stats.ts'
import { MUSCLES, type Workout } from './types.ts'

const LAST_KEY = 'gym:lastBackup'
export const lastBackup = () => Number(localStorage.getItem(LAST_KEY)) || null

/** Fällig, wenn seit 7 Tagen nichts gesichert wurde und es seitdem ein neues Training gibt. Ohne Backup zählt das erste Training. */
export function backupDue(workouts: Workout[], last: number | null, today = isoDay()): boolean {
  const finished = workouts.flatMap((w) => w.finishedAt ?? [])
  if (!finished.length || (last && Math.max(...finished) <= last)) return false
  return addDays(isoDay(new Date(last ?? Math.min(...finished))), 7) <= today
}

/** true, wenn gesichert wurde. false, wenn das Teilen abgebrochen wurde. */
export async function exportBackup(): Promise<boolean> {
  const data = {
    app: 'gym',
    version: 1,
    exportedAt: new Date().toISOString(),
    exercises: await db.exercises.toArray(),
    templates: await db.templates.toArray(),
    workouts: await db.workouts.toArray(),
    bodyWeights: await db.bodyWeights.toArray(),
    photos: await db.photos.toArray(),
  }
  const file = new File([JSON.stringify(data, null, 2)], `gym-backup-${isoDay()}.json`, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      throw e
    }
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  localStorage.setItem(LAST_KEY, String(Date.now()))
  return true
}

const TABLES = ['exercises', 'templates', 'workouts', 'bodyWeights', 'photos'] as const
type Backup = Record<(typeof TABLES)[number], any[]>

const isStr = (v: unknown) => typeof v === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const isNumOrNull = (v: unknown) => v === null || isNum(v)
const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)
const CHECKS: Record<(typeof TABLES)[number], (r: any) => boolean> = {
  exercises: (r) => isStr(r.id) && isStr(r.name) && isStr(r.description) && (r.kind === undefined || r.kind === 'triple') &&
    (r.muscle === undefined || MUSCLES.includes(r.muscle)) && (r.oneArm === undefined || typeof r.oneArm === 'boolean'),
  templates: (r) => isStr(r.id) && isStr(r.name) && Array.isArray(r.exerciseIds) && r.exerciseIds.every(isStr),
  workouts: (r) =>
    isStr(r.id) && isStr(r.name) && isNum(r.startedAt) && isNumOrNull(r.finishedAt) &&
    (r.current === undefined || isStr(r.current)) &&
    (r.planned === undefined || isDay(r.planned)) && Array.isArray(r.items) &&
    r.items.every((i: any) =>
      isStr(i?.id) && isStr(i.exerciseId) && Array.isArray(i.sets) &&
      (i.stronger === undefined || ['left', 'equal', 'right'].includes(i.stronger)) &&
      i.sets.every((s: any) => isStr(s?.id) && isNumOrNull(s.weight) && isNumOrNull(s.reps) && isNumOrNull(s.assisted) &&
        (s.oneArm === undefined || typeof s.oneArm === 'boolean') &&
        (s.split === undefined || (Array.isArray(s.split) && s.split.length === 3 && s.split.every(isNumOrNull))))),
  bodyWeights: (r) => isDay(r.date) && isNum(r.weight) &&
    (r.time === undefined || (isStr(r.time) && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))),
  photos: (r) => isStr(r.id) && isPhoto(r.data),
}

/** Prüft die Datei vollständig, bevor irgendetwas ersetzt wird. */
export function parseBackup(text: string): Backup {
  let data: any
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist kein gültiges Backup.')
  }
  // Ältere Backups kennen noch keine Fotos.
  if (data && typeof data === 'object') data.photos ??= []
  const valid = data?.app === 'gym' && TABLES.every((t) =>
    Array.isArray(data[t]) && data[t].every((r: any) => r && typeof r === 'object' && CHECKS[t](r)))
  if (!valid) throw new Error('Die Datei ist kein gültiges Backup.')
  if (data.version !== 1) throw new Error('Das Backup stammt aus einer neueren App-Version.')
  return data
}

export async function restoreBackup(data: Backup) {
  armToSets(data.exercises, data.workouts)
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(data[t])
    }
  })
}
