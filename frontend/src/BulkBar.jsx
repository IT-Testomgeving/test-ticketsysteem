import { useState } from 'react'

export default function BulkBar({ count, statuses, users, user, busy, onStatus, onAssign, onDelete, onClear }) {
  const [status, setStatus] = useState('')
  const [assignee, setAssignee] = useState('')

  return (
    <div
      role="region"
      aria-label="Bulkacties"
      className="sticky top-2 z-30 mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-blue-600 text-white p-3 shadow-lg"
    >
      <span className="font-bold px-2">{count} geselecteerd</span>

      <select
        aria-label="Status voor selectie"
        className="rounded-lg p-2 text-slate-800 bg-white"
        value={status}
        disabled={busy}
        onChange={e => setStatus(e.target.value)}
      >
        <option value="">Status wijzigen...</option>
        {statuses.map(s => <option key={s}>{s}</option>)}
      </select>
      <button
        type="button"
        disabled={!status || busy}
        onClick={() => { onStatus(status); setStatus('') }}
        className="bg-[#D4DF00] text-[#101D35] rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer"
      >
        Toepassen
      </button>

      {user && (
        <>
          <select
            aria-label="Toewijzen voor selectie"
            className="rounded-lg p-2 text-slate-800 bg-white"
            value={assignee}
            disabled={busy}
            onChange={e => setAssignee(e.target.value)}
          >
            <option value="">Toewijzen aan...</option>
            <option value="__niemand__">Niemand</option>
            {users.filter(u => u.active && u.role !== 'medewerker').map(u => (
              <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!assignee || busy}
            onClick={() => { onAssign(assignee === '__niemand__' ? null : assignee); setAssignee('') }}
            className="bg-[#D4DF00] text-[#101D35] rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer"
          >
            Toewijzen
          </button>
        </>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={onDelete}
        className="bg-red-600 rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer"
      >
        Verwijderen
      </button>

      <button
        type="button"
        onClick={onClear}
        disabled={busy}
        className="ml-auto underline text-sm px-2 cursor-pointer"
      >
        Selectie opheffen
      </button>

      {busy && <span className="text-sm text-slate-300 w-full px-2">Bezig...</span>}
    </div>
  )
}
