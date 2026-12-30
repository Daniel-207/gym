import Dexie, { type EntityTable } from 'dexie'
import type { BodyWeight, Exercise, Photo, SetEntry, Template, Workout, WorkoutItem } from './types.ts'
import { dayToTime } from './format.ts'
import { armToSets, cleaned } from './stats.ts'

export const db = new Dexie('gym') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  templates: EntityTable<Template, 'id'>
  workouts: EntityTable<Workout, 'id'>
  bodyWeights: EntityTable<BodyWeight, 'date'>
  photos: EntityTable<Photo, 'id'>
}

db.version(1).stores({
  exercises: 'id',
  templates: 'id',
  workouts: 'id, startedAt',
  bodyWeights: 'date',
})

const STARTER_TEMPLATES = ['Brust & Rücken', 'Schultern & Arme', 'Beine']
const starterTemplates = (existing: Template[] = []): Template[] =>
  STARTER_TEMPLATES.filter((name) => !existing.some((t) => t.name === name))
    .map((name, i) => ({ id: `split-${i}-${uid()}`, name, exerciseIds: [], createdAt: Date.now() + i }))

// Der Split als Startvorlagen: bei neuer Installation und einmalig in bestehenden Daten.
db.version(2).upgrade(async (tx) => {
  const table = tx.table<Template>('templates')
  await table.bulkAdd(starterTemplates(await table.toArray()))
})
db.version(3).upgrade(async (tx) => {
  const exercises = await tx.table<Exercise>('exercises').toArray()
  const workouts = await tx.table<Workout>('workouts').toArray()
  armToSets(exercises, workouts)
  await tx.table('exercises').bulkPut(exercises)
  await tx.table('workouts').bulkPut(workouts)
})
db.version(4).stores({ photos: 'id' })
db.on('populate', (tx) => { tx.table('templates').bulkAdd(starterTemplates()) })

// crypto.randomUUID gibt es nur über HTTPS, beim Testen im WLAN also nicht.
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

export const newSet = (): SetEntry => ({ id: uid(), weight: null, reps: null, assisted: null })
export const newItem = (exerciseId: string): WorkoutItem => ({ id: uid(), exerciseId, sets: [newSet()] })

export async function startWorkout(name: string, exerciseIds: string[] = []): Promise<string> {
  const id = uid()
  await db.workouts.add({ id, name, startedAt: Date.now(), finishedAt: null, items: exerciseIds.map(newItem) })
  return id
}

export async function planWorkout(name: string, date: string, exerciseIds: string[] = []): Promise<string> {
  const id = uid()
  await db.workouts.add({
    id, name, planned: date, startedAt: dayToTime(date), finishedAt: null, items: exerciseIds.map(newItem),
  })
  return id
}

export const replanWorkout = (id: string, date: string) =>
  editWorkout(id, (w) => { w.planned = date; w.startedAt = dayToTime(date) })

export const startPlanned = (id: string) =>
  editWorkout(id, (w) => { delete w.planned; w.startedAt = Date.now() })

/** Ändert ein Training atomar, damit schnelle Eingaben sich nicht überschreiben. */
export async function editWorkout(id: string, change: (w: Workout) => void) {
  await db.workouts.where('id').equals(id).modify((w) => { change(w) })
}

/** Liest den Stand frisch aus der Datenbank, damit die letzte Eingabe sicher dabei ist. */
export async function finishWorkout(id: string) {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id)
    if (w) await db.workouts.put({ ...cleaned(w), finishedAt: Date.now() })
  })
}

export const setCurrent = (id: string, itemId: string) => editWorkout(id, (w) => { w.current = itemId })

export async function saveTemplate(name: string, exerciseIds: string[]): Promise<string> {
  const id = uid()
  await db.templates.add({ id, name, exerciseIds, createdAt: Date.now() })
  return id
}

export async function createExercise(values: Pick<Exercise, 'name' | 'description' | 'kind' | 'muscle'>): Promise<string> {
  const id = uid()
  await db.exercises.add({ id, ...values, createdAt: Date.now() })
  return id
}

export const setPhoto = async (id: string, data: string | null) => {
  if (data) await db.photos.put({ id, data })
  else await db.photos.delete(id)
}

/** Übungen mit Trainingsdaten werden nur ausgeblendet, damit alte Trainings lesbar bleiben. */
export async function removeExercise(id: string) {
  await db.transaction('rw', db.exercises, db.templates, db.workouts, db.photos, async () => {
    const used = (await db.workouts.toArray()).some((w) => w.items.some((i) => i.exerciseId === id))
    if (used) await db.exercises.update(id, { archived: true })
    else {
      await db.exercises.delete(id)
      await db.photos.delete(id)
    }
    await db.templates.toCollection().modify((t) => {
      t.exerciseIds = t.exerciseIds.filter((e) => e !== id)
    })
  })
}
