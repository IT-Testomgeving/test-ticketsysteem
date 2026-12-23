import { useEffect, useState } from 'react'

// Melding onderin met "Ongedaan maken" en een aftelbalk (10 seconden).
export default function UndoToast({ toast, onUndo, onExpire }) {
  const [left, setLeft] = useState(10)

  useEffect(() => {
    if (!toast) return
    setLeft(Math.ceil((toast.expiresAt - Date.now()) / 1000))
    const timer = setInterval(() => {
      const ms = toast.expiresAt - Date.now()
      if (ms <= 0) { clearInterval(timer); onExpire(toast) } else setLeft(Math.ceil(ms / 1000))
    }, 250)
    return () => clearInterval(timer)
  }, [toast, onExpire])

  if (!toast) return null
  return (
    <div role="status" aria-label="Ongedaan maken" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] bg-[#101D35] text-white rounded-xl shadow-2xl px-4 py-3 flex items-center gap-4 max-w-[90vw]">
      <span className="text-sm">{toast.text}</span>
      <button type="button" onClick={() => onUndo(toast)} className="bg-[#D4DF00] text-[#101D35] rounded-lg px-3 py-1 text-sm font-bold cursor-pointer whitespace-nowrap">
        Ongedaan maken ({left})
      </button>
    </div>
  )
}
