import { useEffect, useRef, useState } from 'react'
import { formatDate } from './format.js'
import { Bell, MessageSquare, UserPlus } from './icons.js'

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
        className="relative rounded-md w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
      >
        <Bell size={17} aria-hidden="true" />
        {unread > 0 && <span className="absolute top-0.5 right-0.5 bg-red-600 text-white text-[10px] font-semibold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Meldingen" className="absolute right-0 mt-2 w-96 max-w-[90vw] bg-white rounded-lg border shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b">
            <span className="font-semibold">Meldingen</span>
            {unread > 0 && <button type="button" onClick={onReadAll} className="text-[13px] text-blue-700 hover:underline cursor-pointer">Alles gelezen</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto divide-y">
            {items.length === 0 && <li className="px-4 py-6 text-[13px] text-slate-500 text-center">Geen meldingen. Je krijgt er een als iemand je @noemt of een ticket aan je toewijst.</li>}
            {items.map(n => {
              const KindIcon = n.kind === 'vermelding' ? MessageSquare : UserPlus
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => { setOpen(false); onOpen(n) }} className={`w-full text-left px-4 py-2.5 text-[13px] flex gap-2.5 hover:bg-slate-50 cursor-pointer ${n.read_at ? 'text-slate-500' : ''}`}>
                    <KindIcon size={15} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>
                      <span className={n.read_at ? '' : 'font-medium'}>{n.text}</span>
                      <span className="block text-xs text-slate-500 mt-0.5">{formatDate(n.created_at)}</span>
                    </span>
                    {!n.read_at && <span className="ml-auto mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" aria-label="Ongelezen" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
