import { useEffect, useMemo, useRef, useState } from 'react'
import { searchAll } from './search.js'
import { Ticket, Building2, Laptop, BookOpen, ChevronRight } from './icons.js'

const KIND_ICON = { ticket: Ticket, klant: Building2, apparaat: Laptop, artikel: BookOpen, pagina: ChevronRight }

const SHORTCUTS = [
  ['Ctrl+K of /', 'Overal zoeken'],
  ['N', 'Nieuw ticket'],
  ['G dan D', 'Dashboard'],
  ['G dan T', 'Alle tickets'],
  ['G dan M', 'Mijn tickets'],
  ['G dan K', 'Klanten'],
  ['J / K', 'Volgende / vorige ticket (in een geopend ticket)'],
  ['R', 'Reageren (in een geopend ticket)'],
  ['Esc', 'Sluiten'],
  ['?', 'Deze lijst']
]

export function ShortcutHelp({ onClose }) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-start justify-center pt-24 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Sneltoetsen" className="bg-white rounded-xl shadow-xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
        <h3 className="text-[15px] font-semibold mb-3">Sneltoetsen</h3>
        <table className="w-full text-sm">
          <tbody>
            {SHORTCUTS.map(([keys, what]) => (
              <tr key={keys} className="border-b last:border-0">
                <td className="py-1.5 pr-3 whitespace-nowrap">{keys.split(' ').map((k, i) => (
                  ['of', 'dan', '/'].includes(k) && i > 0 ? <span key={i} className="mx-1 text-slate-500">{k}</span>
                    : <kbd key={i} className="rounded border bg-slate-50 px-1.5 py-0.5 font-mono text-xs">{k}</kbd>
                ))}</td>
                <td className="py-1.5">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" onClick={onClose} className="mt-4 border rounded-md px-2.5 py-1 cursor-pointer">Sluiten</button>
      </div>
    </div>
  )
}

export default function CommandPalette({ data, onSelect, onClose }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const results = useMemo(() => searchAll(query, data), [query, data])

  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => { setActive(0) }, [query])

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); onClose() }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
    if (e.key === 'Enter' && results[active]) { e.preventDefault(); onSelect(results[active]) }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-start justify-center pt-24 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Zoeken" className="bg-white rounded-xl shadow-xl w-full max-w-xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="w-full p-4 text-lg border-b outline-none"
          placeholder="Zoek tickets, klanten, apparaten, artikelen..."
          aria-label="Overal zoeken"
          role="combobox"
          aria-expanded="true"
          aria-controls="zoekresultaten"
          aria-activedescendant={results[active] ? `zoek-${active}` : undefined}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={onKey}
        />
        <ul id="zoekresultaten" role="listbox" className="max-h-[50vh] overflow-y-auto py-1">
          {results.map((r, i) => (
            <li
              key={`${r.kind}-${r.id}`}
              id={`zoek-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => onSelect(r)}
              className={`px-4 py-2 flex items-center gap-3 cursor-pointer ${i === active ? 'bg-blue-50' : ''}`}
            >
              {(() => { const KindIcon = KIND_ICON[r.kind]; return <KindIcon size={15} className="text-slate-500 shrink-0" aria-hidden="true" /> })()}
              <span className="flex-1 truncate">{r.label}</span>
              <span className="text-xs text-slate-500 shrink-0">{r.hint}</span>
            </li>
          ))}
          {results.length === 0 && <li className="px-4 py-3 text-slate-500">Niets gevonden voor "{query}".</li>}
        </ul>
        <div className="px-4 py-2 border-t text-xs text-slate-500 flex gap-4">
          <span>↑↓ kiezen</span><span>Enter openen</span><span>Esc sluiten</span><span>? sneltoetsen</span>
        </div>
      </div>
    </div>
  )
}
