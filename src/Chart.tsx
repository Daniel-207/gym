import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { fmt1, fmtDate, signed } from './format.ts'
import type { Point } from './stats.ts'

const H = 220
const PAD = { top: 28, right: 8, bottom: 28, left: 2 }

export type Range = '3m' | '1y' | 'all'
export const RANGES: [Range, string][] = [['3m', '3 Monate'], ['1y', '1 Jahr'], ['all', 'Alle']]
export const inRange = (points: Point[], range: Range) => {
  const days = { '3m': 92, '1y': 366, all: Infinity }[range]
  return points.filter((p) => p.t >= Date.now() - days * 864e5)
}

export type Tone = 'gain' | 'loss' | 'neutral'
export const toneOf = (change: number): Tone => (change > 0.049 ? 'gain' : change < -0.049 ? 'loss' : 'neutral')

/** Kleine Verlaufslinie für Listen. */
export function Sparkline({ points, tone }: { points: Point[]; tone: Tone }) {
  if (points.length < 2) return <span className="spark" />
  const [W, h] = [60, 26]
  const v = points.map((p) => p.v)
  const [lo, hi] = [Math.min(...v), Math.max(...v)]
  const [t0, t1] = [points[0].t, points[points.length - 1].t]
  const line = points.map((p) => `${1 + ((p.t - t0) / (t1 - t0)) * (W - 2)},${hi === lo ? h / 2 : 2 + (1 - (p.v - lo) / (hi - lo)) * (h - 4)}`)
  return <svg className={`spark tone-${tone}`} width={W} height={h} aria-hidden><polyline points={line.join(' ')} /></svg>
}

/** Großer Wert mit Veränderung, darunter die Linie. Wischen zeigt einzelne Tage. */
export function LineChart({ points, label, unit = 'kg', judge = true, action }: {
  points: Point[]; label: string; unit?: string
  /** Steigen als Fortschritt grün, Fallen rot färben. */
  judge?: boolean
  action?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => setPicked(null), [points.length, label])

  const first = points[0]
  const lastPoint = points[points.length - 1]
  const current = points[picked ?? points.length - 1] ?? lastPoint
  const values = points.map((p) => p.v)
  const [min, max] = [Math.min(...values), Math.max(...values)]
  const span = max - min || 1
  const [t0, t1] = [first.t, lastPoint.t]
  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const x = (t: number) => PAD.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW)
  const y = (v: number) => (max === min ? H / 2 : PAD.top + (1 - (v - min) / span) * (H - PAD.top - PAD.bottom))

  const change = current.v - first.v
  const tone = (d: number) => (judge ? toneOf(d) : 'neutral')
  const pick = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left
    let best = 0
    points.forEach((p, i) => { if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i })
    setPicked(best)
  }
  const extreme = (v: number, dy: number) => {
    const px = x(points[values.indexOf(v)].t)
    return <text x={Math.max(16, Math.min(width - 18, px))} y={y(v) + dy} textAnchor="middle">{fmt1(v)}</text>
  }

  return (
    <div className="chart">
      <div className="readout" aria-live="polite">
        <div className="readout-value">{fmt1(current.v)}<small> {unit}</small>{action}</div>
        <div className="readout-change">
          {points.length > 1 && <span className={`text-${tone(change)}`}>{signed(change)} {unit} ({signed((change / first.v) * 100)} %)</span>}
          <span>{fmtDate(current.t)}</span>
        </div>
      </div>
      <div ref={box} className="plot" style={{ height: H }} onPointerDown={pick} onPointerMove={pick}
        onPointerLeave={() => setPicked(null)} onPointerCancel={() => setPicked(null)}>
        {width > 0 && (
          <svg width={width} height={H} className={`tone-${tone(lastPoint.v - first.v)}`} role="img"
            aria-label={`${label}: ${points.length} Werte, zuletzt ${fmt1(lastPoint.v)} ${unit}`}>
            <line className="base" x1={0} x2={width} y1={y(first.v)} y2={y(first.v)} />
            {picked !== null && <line className="cursor" x1={x(current.t)} x2={x(current.t)} y1={0} y2={H} />}
            <polyline points={points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')} />
            <circle cx={x(current.t)} cy={y(current.v)} r={5} />
            {max !== min && picked === null && <>{extreme(max, -12)}{extreme(min, 21)}</>}
          </svg>
        )}
      </div>
    </div>
  )
}
