import { MUSCLES } from './types.ts'
import type { Exercise, SetEntry, Split, Workout, Muscle, Stronger } from './types.ts'

export type Metric = 'strength' | 'weight6'
export interface Point { t: number; v: number }
export interface Session { workoutId: string; t: number; sets: SetEntry[]; stronger?: Stronger }

/** Ein Satz zählt, sobald Gewicht und mindestens eine Wiederholung eingetragen sind. */
export function isComplete(s: SetEntry): boolean {
  return s.weight !== null && (s.reps ?? 0) + (s.assisted ?? 0) > 0
}

export function hasInput(s: SetEntry): boolean {
  return s.weight !== null || s.reps !== null || s.assisted !== null
}

/** Gesamtgewicht aller Stufen, null solange keine eingetragen ist. */
export function splitTotal(split: Split): number | null {
  if (split.every((v) => v === null)) return null
  return Math.round(split.reduce<number>((sum, v) => sum + (v ?? 0), 0) * 100) / 100
}

/** Geschätztes Maximum für eine Wiederholung (Epley), nur mit eigenen Wiederholungen. */
export function strength(s: SetEntry): number | null {
  if (s.weight === null || !s.reps) return null
  return s.reps === 1 ? s.weight : s.weight * (1 + s.reps / 30)
}

export function setValue(s: SetEntry, metric: Metric): number | null {
  if (metric === 'strength') return strength(s)
  return s.weight !== null && (s.reps ?? 0) >= 6 ? s.weight : null
}

/** Alle abgeschlossenen Einheiten einer Übung, neueste zuerst. */
export function sessionsOf(workouts: Workout[], exerciseId: string, before = Infinity): Session[] {
  return workouts
    .filter((w) => w.finishedAt !== null && w.startedAt < before)
    .map((w) => ({
      workoutId: w.id,
      t: w.startedAt,
      sets: w.items.filter((i) => i.exerciseId === exerciseId).flatMap((i) => i.sets).filter(isComplete),
      stronger: w.items.find((i) => i.exerciseId === exerciseId && i.stronger)?.stronger,
    }))
    .filter((s) => s.sets.length > 0)
    .sort((a, b) => b.t - a.t)
}

/** Einarmig beginnt man mit dem schwächeren Arm. Es zählt die letzte Angabe, auch wenn sie beim letzten Mal fehlte. */
export function startArm(sessions: Session[]): string | null {
  const known = sessions.find((s) => s.stronger)?.stronger
  return known === 'left' ? 'rechts' : known === 'right' ? 'links' : null
}

/** Bester Wert pro Einheit, älteste zuerst. */
export function progress(sessions: Session[], metric: Metric): Point[] {
  return sessions
    .flatMap((s) => {
      const values = s.sets.map((x) => setValue(x, metric)).filter((v): v is number => v !== null)
      return values.length ? [{ t: s.t, v: Math.max(...values) }] : []
    })
    .sort((a, b) => a.t - b.t)
}

/** Single oder Double: die eigene Angabe, sonst wie letztes Mal, außer es wurde heute schon anders begonnen. */
export function isSingle(sets: SetEntry[], index: number, last: SetEntry[] = []): boolean {
  const own = sets[index]?.oneArm
  if (own !== undefined) return own
  if (index === 0) return !!last[0]?.oneArm
  const prev = isSingle(sets, index - 1, last)
  const before = last[index - 1]
  if (!last[index] || (before && prev !== !!before.oneArm)) return prev
  return !!last[index].oneArm
}

/** Graue Werte für einen Satz: letztes Mal oder der Satz davor. Single und Double werden nie vermischt. */
export function hintFor(sets: SetEntry[], index: number, last: SetEntry[] = []) {
  const single = isSingle(sets, index, last)
  const fits = (s?: SetEntry) => (s && !!s.oneArm === single ? s : undefined)
  const prev = index > 0 && isSingle(sets, index - 1, last) === single ? sets[index - 1] : undefined
  const same = fits(last[index]) ?? (prev ? undefined : last.find(fits))
  // Wurde heute bereits ein anderes Gewicht gewählt als letztes Mal, gilt das heutige.
  const before = fits(last[index - 1])
  const changedToday = prev && prev.weight !== null &&
    (prev.weight !== before?.weight || String(prev.split) !== String(before?.split))
  const source = changedToday || !same ? prev : same
  return {
    weight: source?.weight ?? null,
    split: source?.split,
    reps: same?.reps ?? prev?.reps ?? null,
  }
}

/** Nur die Single- oder nur die Double-Sätze, denn ihre Gewichte sind nicht vergleichbar. */
export function ofArm(sessions: Session[], single: boolean): Session[] {
  return sessions.map((s) => ({ ...s, sets: s.sets.filter((x) => !!x.oneArm === single) })).filter((s) => s.sets.length > 0)
}

/** Die Art, in der die Übung öfter gemacht wurde. */
export const mostlySingle = (sessions: Session[]) => ofArm(sessions, true).length > ofArm(sessions, false).length

/** Früher galt „Einarmig“ für die ganze Übung. Überträgt die Angabe auf die Sätze. */
export function armToSets(exercises: Exercise[], workouts: Workout[]) {
  const single = new Set<string>()
  for (const e of exercises as (Exercise & { oneArm?: boolean })[]) {
    if (e.oneArm) single.add(e.id)
    delete e.oneArm
  }
  for (const i of workouts.flatMap((w) => w.items)) {
    for (const s of i.sets) if (single.has(i.exerciseId) || hasInput(s)) s.oneArm ??= single.has(i.exerciseId)
  }
}

/** Ergänzt fehlendes Gewicht aus den grauen Werten. Nicht belegte Stufen werden 0. */
export function filledWeight(s: SetEntry, hint: { weight: number | null; split?: Split }, triple: boolean): Partial<SetEntry> {
  if (!triple) return s.weight === null && hint.weight !== null ? { weight: hint.weight, split: undefined } : {}
  if (!s.split && s.weight !== null) return {}
  if (!s.split?.some((v) => v !== null) && !hint.split) return {}
  const split = [0, 1, 2].map((i) => s.split?.[i] ?? hint.split?.[i] ?? 0) as Split
  return { split, weight: splitTotal(split) }
}

/** Entfernt leere und unvollständige Sätze sowie Übungen ohne Sätze. */
export function cleaned({ current: _, ...w }: Workout): Workout {
  return {
    ...w,
    items: w.items
      .map((i) => ({ ...i, sets: i.sets.filter(isComplete).map((s) => ({
        ...s, reps: s.reps ?? 0, oneArm: !!s.oneArm, ...(s.split && { split: s.split.map((v) => v ?? 0) as Split }),
      })) }))
      .map(({ stronger, ...i }) => (stronger && i.sets.some((s) => s.oneArm) ? { ...i, stronger } : i))
      .filter((i) => i.sets.length > 0),
  }
}

/** Position der aktuellen Übung: die gemerkte, sonst die erste ohne fertigen Satz. */
export function currentIndex(w: Workout): number {
  const saved = w.items.findIndex((i) => i.id === w.current)
  if (saved >= 0) return saved
  return Math.max(0, w.items.findIndex((i) => !i.sets.some(isComplete)))
}

const untouched = (i: Workout['items'][number]) => !i.sets.some(hasInput)

/** Nächste Übung ohne Eintrag, erst danach, dann von vorn. -1, wenn keine mehr offen ist. */
export function nextOpen(w: Workout, index: number): number {
  const order = w.items.map((_, n) => (index + 1 + n) % w.items.length).filter((n) => n !== index)
  return order.find((n) => untouched(w.items[n])) ?? -1
}

/** Gerät besetzt: Die nächste offene Übung kommt zuerst, die aktuelle direkt danach. */
export function postpone(w: Workout, index: number) {
  const next = nextOpen(w, index)
  if (next < 0) return
  w.current = w.items[next].id
  if (next > index) w.items = move(w.items, index, next)
}

/** Springt zu einer Übung. Eine spätere, noch offene Übung wird dabei vorgezogen. */
export function pullForward(w: Workout, id: string) {
  const now = currentIndex(w)
  const from = w.items.findIndex((i) => i.id === id)
  if (from < 0) return
  if (from > now && untouched(w.items[from])) {
    w.items = move(w.items, from, untouched(w.items[now]) ? now : now + 1)
  }
  w.current = id
}

/** Übungen nach Muskelgruppe in fester Reihenfolge, ohne Gruppe zuletzt. Leere Gruppen entfallen. */
export function byMuscle<T extends { muscle?: Muscle }>(exercises: T[]): [title: string, exercises: T[]][] {
  return [...MUSCLES, undefined]
    .map((m): [string, T[]] => [m ?? 'Ohne Muskelgruppe', exercises.filter((e) => e.muscle === m)])
    .filter(([, list]) => list.length > 0)
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
