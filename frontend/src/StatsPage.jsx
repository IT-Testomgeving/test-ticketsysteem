import { useMemo, useRef, useState } from 'react'
import { computeStats, formatHours } from './stats.js'

// Kleuren uit het gevalideerde palet (categorisch slot 1 en 2).
const SERIES = [
  { key: 'created', label: 'Aangemaakt', color: '#257de0' },
  { key: 'resolved', label: 'Opgelost', color: '#f47230' }
]
const BAR_COLOR = '#257de0'

const PERIODS = [
  [30, 'Laatste 30 dagen'],
  [90, 'Laatste 90 dagen'],
  [365, 'Laatste 12 maanden']
]

function weekLabel(date) {
  return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })
}

function StatTile({ label, value, hint, tone = '' }) {
  return (
    <div className={`rounded-xl shadow p-4 bg-white ${tone}`}>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="text-3xl font-bold mt-1 text-slate-900">{value}</div>
      {hint && <div className="text-xs text-slate-500 mt-1">{hint}</div>}
    </div>
  )
}

function ChartCard({ title, subtitle, table, children, className = '' }) {
  const [showTable, setShowTable] = useState(false)

  return (
    <section className={`bg-white rounded-xl shadow p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-lg text-slate-900">{title}</h3>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setShowTable(v => !v)}
          className="text-sm text-blue-700 underline shrink-0 cursor-pointer"
          aria-pressed={showTable}
        >
          {showTable ? 'Grafiek tonen' : 'Tabel tonen'}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                {table.columns.map(c => <th key={c} className="py-2 pr-4 font-medium">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i} className="border-b last:border-0">
                  {row.map((cell, j) => (
                    <td key={j} className={`py-2 pr-4 ${j > 0 ? 'tabular-nums' : ''}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : children}
    </section>
  )
}

function niceMax(value) {
  if (value <= 4) return 4
  const step = Math.pow(10, Math.floor(Math.log10(value)))
  const n = value / step
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * step
}

function WeekChart({ weeks }) {
  const [hover, setHover] = useState(null)
  const svgRef = useRef(null)

  const W = 720, H = 260
  const pad = { top: 16, right: 110, bottom: 32, left: 36 }
  const innerW = W - pad.left - pad.right
  const innerH = H - pad.top - pad.bottom
  const max = niceMax(Math.max(1, ...weeks.flatMap(w => [w.created, w.resolved])))
  const x = i => pad.left + (weeks.length <= 1 ? innerW / 2 : (i / (weeks.length - 1)) * innerW)
  const y = v => pad.top + innerH - (v / max) * innerH
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max].filter(t => Number.isInteger(t))
  const labelEvery = Math.ceil(weeks.length / 8)

  function onMove(e) {
    const rect = svgRef.current.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    weeks.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i })
    setHover(best)
  }

  // Eindlabels: uit elkaar duwen als ze te dicht bij elkaar staan.
  const last = weeks.length - 1
  const ends = SERIES.map(s => ({ ...s, y: y(weeks[last]?.[s.key] ?? 0) }))
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 16) {
    const mid = (ends[0].y + ends[1].y) / 2
    const upper = ends[0].y <= ends[1].y ? 0 : 1
    ends[upper].y = mid - 8
    ends[1 - upper].y = mid + 8
  }

  const tipLeft = hover !== null ? (x(hover) / W) * 100 : 0

  return (
    <div className="relative">
      <div className="flex gap-5 text-sm mb-2" aria-hidden="true">
        {SERIES.map(s => (
          <span key={s.key} className="flex items-center gap-2 text-slate-700">
            <span className="inline-block h-0.5 w-5 rounded" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-none"
        role="img"
        aria-label="Lijngrafiek: aangemaakte en opgeloste tickets per week"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map(t => (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="#e5e7eb" strokeWidth="1" />
            <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="#64748b">{t}</text>
          </g>
        ))}

        {weeks.map((w, i) => {
          const show = i === last || (i % labelEvery === 0 && last - i >= labelEvery * 0.75)
          return show && (
            <text key={i} x={x(i)} y={H - 10} textAnchor={i === last ? 'end' : 'middle'} fontSize="11" fill="#64748b">
              {i === last ? 'deze week' : weekLabel(w.start)}
            </text>
          )
        })}

        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
        )}

        {SERIES.map(s => (
          <g key={s.key}>
            <polyline
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={weeks.slice(0, Math.max(1, last)).map((w, i) => `${x(i)},${y(w[s.key])}`).join(' ')}
            />
            {last > 0 && (
              // Lopende week gestippeld: die is nog niet compleet.
              <line
                x1={x(last - 1)} y1={y(weeks[last - 1][s.key])}
                x2={x(last)} y2={y(weeks[last][s.key])}
                stroke={s.color} strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round"
              />
            )}
          </g>
        ))}

        {hover !== null && SERIES.map(s => (
          <circle key={s.key} cx={x(hover)} cy={y(weeks[hover][s.key])} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />
        ))}

        {ends.map(s => (
          <text key={s.key} x={W - pad.right + 8} y={s.y} dy="0.32em" fontSize="12" fill="#334155">
            {s.label} {weeks[last]?.[s.key] ?? 0}
          </text>
        ))}
      </svg>

      {hover !== null && (
        <div
          className="pointer-events-none absolute top-8 z-10 rounded-lg bg-blue-600 text-white text-sm px-3 py-2 shadow-lg"
          style={{ left: `${tipLeft}%`, transform: tipLeft > 60 ? 'translateX(-105%)' : 'translateX(8px)' }}
        >
          <div className="font-semibold mb-1">
            {hover === last ? 'Deze week (nog bezig)' : `Week van ${weekLabel(weeks[hover].start)}`}
          </div>
          {SERIES.map(s => (
            <div key={s.key} className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}: <b className="tabular-nums">{weeks[hover][s.key]}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function BarList({ rows, emptyText = 'Geen gegevens.', unit = 'tickets', suffix = '', max: fixedMax }) {
  const [hover, setHover] = useState(null)
  const max = fixedMax || Math.max(1, ...rows.map(r => r.value))

  if (!rows.length || rows.every(r => r.value === 0)) {
    return <p className="text-sm text-slate-500">{emptyText}</p>
  }

  return (
    <ul className="space-y-2.5">
      {rows.map((row, i) => (
        <li
          key={row.label}
          className="grid grid-cols-[minmax(7rem,10rem)_1fr_3rem] items-center gap-3 text-sm rounded"
          tabIndex={0}
          onPointerEnter={() => setHover(i)}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover(i)}
          onBlur={() => setHover(null)}
          title={`${row.label}: ${row.value} ${unit}`}
        >
          <span className="truncate text-slate-700">{row.label}</span>
          <span className="h-5 bg-slate-100 rounded-r relative">
            <span
              className="absolute inset-y-0 left-0 rounded-r transition-opacity"
              style={{
                width: `${(row.value / max) * 100}%`,
                minWidth: row.value ? '4px' : 0,
                background: BAR_COLOR,
                opacity: hover === null || hover === i ? 1 : 0.45
              }}
            />
          </span>
          <span className="text-right tabular-nums font-semibold text-slate-800">{row.value}{suffix}</span>
        </li>
      ))}
    </ul>
  )
}

export default function StatsPage({ tickets, categories, nameOf, clientName }) {
  const [days, setDays] = useState(90)
  const stats = useMemo(
    () => computeStats(tickets, { days, nameOf, categories, clientName }),
    [tickets, days, nameOf, categories, clientName]
  )
  const t = stats.totals
  const periodLabel = PERIODS.find(([d]) => d === days)[1].toLowerCase()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="stats-period" className="text-sm text-slate-600">Periode</label>
        <select
          id="stats-period"
          className="border rounded-md px-2.5 py-1.5 bg-white"
          value={days}
          onChange={e => setDays(Number(e.target.value))}
        >
          {PERIODS.map(([d, label]) => <option key={d} value={d}>{label}</option>)}
        </select>
        <span className="text-xs text-slate-500">
          Openstaande aantallen en verdelingen gelden voor nu; de rest voor de gekozen periode.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <StatTile label="Openstaand" value={t.open} hint="nu" />
        <StatTile
          label="Te laat"
          value={t.overdue}
          hint="open en deadline verlopen"
          tone={t.overdue ? 'ring-1 ring-red-300 bg-red-50' : ''}
        />
        <StatTile label="Aangemaakt" value={t.created} hint={periodLabel} />
        <StatTile label="Mediane oplostijd" value={formatHours(t.medianHours)} hint={`${t.resolved} opgelost, ${periodLabel}`} />
        <StatTile
          label="Op tijd opgelost"
          value={t.slaScore === null ? '–' : `${t.slaScore}%`}
          hint={t.slaCount ? `van ${t.slaCount} met deadline` : 'nog geen opgeloste tickets met deadline'}
        />
        <StatTile
          label="Klant tevreden"
          value={stats.satisfaction.score === null ? '–' : `${stats.satisfaction.score}%`}
          hint={stats.satisfaction.rated ? `${stats.satisfaction.positive} van ${stats.satisfaction.rated} beoordeeld` : 'nog niets vastgelegd'}
        />
      </div>

      <ChartCard
        title="Tickets per week"
        subtitle={`Aangemaakt en opgelost, ${periodLabel}`}
        table={{
          columns: ['Week van', 'Aangemaakt', 'Opgelost'],
          rows: stats.weeks.map(w => [weekLabel(w.start), w.created, w.resolved])
        }}
      >
        <WeekChart weeks={stats.weeks} />
      </ChartCard>

      <div className="grid lg:grid-cols-2 gap-6">
        <ChartCard
          title="Openstaand per klant (top 10)"
          table={{ columns: ['Klant', 'Open tickets'], rows: stats.byClient.map(r => [r.label, r.value]) }}
        >
          <BarList rows={stats.byClient} emptyText="Geen openstaande tickets." />
        </ChartCard>

        <ChartCard
          title="Klanttevredenheid per klant"
          subtitle={`% tevreden, ${periodLabel}; laagste eerst`}
          table={{
            columns: ['Klant', '% tevreden', 'Tevreden', 'Niet tevreden'],
            rows: stats.satisfactionByClient.map(r => [r.label, `${r.value}%`, r.positive, r.negative])
          }}
        >
          <BarList rows={stats.satisfactionByClient} unit="% tevreden" suffix="%" max={100} emptyText="Nog geen tevredenheid vastgelegd." />
        </ChartCard>

        <ChartCard
          title="Openstaand per categorie"
          table={{ columns: ['Categorie', 'Open tickets'], rows: stats.byCategory.map(r => [r.label, r.value]) }}
        >
          <BarList rows={stats.byCategory} emptyText="Geen openstaande tickets." />
        </ChartCard>

        <ChartCard
          title="Openstaand per medewerker"
          table={{ columns: ['Medewerker', 'Open tickets'], rows: stats.byAssignee.map(r => [r.label, r.value]) }}
        >
          <BarList rows={stats.byAssignee} emptyText="Geen openstaande tickets." />
        </ChartCard>

        <ChartCard
          title="Openstaand per prioriteit"
          table={{ columns: ['Prioriteit', 'Open tickets'], rows: stats.byPriority.map(r => [r.label, r.value]) }}
        >
          <BarList rows={stats.byPriority} emptyText="Geen openstaande tickets." />
        </ChartCard>

        <ChartCard
          title="Alle tickets per status"
          table={{ columns: ['Status', 'Tickets'], rows: stats.byStatus.map(r => [r.label, r.value]) }}
        >
          <BarList rows={stats.byStatus} />
        </ChartCard>
      </div>
    </div>
  )
}
