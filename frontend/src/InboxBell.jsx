import { useEffect, useRef, useState } from 'react'
import { formatDate } from './format.js'

// Belletje in de kop met @vermeldingen en toewijzingen.
export default function InboxBell({ items, unread, onOpen, onReadAll }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={`Meldingen${unread ? ` (${unread} ongelezen)` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="relative border border-slate-500 text-slate-200 rounded-lg w-10 h-10 flex items-center justify-center hover:bg-slate-700 cursor-pointer"
      >
        🔔
        {unread > 0 && <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[11px] font-bold rounded-full min-w-5 h-5 px-1 flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Meldingen" className="absolute right-0 mt-2 w-96 max-w-[90vw] bg-white text-slate-900 rounded-xl shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <b>Meldingen</b>
            {unread > 0 && <button type="button" onClick={onReadAll} className="text-sm text-blue-700 underline cursor-pointer">Alles gelezen</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto divide-y">
            {items.length === 0 && <li className="px-4 py-6 text-sm text-slate-500 text-center">Geen meldingen. Je krijgt er een als iemand je @noemt of een ticket aan je toewijst.</li>}
            {items.map(n => (
              <li key={n.id}>
                <button type="button" onClick={() => { setOpen(false); onOpen(n) }} className={`w-full text-left px-4 py-3 text-sm hover:bg-slate-50 cursor-pointer ${n.read_at ? 'text-slate-500' : 'font-semibold'}`}>
                  <span className="mr-1">{n.kind === 'vermelding' ? '💬' : '👤'}</span>{n.text}
                  <span className="block text-xs font-normal text-slate-500 mt-0.5">{formatDate(n.created_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
