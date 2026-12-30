export const MUSCLES = ['Brust', 'Rücken', 'Schultern', 'Trizeps', 'Bizeps', 'Beine'] as const
export type Muscle = (typeof MUSCLES)[number]

export interface Exercise {
  id: string
  name: string
  description: string
  createdAt: number
  /** 'triple': Gerät, bei dem sich das Gewicht auf 3 Stufen verteilt. Fehlt bei normalen Übungen. */
  kind?: 'triple'
  muscle?: Muscle
  /** Gelöscht, aber für den Verlauf alter Trainings noch vorhanden. */
  archived?: boolean
}

/** Höchstens ein Foto pro Übung, getrennt gespeichert, damit Listen schnell bleiben. */
export interface Photo {
  /** id der Übung */
  id: string
  /** Verkleinertes JPEG als data-URL. */
  data: string
}

export interface Template {
  id: string
  name: string
  exerciseIds: string[]
  createdAt: number
}

/** Gewicht je Stufe. */
export type Split = [number | null, number | null, number | null]

export interface SetEntry {
  id: string
  /** Bei 3 Stufen immer die Summe aus split. */
  weight: number | null
  split?: Split
  /** Wiederholungen aus eigener Kraft. */
  reps: number | null
  /** Zusätzliche Wiederholungen mit Hilfe. */
  assisted: number | null
  /** true = Single (einarmig), false = Double. Fehlt, solange der Satz noch unberührt ist. */
  oneArm?: boolean
}

export type Stronger = 'left' | 'equal' | 'right'

export interface WorkoutItem {
  id: string
  exerciseId: string
  sets: SetEntry[]
  /** Nur mit Single-Sätzen: welcher Arm an dem Tag stärker war. */
  stronger?: Stronger
}

export interface Workout {
  id: string
  name: string
  /** Bei geplanten Trainings der Mittag des geplanten Tages. */
  startedAt: number
  /** null = Training läuft noch oder ist erst geplant. */
  finishedAt: number | null
  items: WorkoutItem[]
  /** YYYY-MM-DD, solange das Training nur geplant und nicht gestartet ist. */
  planned?: string
  /** Übung, bei der man im laufenden Training gerade ist (id aus items). */
  current?: string
}

export interface BodyWeight {
  /** YYYY-MM-DD, ein Eintrag pro Tag. */
  date: string
  weight: number
  /** HH:MM. Fehlt bei älteren Einträgen oder wenn nichts angegeben wurde. */
  time?: string
}
