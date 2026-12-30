import { useEffect, useRef, useState } from 'react'
import { useData } from '../data.tsx'
import { db, editWorkout, finishWorkout, newItem, newSet, replanWorkout, setCurrent, startPlanned } from '../db.ts'
import { count, fmt, fmtDate, fmtSet } from '../format.ts'
import { back, go } from '../router.ts'
import { currentIndex, filledWeight, hasInput, hintFor, isComplete, isSingle, move, nextOpen, postpone, pullForward, sessionsOf, splitTotal, startArm } from '../stats.ts'
import type { SetEntry, Split, Stronger, Workout, WorkoutItem } from '../types.ts'
import { ask, Icon, IconButton, NumberInput, Segmented, Sheet, SortableList, SubPage } from '../ui.tsx'
import { ExercisePicker } from './ExerciseSheets.tsx'
import { ExercisePhoto } from './Photo.tsx'
import { TemplateForm } from './TemplateDetail.tsx'

type Open = 'pick' | 'sort' | 'template' | null

export function WorkoutScreen({ id, overview }: { id: string; overview: boolean }) {
  const { workouts, exerciseById, templates, active: running } = useData()
  const [open, setOpen] = useState<Open>(null)
  const workout = workouts.find((w) => w.id === id)
  if (!workout) return <SubPage parent="/training"><p className="note">Dieses Training gibt es nicht mehr.</p></SubPage>

  const planned = workout.planned
  const active = workout.finishedAt === null && !planned
  const nameOf = (e: string) => exerciseById.get(e)?.name ?? 'Gelöschte Übung'
  const focus = active && !overview && workout.items.length > 0
  const add = (ids: string[]) => editWorkout(id, (w) => {
    const items = ids.map(newItem)
    w.items.push(...items)
    // In der Einzelansicht geht es direkt mit der neuen Übung weiter.
    if (focus) w.current = items[0].id
  })

  const remove = async () => {
    if (active) go('/training', true)
    else back('/training')
    await db.workouts.delete(id)
  }
  const confirmRemove = () => ask({
    title: active ? 'Training verwerfen?' : planned ? 'Geplantes Training löschen?' : 'Training löschen?',
    message: planned ? undefined : 'Alle Sätze dieses Trainings gehen verloren.',
    actions: [{ label: active ? 'Verwerfen' : 'Löschen', destructive: true, onClick: remove }],
  })

  const finish = async () => {
    const latest = (await db.workouts.get(id)) ?? workout
    const sets = latest.items.flatMap((i) => i.sets)
    const skipped = latest.items.filter((i) => !i.sets.some(isComplete)).length
    const done = sets.filter(isComplete).length
    const partial = sets.filter((s) => hasInput(s) && !isComplete(s)).length
    if (!done) {
      return ask({
        title: 'Noch keine vollständigen Sätze',
        message: 'Trage bei mindestens einem Satz Gewicht und Wiederholungen ein.',
        actions: [{ label: 'Training verwerfen', destructive: true, onClick: remove }],
        cancel: 'Weiter trainieren',
      })
    }
    ask({
      title: 'Training beenden?',
      message: `${count(done, 'Satz wird', 'Sätze werden')} gespeichert.` +
        (partial ? ` ${count(partial, 'unvollständiger Satz wird', 'unvollständige Sätze werden')} verworfen.` : '') +
        (skipped ? ` ${count(skipped, 'Übung', 'Übungen')} ohne Satz ${skipped === 1 ? 'fällt' : 'fallen'} weg.` : ''),
      actions: [{ label: 'Beenden', primary: true, onClick: async () => { await finishWorkout(id); go('/training', true) } }],
      cancel: 'Weiter trainieren',
    })
  }

  const sortable = workout.items.map((i) => ({ id: i.id, name: nameOf(i.exerciseId) }))
  const onMove = (from: number, to: number) => editWorkout(id, (w) => { w.items = move(w.items, from, to) })
  const onRemove = (n: number) => removeItem(workout, workout.items[n], nameOf(workout.items[n].exerciseId))

  const start = () => {
    if (!running) return startPlanned(id)
    ask({
      title: 'Es läuft schon ein Training', message: `Beende zuerst „${running.name}“.`,
      actions: [{ label: 'Zum laufenden Training', primary: true, onClick: () => go(`/workout/${running.id}`, true) }],
    })
  }

  const openOverview = () => go(`/workout/${id}/all`)

  const menu = () => ask({
    actions: [
      ...(workout.items.length > 0 ? [
        ...(focus ? [
          { label: 'Reihenfolge und Übungen anpassen', onClick: openOverview },
          { label: 'Diese Übung entfernen', destructive: true, onClick: () => onRemove(currentIndex(workout)) },
        ] : []),
        ...(active ? [{ label: 'Training beenden', onClick: finish }] : []),
        ...(planned || active ? [] : [{ label: 'Reihenfolge ändern', onClick: () => setOpen('sort') }]),
        { label: 'Als Vorlage sichern', onClick: () => setOpen('template') },
      ] : []),
      { label: active ? 'Training verwerfen' : 'Training löschen', destructive: true, onClick: confirmRemove },
    ],
  })

  const sheets = (
    <>
      {open === 'pick' && <ExercisePicker onClose={() => setOpen(null)} onPick={add} />}
      {open === 'sort' && (
        <Sheet title="Reihenfolge" onClose={() => setOpen(null)}>
          <SortableList items={sortable} onMove={onMove} onRemove={onRemove} />
        </Sheet>
      )}
      {open === 'template' && (
        <TemplateForm open={false} initialName={workout.name} onClose={() => setOpen(null)}
          exerciseIds={[...new Set(workout.items.map((i) => i.exerciseId))].filter((e) => exerciseById.get(e) && !exerciseById.get(e)!.archived)} />
      )}
    </>
  )

  if (focus) {
    const index = currentIndex(workout)
    return (
      <SubPage parent="/training" title={`${index + 1} von ${workout.items.length}`} right={
        <>
          <IconButton icon="list" label="Gesamtansicht" onClick={openOverview} />
          <IconButton icon="more" label="Mehr" onClick={menu} />
        </>
      }>
        <FocusView workout={workout} index={index} nameOf={nameOf} onAdd={() => setOpen('pick')} onChange={openOverview} onFinish={finish} />
        {sheets}
      </SubPage>
    )
  }

  const progressOf = (item: WorkoutItem) => item.sets.filter(isComplete).map(fmtSet).join(', ') || 'Noch kein Satz'

  return (
    <SubPage parent={active ? `/workout/${id}` : '/training'} title={planned ? 'Geplant' : fmtDate(workout.startedAt)} right={
      <>
        <IconButton icon="more" label="Mehr" onClick={menu} />
        {active && workout.items.length > 0 && <button className="pill" onClick={finish}>Beenden</button>}
      </>
    }>
      <input className="title-input" aria-label="Name des Trainings" maxLength={60} defaultValue={workout.name}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={(e) => {
          const name = e.target.value.trim()
          if (name) editWorkout(id, (w) => { w.name = name })
          else e.target.value = workout.name
        }} />

      {planned ? (
        <>
          <div className="buttons">
            <button className="primary" onClick={start}>Starten</button>
            <label className="secondary date-button">
              <span>{fmtDate(workout.startedAt)}</span>
              <input type="date" aria-label="Geplanter Tag" value={planned}
                onChange={(e) => e.target.value && replanWorkout(id, e.target.value)} />
            </label>
          </div>
          {workout.items.length > 0 && (
            <section>
              <div className="section-head"><h2>Übungen</h2></div>
              <SortableList items={sortable} onMove={onMove} onRemove={onRemove} />
            </section>
          )}
        </>
      ) : active ? workout.items.length > 0 && (
        <div className="overview">
          <p className="note">Tippe auf eine Übung, um sie jetzt zu machen. Am Griff rechts verschiebst du sie.</p>
          <SortableList onMove={onMove} onRemove={onRemove}
            items={workout.items.map((i, n) => ({ id: i.id, name: nameOf(i.exerciseId), sub: progressOf(i), active: n === currentIndex(workout) }))}
            onSelect={async (item) => { await editWorkout(id, (w) => pullForward(w, item)); back(`/workout/${id}`) }} />
        </div>
      ) : workout.items.map((item) => (
        <ExerciseCard key={item.id} workout={workout} item={item} name={nameOf(item.exerciseId)} />
      ))}

      <button className={workout.items.length || planned ? 'secondary wide' : 'primary wide'} onClick={() => setOpen('pick')}>
        Übung hinzufügen
      </button>

      {!workout.finishedAt && workout.items.length === 0 && templates.some((t) => t.exerciseIds.length) && (
        <section>
          <div className="section-head"><h2>Aus Vorlage einfügen</h2></div>
          <div className="list">
            {templates.filter((t) => t.exerciseIds.length).map((t) => (
              <button key={t.id} className="row" onClick={() => add(t.exerciseIds)}>
                <span className="row-main">
                  <span className="row-title">{t.name}</span>
                  <span className="row-sub">{t.exerciseIds.map(nameOf).join(', ')}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {sheets}
    </SubPage>
  )
}

/** Fragt nur nach, wenn dabei eingetragene Werte verloren gehen. */
function removeItem(workout: Workout, item: WorkoutItem, name: string) {
  const run = () => editWorkout(workout.id, (w) => { w.items = w.items.filter((i) => i.id !== item.id) })
  if (!item.sets.some(hasInput)) return run()
  ask({
    title: `${name} entfernen?`, message: 'Die eingetragenen Sätze gehen verloren.',
    actions: [{ label: 'Entfernen', destructive: true, onClick: run }],
  })
}

/** Laufendes Training: immer nur eine Übung, mit den Sätzen vom letzten Mal direkt darüber. */
function FocusView({ workout, index, nameOf, onAdd, onChange, onFinish }: {
  workout: Workout; index: number; nameOf: (id: string) => string; onAdd: () => void; onChange: () => void; onFinish: () => void
}) {
  const { workouts, exerciseById } = useData()
  const item = workout.items[index]
  const next = workout.items[nextOpen(workout, index)]
  const sessions = sessionsOf(workouts, item.exerciseId, workout.startedAt)
  const last = sessions[0]
  const arm = startArm(sessions)
  const setup = exerciseById.get(item.exerciseId)?.description.trim()
  const done = item.sets.some(hasInput)
  const triple = exerciseById.get(item.exerciseId)?.kind === 'triple'

  // Aktuelle Übung festhalten: Weiter geht es erst mit „Fertig“, nicht schon nach dem ersten Satz.
  useEffect(() => {
    if (workout.current !== item.id) setCurrent(workout.id, item.id)
  }, [workout.id, workout.current, item.id])

  const shown = useRef(item.id)
  useEffect(() => {
    if (shown.current !== item.id) scrollTo(0, 0)
    shown.current = item.id
  }, [item.id])

  return (
    <>
      <div className="steps" aria-hidden>
        {workout.items.map((i, n) => (
          <span key={i.id} className={n === index ? 'now' : i.sets.some(isComplete) ? 'done' : ''} />
        ))}
      </div>
      <div className="focus" key={item.id}>
        <div className="focus-top">
          <button className="focus-name" onClick={() => go(`/exercise/${item.exerciseId}`)}>
            {nameOf(item.exerciseId)}<Icon name="chevron" size={22} />
          </button>
          <ExercisePhoto exerciseId={item.exerciseId} name={nameOf(item.exerciseId)} thumb />
        </div>
        {setup && <p className="focus-setup">{setup}</p>}

        <h2 className="block-title">Letztes Mal{last && <span>{fmtDate(last.t)}</span>}</h2>
        {last ? (
          <div className="last-sets">
            {triple && <SetHead triple />}
            {last.sets.map((s, n) => (
              triple ? (
                <div className="set-row triple" key={s.id}>
                  <span className="set-number">{n + 1}</span>
                  {s.split ? s.split.map((v, i) => <span key={i}><b>{fmt(v ?? 0)}</b></span>) : <span className="span-3"><b>{fmt(s.weight!)}</b> kg</span>}
                  <span><b>{s.reps ?? 0}</b></span>
                  <span>{s.assisted ? <b>+{s.assisted}</b> : ''}</span>
                  <span />
                  {(s.split || s.oneArm) && <span className="total">{[s.split && `${fmt(s.weight!)} kg gesamt`, s.oneArm && 'Single'].filter(Boolean).join(' · ')}</span>}
                </div>
              ) : (
                <div className="set-row" key={s.id}>
                  <span className="set-number">{n + 1}</span>
                  <span><b>{fmt(s.weight!)}</b> kg</span>
                  <span><b>{s.reps ?? 0}</b> Wdh.</span>
                  <span>{s.assisted ? <><b>+{s.assisted}</b> Hilfe</> : ''}</span>
                  {s.oneArm && <span className="total">Single</span>}
                </div>
              )
            ))}
          </div>
        ) : <p className="note">Diese Übung machst du zum ersten Mal.</p>}

        <h2 className="block-title">Heute{arm && item.sets.some((_, n) => isSingle(item.sets, n, last?.sets)) &&
          <span className="start-arm">Single: mit {arm} anfangen</span>}</h2>
        <SetTable workout={workout} item={item} last={last?.sets} />
        <StrongerArm workout={workout} item={item} />
      </div>

      <div className="focus-bar">
        <button className="up-next" onClick={onChange}>
          <span>{next ? `Danach: ${nameOf(next.exerciseId)}` : 'Letzte Übung'}</span><b>Ändern</b>
        </button>
        <div className="focus-buttons">
          {index > 0 && (
            <button className="secondary round" aria-label="Vorherige Übung"
              onClick={() => setCurrent(workout.id, workout.items[index - 1].id)}><Icon name="back" /></button>
          )}
          {next ? (
            <button className={done ? 'primary' : 'secondary'}
              onClick={() => (done ? setCurrent(workout.id, next.id) : editWorkout(workout.id, (w) => postpone(w, index)))}>
              {done ? 'Fertig' : 'Später machen'}
            </button>
          ) : (
            <>
              <button className="secondary" onClick={onAdd}><Icon name="plus" size={18} />Übung</button>
              <button className="primary" onClick={onFinish}>Beenden</button>
            </>
          )}
        </div>
      </div>
    </>
  )
}

function ExerciseCard({ workout, item, name }: { workout: Workout; item: WorkoutItem; name: string }) {
  const { workouts, exerciseById } = useData()
  const setup = exerciseById.get(item.exerciseId)?.description.trim()
  const last = sessionsOf(workouts, item.exerciseId, workout.startedAt)[0]

  return (
    <section className="exercise-card">
      <header>
        <button className="exercise-name" onClick={() => go(`/exercise/${item.exerciseId}`)}>
          {name}<Icon name="chevron" size={18} />
        </button>
        <IconButton icon="more" label={`Mehr zu ${name}`} onClick={() => ask({
          title: name,
          actions: [{ label: 'Übung entfernen', destructive: true, onClick: () => removeItem(workout, item, name) }],
        })} />
      </header>
      {setup && <button className="setup-hint" onClick={() => go(`/exercise/${item.exerciseId}`)}>{setup}</button>}
      <p className="last">
        {last ? <><span>{fmtDate(last.t)}:</span> {last.sets.map(fmtSet).join(', ')}</> : 'Noch keine früheren Werte'}
      </p>

      <SetTable workout={workout} item={item} last={last?.sets} />
      <StrongerArm workout={workout} item={item} />
    </section>
  )
}

const ARMS: [Stronger, string][] = [['left', 'Links'], ['equal', 'Gleich'], ['right', 'Rechts']]

/** Sobald ein Single-Satz eingetragen ist. Nochmal tippen nimmt die Angabe zurück. */
function StrongerArm({ workout, item }: { workout: Workout; item: WorkoutItem }) {
  if (!item.sets.some((s) => s.oneArm && isComplete(s))) return null
  return (
    <div className="stronger">
      <h3>Welcher Arm war stärker?</h3>
      <Segmented label="Stärkerer Arm" value={item.stronger} options={ARMS} onChange={(v) =>
        editWorkout(workout.id, (w) => {
          const i = w.items.find((x) => x.id === item.id)
          if (i) i.stronger = i.stronger === v ? undefined : v
        })} />
    </div>
  )
}

const SetHead = ({ triple }: { triple: boolean }) => (
  <div className={`set-row set-head ${triple ? 'triple' : ''}`} aria-hidden>
    <span>Satz</span>
    {triple ? <><span>Stufe 1</span><span>Stufe 2</span><span>Stufe 3</span></> : <span>kg</span>}
    <span>Wdh.</span><span>+ Hilfe</span><span />
  </div>
)

/** Eingabe der Sätze. Graue Werte kommen vom letzten Mal. */
function SetTable({ workout, item, last }: { workout: Workout; item: WorkoutItem; last?: SetEntry[] }) {
  const editItem = (change: (i: WorkoutItem) => void) =>
    editWorkout(workout.id, (w) => { const i = w.items.find((x) => x.id === item.id); if (i) change(i) })
  const triple = useData().exerciseById.get(item.exerciseId)?.kind === 'triple'
  const editSet = (setId: string, values: Partial<SetEntry>) =>
    editItem((i) => {
      const n = i.sets.findIndex((x) => x.id === setId)
      if (n < 0) return
      // Angezeigte Art festhalten, sobald etwas eingetragen wird.
      Object.assign(i.sets[n], { oneArm: isSingle(i.sets, n, last) }, values)
    })
  /** Übernimmt graue Werte. Rechnet mit dem gespeicherten Stand, damit nichts gerade Getipptes verloren geht. */
  const fill = (setId: string, withReps: boolean) => editItem((i) => {
    const n = i.sets.findIndex((x) => x.id === setId)
    const s = i.sets[n]
    if (!s || (!withReps && s.reps === null && !s.assisted)) return
    const hint = hintFor(i.sets, n, last)
    s.oneArm = isSingle(i.sets, n, last)
    Object.assign(s, filledWeight(s, hint, triple))
    if (withReps) s.reps ??= hint.reps
  })
  const editStep = (setId: string, step: number, value: number | null) => editItem((i) => {
    const n = i.sets.findIndex((x) => x.id === setId)
    const s = i.sets[n]
    if (!s) return
    s.oneArm = isSingle(i.sets, n, last)
    s.split = (s.split ?? [null, null, null]).map((v, n) => (n === step ? value : v)) as Split
    s.weight = splitTotal(s.split)
  })

  return (
    <>
      <div className="sets">
        {item.sets.length > 0 && (
          <SetHead triple={triple} />
        )}
        {item.sets.map((s, n) => {
          const hint = hintFor(item.sets, n, last)
          const complete = isComplete(s)
          const single = isSingle(item.sets, n, last)
          const filled = filledWeight(s, hint, triple)
          const canFill = !complete && (filled.weight ?? s.weight) !== null && (s.reps ?? hint.reps) !== null
          const label = `Satz ${n + 1}`
          const fillWeight = () => fill(s.id, false)
          return (
            <div className={`set-row ${triple ? 'triple' : ''} ${complete ? 'done' : ''}`} key={s.id}>
              <button className="set-number" aria-label={`${label} bearbeiten`} onClick={() => ask({
                title: label,
                actions: [
                  ...(hasInput(s) ? [{ label: 'Werte leeren', onClick: () => editSet(s.id, { weight: null, split: undefined, reps: null, assisted: null }) }] : []),
                  { label: 'Satz löschen', destructive: true, onClick: () => editItem((i) => { i.sets = i.sets.filter((x) => x.id !== s.id) }) },
                ],
              })}>{n + 1}</button>
              {triple ? [0, 1, 2].map((i) => (
                <NumberInput key={i} label={`${label}, Stufe ${i + 1} in kg`} value={s.split?.[i] ?? null} hint={hint.split?.[i]}
                  onChange={(v) => editStep(s.id, i, v)} onBlur={fillWeight} />
              )) : (
                <NumberInput label={`${label}, Gewicht in kg`} value={s.weight} hint={hint.weight}
                  onChange={(weight) => editSet(s.id, { weight, split: undefined })} onBlur={fillWeight} />
              )}
              <NumberInput label={`${label}, eigene Wiederholungen`} integer value={s.reps} hint={hint.reps}
                onChange={(reps) => editSet(s.id, { reps })} onBlur={fillWeight} />
              <NumberInput label={`${label}, Wiederholungen mit Hilfe`} integer value={s.assisted} hint={0}
                onChange={(assisted) => editSet(s.id, { assisted })} onBlur={fillWeight} />
              <button className={`set-check ${complete ? 'on' : ''}`} disabled={!canFill}
                aria-label={complete ? `${label} erfasst` : `${label}: graue Werte übernehmen`}
                onClick={() => fill(s.id, true)}>
                <Icon name="check" size={18} />
              </button>
              <div className="set-sub">
                <div className="arm" role="group" aria-label={`${label}, Double oder Single`}>
                  {[false, true].map((v) => (
                    <button type="button" key={String(v)} aria-pressed={v === single} onClick={() => editSet(s.id, { oneArm: v })}>{v ? 'Single' : 'Double'}</button>
                  ))}
                </div>
                {triple && s.weight !== null && <span>{fmt(s.weight)} kg gesamt</span>}
              </div>
            </div>
          )
        })}
      </div>
      <button className="add-set" onClick={() => editItem((i) => { i.sets.push(newSet()) })}>
        <Icon name="plus" size={18} />Satz
      </button>
    </>
  )
}
