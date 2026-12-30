import test from 'node:test'
import assert from 'node:assert/strict'
import { armToSets, byMuscle, cleaned, currentIndex, filledWeight, hintFor as hint, isComplete, isSingle, mostlySingle, move, nextOpen, ofArm, postpone, progress, pullForward, sessionsOf, splitTotal, startArm, strength } from './stats.ts'
import { addDays, clock, fmtSet, parseNumber, signed, weekStart } from './format.ts'
import { backupDue, parseBackup } from './backup.ts'
import { fitSize } from './photo.ts'
import type { SetEntry, Split, Workout } from './types.ts'

const s = (weight: number | null, reps: number | null, assisted: number | null = null): SetEntry =>
  ({ id: 'x', weight, reps, assisted })
const w = (id: string, startedAt: number, sets: SetEntry[], done = true): Workout =>
  ({ id, name: '', startedAt, finishedAt: done ? startedAt + 1 : null, items: [{ id: 'i', exerciseId: 'a', sets }] })

test('Hilfs-Wiederholungen erhöhen den Kraftwert nicht', () => {
  assert.equal(strength(s(60, 10)), 80)
  assert.equal(strength(s(60, 10, 3)), 80)
  assert.equal(strength(s(100, 1)), 100)
  assert.equal(strength(s(100, 0, 2)), null)
})

test('Gewicht ab 6 zählt nur eigene Wiederholungen', () => {
  const sessions = sessionsOf([w('1', 1, [s(60, 6), s(70, 5, 3)]), w('2', 2, [s(80, 3)])], 'a')
  assert.deepEqual(progress(sessions, 'weight6'), [{ t: 1, v: 60 }])
})

test('Verlauf: nur abgeschlossene Trainings, neueste zuerst, vor Stichtag', () => {
  const all = [w('1', 1, [s(1, 1)]), w('3', 3, [s(3, 1)]), w('2', 2, [s(2, 1), s(9, null)]), w('4', 4, [s(4, 1)], false)]
  assert.deepEqual(sessionsOf(all, 'a').map((x) => x.workoutId), ['3', '2', '1'])
  assert.deepEqual(sessionsOf(all, 'a', 3)[0].sets.length, 1)
})

test('Vorschläge', () => {
  const last = [s(60, 10), s(65, 8)]
  const hintFor = (...a: Parameters<typeof hint>) => { const { weight, reps } = hint(...a); return { weight, reps } }
  assert.deepEqual(hintFor([s(null, null)], 0, last), { weight: 60, reps: 10 })
  assert.deepEqual(hintFor([s(60, 9), s(null, null)], 1, last), { weight: 65, reps: 8 })
  assert.deepEqual(hintFor([s(62.5, 9), s(null, null)], 1, last), { weight: 62.5, reps: 8 })
  assert.deepEqual(hintFor([s(60, 9), s(65, 8), s(null, null)], 2, last), { weight: 65, reps: 8 })
  assert.deepEqual(hintFor([s(null, null)], 0), { weight: null, reps: null })
})

test('Aufräumen und Sortieren', () => {
  assert.equal(cleaned(w('1', 1, [s(60, null)])).items.length, 0)
  assert.equal(cleaned(w('1', 1, [s(60, null, 2)])).items[0].sets[0].reps, 0)
  assert.ok(!isComplete(s(null, 8)))
  assert.deepEqual(move([1, 2, 3], 0, 2), [2, 3, 1])
})

test('Aktuelle Übung im laufenden Training', () => {
  const item = (id: string, reps: number | null) => ({ id, exerciseId: id, sets: [s(60, reps)] })
  const run = { ...w('1', 1, [], false), items: [item('a', 8), item('b', null), item('c', null)] }
  assert.equal(currentIndex(run), 1)
  assert.equal(currentIndex({ ...run, current: 'c' }), 2)
  assert.equal(currentIndex({ ...run, current: 'weg' }), 1)
  assert.equal(currentIndex({ ...run, items: [item('a', 8)] }), 0)
  assert.ok(!('current' in cleaned({ ...run, current: 'c' })))
})

test('3 Stufen: Summe, Vorschläge und Auffüllen', () => {
  const t = (split: Split, reps: number | null = null): SetEntry => ({ ...s(splitTotal(split), reps), split })
  assert.equal(splitTotal([20, null, 12.5]), 32.5)
  assert.equal(splitTotal([null, null, null]), null)
  const last = [t([20, 20, 10], 12), t([25, 20, 10], 10)]
  assert.deepEqual(hint([s(null, null)], 0, last).split, [20, 20, 10])
  assert.deepEqual(hint([t([20, 20, 10], 12), s(null, null)], 1, last).split, [25, 20, 10])
  // Gleiche Summe, aber heute anders verteilt: die heutige Verteilung gilt.
  assert.deepEqual(hint([t([10, 20, 20], 12), s(null, null)], 1, last).split, [10, 20, 20])
  const h = hint([s(null, null)], 0, last)
  assert.deepEqual(filledWeight(s(null, 8), h, true), { split: [20, 20, 10], weight: 50 })
  assert.deepEqual(filledWeight(t([30, null, null], 8), h, true), { split: [30, 20, 10], weight: 60 })
  assert.deepEqual(filledWeight(t([30, null, null], 8), { weight: null }, true), { split: [30, 0, 0], weight: 30 })
  assert.deepEqual(filledWeight(s(null, 8), { weight: null }, true), {})
  assert.deepEqual(filledWeight(s(40, 8), h, true), {})
  assert.deepEqual(cleaned(w('1', 1, [t([30, null, null], 8)])).items[0].sets[0].split, [30, 0, 0])
  assert.equal(fmtSet(last[0]), '50 (20/20/10) × 12')
})

test('Reihenfolge im laufenden Training', () => {
  const run = (done: string, current: string): Workout => ({
    ...w('1', 1, [], false), current,
    items: ['a', 'b', 'c', 'd'].map((id) => ({ id, exerciseId: id, sets: [s(done.includes(id) ? 60 : null, done.includes(id) ? 8 : null)] })),
  })
  const order = (x: Workout) => x.items.map((i) => i.id).join('') + ':' + x.current
  const after = (x: Workout, f: (x: Workout) => void) => { f(x); return order(x) }

  assert.equal(nextOpen(run('a', 'a'), 0), 1)
  assert.equal(nextOpen(run('acd', 'd'), 3), 1)
  assert.equal(nextOpen(run('abcd', 'd'), 3), -1)
  assert.equal(nextOpen(run('abc', 'd'), 3), -1)
  // Besetzt: b rutscht direkt hinter c.
  assert.equal(after(run('a', 'b'), (x) => postpone(x, 1)), 'acbd:c')
  assert.equal(after(run('abc', 'd'), (x) => postpone(x, 3)), 'abcd:d')
  // Vorziehen: vor die aktuelle, wenn sie noch leer ist, sonst direkt dahinter.
  assert.equal(after(run('a', 'b'), (x) => pullForward(x, 'd')), 'adbc:d')
  assert.equal(after(run('ab', 'b'), (x) => pullForward(x, 'd')), 'abdc:d')
  assert.equal(after(run('ab', 'c'), (x) => pullForward(x, 'a')), 'abcd:a')
})

test('Backup-Erinnerung', () => {
  const at = (day: number, hour = 18) => new Date(2026, 0, day, hour).getTime()
  const done = (...days: number[]) => days.map((d) => w(String(d), at(d), []))
  const today = (day: number) => `2026-01-${String(day).padStart(2, '0')}`

  assert.equal(backupDue([], null, today(20)), false)
  assert.equal(backupDue(done(1), null, today(7)), false)
  assert.equal(backupDue(done(1), null, today(8)), true)
  assert.equal(backupDue(done(1, 11), at(5, 20), today(11)), false)
  // Es zählen Kalendertage, nicht die Uhrzeit.
  assert.equal(backupDue(done(1, 12), at(5, 23), today(12)), true)
  // Seit dem Backup kein neues Training: nichts zu sichern.
  assert.equal(backupDue(done(1), at(5), today(25)), false)
  assert.equal(backupDue([w('1', at(1), [], false)], null, today(25)), false)
})

test('Muskelgruppen', () => {
  const list = [{ id: 1 }, { id: 2, muscle: 'Bizeps' as const }, { id: 3, muscle: 'Brust' as const }, { id: 4, muscle: 'Bizeps' as const }]
  assert.deepEqual(byMuscle(list).map(([t, l]) => [t, l.map((e) => e.id)]), [['Brust', [3]], ['Bizeps', [2, 4]], ['Ohne Muskelgruppe', [1]]])
  const backup = (extra: object) => JSON.stringify({ app: 'gym', version: 1, templates: [], workouts: [], bodyWeights: [], exercises: [{ id: 'a', name: 'A', description: '', ...extra }] })
  assert.equal(parseBackup(backup({})).exercises.length, 1)
  assert.equal(parseBackup(backup({ muscle: 'Rücken', oneArm: true })).exercises[0].muscle, 'Rücken')
  assert.throws(() => parseBackup(backup({ muscle: 'Nase' })))
})

test('Stärkerer Arm', () => {
  const on = (id: string, t: number, stronger?: 'left' | 'equal' | 'right') => {
    const x = w(id, t, [s(10, 8)])
    x.items[0].stronger = stronger
    x.items[0].sets[0].oneArm = true
    return x
  }
  const arm = (...list: Workout[]) => startArm(sessionsOf(list, 'a'))
  assert.equal(arm(on('1', 1)), null)
  assert.equal(arm(on('1', 1, 'left')), 'rechts')
  assert.equal(arm(on('1', 1, 'left'), on('2', 2, 'right')), 'links')
  assert.equal(arm(on('1', 1, 'right'), on('2', 2)), 'links')
  assert.equal(arm(on('1', 1, 'right'), on('2', 2, 'equal')), null)
  assert.equal(cleaned(on('1', 1, 'left')).items[0].stronger, 'left')
})

test('Single und Double', () => {
  const one = (weight: number | null, reps: number | null) => ({ ...s(weight, reps), oneArm: true })
  const two = (weight: number | null, reps: number | null) => ({ ...s(weight, reps), oneArm: false })
  const empty = s(null, null)
  const last = [two(60, 10), one(30, 8)]
  // Ohne Angabe wie letztes Mal.
  assert.deepEqual([0, 1, 2].map((n) => isSingle([empty, empty, empty], n, last)), [false, true, true])
  // Heute anders begonnen: gilt auch für die nächsten Sätze.
  assert.equal(isSingle([one(28, 8), empty], 1, [two(60, 10), two(60, 9)]), true)
  assert.equal(isSingle([one(28, 8), two(null, null)], 1, last), false)
  // Graue Werte nur aus Sätzen derselben Art.
  assert.equal(hint([one(null, null)], 0, last).weight, 30)
  assert.equal(hint([one(null, null)], 0, [two(60, 10)]).weight, null)
  assert.equal(hint([two(62, 9), empty], 1, last).weight, 30)
  assert.equal(hint([one(28, 8), empty], 1, [two(60, 10), two(60, 9)]).weight, 28)

  const sessions = sessionsOf([w('1', 1, [two(60, 10), one(30, 8)]), w('2', 2, [one(32, 8)])], 'a')
  assert.equal(mostlySingle(sessions), true)
  assert.deepEqual(progress(ofArm(sessions, true), 'weight6').map((p) => p.v), [30, 32])
  assert.deepEqual(progress(ofArm(sessions, false), 'weight6').map((p) => p.v), [60])
  const noSingle = w('1', 1, [two(60, 10)])
  noSingle.items[0].stronger = 'left'
  assert.equal(cleaned(noSingle).items[0].stronger, undefined)

  // Alte Angabe an der Übung wandert in die Sätze und überschreibt neue nicht.
  const ex = [{ id: 'a', name: 'A', description: '', createdAt: 1, oneArm: true }]
  const old = [w('1', 1, [s(10, 8), two(20, 8), empty])]
  armToSets(ex, old)
  assert.deepEqual(old[0].items[0].sets.map((x) => x.oneArm), [true, false, true])
  assert.equal('oneArm' in ex[0], false)
  const plain = [w('1', 1, [s(10, 8), s(null, null)])]
  armToSets([{ id: 'a', name: 'A', description: '', createdAt: 1 }], plain)
  assert.deepEqual(plain[0].items[0].sets.map((x) => x.oneArm), [false, undefined])
})

test('Fotos', () => {
  assert.deepEqual(fitSize(4032, 3024), [1200, 900])
  assert.deepEqual(fitSize(3024, 4032), [900, 1200])
  assert.deepEqual(fitSize(800, 600), [800, 600])
  const backup = (photos?: unknown) => JSON.stringify({ app: 'gym', version: 1, exercises: [], templates: [], workouts: [], bodyWeights: [], photos })
  assert.deepEqual(parseBackup(backup()).photos, [])
  assert.equal(parseBackup(backup([{ id: 'a', data: 'data:image/jpeg;base64,/9j/4AAQ' }])).photos.length, 1)
  assert.throws(() => parseBackup(backup([{ id: 'a', data: 'https://example.com/x.jpg' }])))
})

test('Uhrzeit beim Körpergewicht', () => {
  assert.equal(clock(new Date(2026, 0, 1, 7, 5)), '07:05')
  const backup = (time?: string) => JSON.stringify({ app: 'gym', version: 1, exercises: [], templates: [], workouts: [], bodyWeights: [{ date: '2026-01-01', weight: 80, time }] })
  assert.equal(parseBackup(backup()).bodyWeights[0].time, undefined)
  assert.equal(parseBackup(backup('23:59')).bodyWeights[0].time, '23:59')
  assert.throws(() => parseBackup(backup('24:00')))
})

test('Zahlen', () => {
  assert.equal(parseNumber('62,5'), 62.5)
  assert.equal(parseNumber('62.5'), 62.5)
  assert.equal(parseNumber('8,5', true), null)
  assert.equal(parseNumber('abc'), null)
  assert.equal(fmtSet(s(62.5, 8, 2)), '62,5 × 8 +2')
})

test('Tage und Vorzeichen', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02')
  assert.equal(addDays('2026-03-28', 2), '2026-03-30')
  assert.equal(weekStart('2026-12-30'), '2026-12-28')
  assert.equal(weekStart('2026-12-28'), '2026-12-28')
  assert.equal(weekStart('2027-01-03'), '2026-12-28')
  assert.equal(signed(2.5), '+2,5')
  assert.equal(signed(-2.5), '−2,5')
  assert.equal(signed(0), '±0')
})

test('Geplante Trainings zählen nicht zum Verlauf', () => {
  const plan = { ...w('1', 1, [s(60, 10)], false), planned: '2026-12-31' }
  assert.equal(sessionsOf([plan], 'a').length, 0)
})

test('Backup wird vollständig geprüft', () => {
  const ok = { app: 'gym', version: 1, exercises: [], templates: [], workouts: [w('1', 1, [s(1, 1)])], bodyWeights: [{ date: '2026-01-01', weight: 80 }] }
  assert.equal(parseBackup(JSON.stringify(ok)).workouts.length, 1)
  const plan = (planned: unknown) => JSON.stringify({ ...ok, workouts: [{ ...w('1', 1, [], false), planned }] })
  assert.equal(parseBackup(plan('2026-12-31')).workouts[0].planned, '2026-12-31')
  assert.throws(() => parseBackup(plan(5)))
  const withSplit = (split: unknown) => JSON.stringify({ ...ok, workouts: [w('1', 1, [{ ...s(50, 8), split } as SetEntry])] })
  assert.ok(parseBackup(withSplit([20, 20, 10])))
  assert.throws(() => parseBackup(withSplit([20, 20])))
  assert.throws(() => parseBackup('nope'))
  assert.throws(() => parseBackup(JSON.stringify({ ...ok, version: 2 })))
  assert.throws(() => parseBackup(JSON.stringify({ ...ok, workouts: [{ id: '1' }] })))
  assert.throws(() => parseBackup(JSON.stringify({ ...ok, workouts: undefined })))
})
