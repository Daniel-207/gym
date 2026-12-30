import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { db } from './db.ts'
import type { BodyWeight, Exercise, Template, Workout } from './types.ts'

interface Data {
  /** Sichtbare Übungen, alphabetisch. */
  exercises: Exercise[]
  /** Auch gelöschte, für Namen in alten Trainings. */
  exerciseById: Map<string, Exercise>
  templates: Template[]
  /** Neueste zuerst. */
  workouts: Workout[]
  active: Workout | undefined
  /** Geplante Trainings, frühestes zuerst. */
  planned: Workout[]
  /** Neueste zuerst. */
  bodyWeights: BodyWeight[]
}

const Ctx = createContext<Data | null>(null)
export const useData = () => useContext(Ctx)!

export function DataProvider({ children }: { children: ReactNode }) {
  const exercises = useLiveQuery(() => db.exercises.toArray())
  const templates = useLiveQuery(() => db.templates.toArray())
  const workouts = useLiveQuery(() => db.workouts.orderBy('startedAt').reverse().toArray())
  const bodyWeights = useLiveQuery(() => db.bodyWeights.orderBy('date').reverse().toArray())

  const data = useMemo<Data | null>(() => {
    if (!exercises || !templates || !workouts || !bodyWeights) return null
    return {
      exercises: exercises.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      exerciseById: new Map(exercises.map((e) => [e.id, e])),
      templates: [...templates].sort((a, b) => a.createdAt - b.createdAt),
      workouts,
      active: workouts.find((w) => w.finishedAt === null && !w.planned),
      planned: workouts.filter((w) => w.planned).reverse(),
      bodyWeights,
    }
  }, [exercises, templates, workouts, bodyWeights])

  return data && <Ctx.Provider value={data}>{children}</Ctx.Provider>
}
