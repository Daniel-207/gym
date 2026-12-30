import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react'
import { fmt, parseNumber } from './format.ts'
import { back } from './router.ts'
import { move } from './stats.ts'

const PATHS = {
  dumbbell: 'M9 12h6M7 6.5v11M17 6.5v11M4 9v6M20 9v6',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  camera: 'M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1ZM12 10a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z',
  copy: 'M9 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM4 16V5a2 2 0 0 1 2-2h9',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 11v5M12 8h.01',
  scale: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 9.5a5.5 5.5 0 0 1 8 0l-2 2.5h-4ZM12 12l1-3',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9.5 6l6 6-6 6',
  check: 'M5.5 12.5l4.5 4.5 8.5-10',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  minus: 'M7 12h10',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z',
  grip: 'M5 9h14M5 15h14',
}
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  )
}

export function IconButton({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return <button className="icon-button" aria-label={label} onClick={onClick}><Icon name={icon} /></button>
}

/** Unterseite mit fixierter Kopfzeile und Zurück-Knopf. */
export function SubPage({ parent, title, right, children }: {
  parent: string; title?: string; right?: ReactNode; children: ReactNode
}) {
  return (
    <>
      <header className="nav">
        <IconButton icon="back" label="Zurück" onClick={() => back(parent)} />
        <span className="nav-title">{title}</span>
        <div className="nav-right">{right}</div>
      </header>
      <main className="page sub">{children}</main>
    </>
  )
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      {title && <div className="section-head"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  )
}

export function Row({ title, sub, value, onClick, chevron = true }: {
  title: ReactNode; sub?: ReactNode; value?: ReactNode; onClick?: () => void; chevron?: boolean
}) {
  const inner = (
    <>
      <span className="row-main"><span className="row-title">{title}</span>{sub && <span className="row-sub">{sub}</span>}</span>
      {value && <span className="row-value">{value}</span>}
      {onClick && chevron && <span className="row-chevron"><Icon name="chevron" size={18} /></span>}
    </>
  )
  return onClick ? <button className="row" onClick={onClick}>{inner}</button> : <div className="row">{inner}</div>
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T | undefined; options: [T, string][]; onChange: (v: T) => void; label: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

/** Zahlenfeld mit deutscher Kommaschreibweise. Meldet jede gültige Eingabe sofort. */
export function NumberInput({ value, onChange, onBlur, hint, integer, label, autoFocus, className }: {
  value: number | null; onChange: (v: number | null) => void; onBlur?: () => void
  hint?: number | null; integer?: boolean; label: string; autoFocus?: boolean; className?: string
}) {
  const [text, setText] = useState(value === null ? '' : fmt(value))
  const sent = useRef(value)
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value
      setText(value === null ? '' : fmt(value))
    }
  }, [value])
  return (
    <input
      className={className} aria-label={label} data-autofocus={autoFocus || undefined}
      inputMode={integer ? 'numeric' : 'decimal'} autoComplete="off" enterKeyHint="done"
      value={text} placeholder={hint == null ? '–' : fmt(hint)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onChange={(e) => {
        const next = e.target.value
        if (!(integer ? /^\d{0,3}$/ : /^\d{0,4}([.,]\d{0,2})?$/).test(next)) return
        setText(next)
        const v = parseNumber(next, integer)
        if (v !== sent.current) {
          sent.current = v
          onChange(v)
        }
      }}
      onBlur={() => {
        setText(sent.current === null ? '' : fmt(sent.current))
        onBlur?.()
      }}
    />
  )
}

function Dialog({ className, label, onClose, children }: {
  className: string; label: string; onClose: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Synchron im Tipp-Ereignis, sonst öffnet iOS die Tastatur nicht.
  useLayoutEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    ;(el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true })
  }, [])
  // iOS verkleinert bei offener Tastatur nur den sichtbaren Ausschnitt und verschiebt ihn. Das Blatt folgt ihm.
  useLayoutEffect(() => {
    const el = ref.current!
    const vv = window.visualViewport
    if (!vv) return
    const fit = () => {
      if (vv.scale > 1.01) return
      el.classList.toggle('fitted', vv.offsetTop > 1 || document.documentElement.clientHeight - vv.height > 100)
      el.style.setProperty('--view-top', `${vv.offsetTop}px`)
      el.style.setProperty('--view-height', `${vv.height}px`)
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])
  return (
    <dialog ref={ref} tabIndex={-1} className={className} aria-label={label}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}>
      {children}
    </dialog>
  )
}

/** Eingabeblatt. Reicht fast bis oben, damit die iOS-Tastatur nichts verdeckt. */
export function Sheet({ title, done = 'Fertig', canSave = true, onSave, onClose, children }: {
  title: string; done?: string; canSave?: boolean; onSave?: () => void; onClose: () => void; children: ReactNode
}) {
  return (
    <Dialog className="sheet" label={title} onClose={onClose}>
      <form className="sheet-inner" onSubmit={(e) => { e.preventDefault(); if (canSave) (onSave ?? onClose)() }}>
        <header className="sheet-head">
          {onSave ? <button type="button" className="text-button" onClick={onClose}>Abbrechen</button> : <span />}
          <h2>{title}</h2>
          <button type="submit" className="text-button strong" disabled={!canSave}>{done}</button>
        </header>
        <div className="sheet-body">{children}</div>
      </form>
    </Dialog>
  )
}

export interface Action { label: string; onClick?: () => void; destructive?: boolean; primary?: boolean }
interface Prompt { title?: string; message?: string; actions: Action[]; cancel: string }

let prompt: Prompt | null = null
const listeners = new Set<() => void>()
const setPrompt = (p: Prompt | null) => { prompt = p; listeners.forEach((l) => l()) }

/** Öffnet ein Aktionsmenü wie in iOS. */
export const ask = (p: Omit<Prompt, 'cancel'> & { cancel?: string }) => setPrompt({ cancel: 'Abbrechen', ...p })

export function ActionHost() {
  const p = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => prompt)
  if (!p) return null
  return (
    <Dialog className="actions" label={p.title ?? 'Aktionen'} onClose={() => setPrompt(null)}>
      <div className="actions-group">
        {(p.title || p.message) && <div className="actions-text">{p.title && <strong>{p.title}</strong>}{p.message}</div>}
        {p.actions.map((a) => (
          <button key={a.label} className={a.destructive ? 'destructive' : a.primary ? 'is-primary' : ''}
            onClick={() => { setPrompt(null); a.onClick?.() }}>{a.label}</button>
        ))}
        <button className="cancel" onClick={() => setPrompt(null)}>{p.cancel}</button>
      </div>
    </Dialog>
  )
}

/** Liste zum Umsortieren per Ziehen am Griff und zum Entfernen. Optional sind die Zeilen antippbar. */
export function SortableList({ items, onMove, onRemove, onSelect }: {
  items: { id: string; name: string; sub?: string; active?: boolean }[]
  onSelect?: (id: string) => void
  onMove: (from: number, to: number) => void
  onRemove: (index: number) => void
}) {
  const [list, setList] = useState(items)
  const [drag, setDrag] = useState<{ from: number; dy: number; startY: number; heights: number[] } | null>(null)
  const signature = JSON.stringify(items)
  useEffect(() => setList(items), [signature])

  // Zeilen sind bei langen Namen unterschiedlich hoch. Getauscht wird, sobald die halbe Nachbarzeile überfahren ist.
  const target = ({ from, dy, heights }: { from: number; dy: number; heights: number[] }) => {
    const step = dy > 0 ? 1 : -1
    let at = from
    let rest = Math.abs(dy)
    while (heights[at + step] !== undefined && rest > heights[at + step] / 2) {
      at += step
      rest -= heights[at]
    }
    return at
  }
  const sum = (h: number[]) => h.reduce((a, b) => a + b, 0)
  const commit = (from: number, to: number) => {
    if (from === to) return
    setList(move(list, from, to))
    onMove(from, to)
  }
  const to = drag && target(drag)

  return (
    <div className={`list sortable ${drag ? 'dragging' : ''}`}>
      {list.map((item, i) => {
        let y = 0
        if (drag && to !== null) {
          const own = drag.heights[drag.from]
          if (i === drag.from) y = Math.max(-sum(drag.heights.slice(0, i)), Math.min(sum(drag.heights.slice(i + 1)), drag.dy))
          else if (i > drag.from && i <= to) y = -own
          else if (i < drag.from && i >= to) y = own
        }
        return (
          <div key={item.id} className={`sort-row ${drag?.from === i ? 'lifted' : ''}`}
            style={{ minHeight: onSelect ? 66 : 52, transform: y ? `translateY(${y}px)` : undefined }}>
            <button type="button" className="remove" aria-label={`${item.name} entfernen`} onClick={() => onRemove(i)}>
              <Icon name="minus" size={18} />
            </button>
            {onSelect ? (
              <button type="button" className={`row-main sort-select ${item.active ? 'active' : ''}`} onClick={() => onSelect(item.id)}>
                <span className="row-title">{item.name}</span><span className="row-sub">{item.sub}</span>
              </button>
            ) : <span className="row-title">{item.name}</span>}
            <button type="button" className="grip" aria-label={`${item.name} verschieben`}
              onPointerDown={(e: PointerEvent) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                const rows = [...e.currentTarget.closest('.sortable')!.children] as HTMLElement[]
                setDrag({ from: i, dy: 0, startY: e.clientY, heights: rows.map((r) => r.offsetHeight) })
              }}
              onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - drag.startY })}
              onPointerUp={() => { if (drag) { commit(drag.from, target(drag)); setDrag(null) } }}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => {
                const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
                if (d && list[i + d]) { e.preventDefault(); commit(i, i + d) }
              }}>
              <Icon name="grip" size={20} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
