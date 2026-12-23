import { useState } from 'react'
import { downloadMonthReport } from './monthReport.js'
import { todayISO } from './contracts.js'

function previousMonth() {
  const [y, m] = todayISO().split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

// Maand kiezen + PDF downloaden. Zonder clientId kiest de gebruiker eerst een klant.
export default function MonthReportButton({ clientId, clients }) {
  const [month, setMonth] = useState(previousMonth)
  const [chosen, setChosen] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const id = clientId ?? (chosen ? Number(chosen) : null)

  async function download() {
    setBusy(true)
    setError('')
    try {
      await downloadMonthReport(id, month)
    } catch (err) {
      setError(err.message || 'Maandoverzicht maken mislukt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      {clientId === undefined && (
        <label className="text-sm">
          <span className="block font-semibold">Klant</span>
          <select aria-label="Klant voor maandoverzicht" className="border rounded-md px-2.5 py-1.5" value={chosen} onChange={e => setChosen(e.target.value)}>
            <option value="">Kies een klant...</option>
            {(clients || []).filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <label className="text-sm">
        <span className="block font-semibold">Maand</span>
        <input aria-label="Maand voor overzicht" type="month" className="border rounded-md px-2.5 py-1.5" value={month} onChange={e => setMonth(e.target.value)} />
      </label>
      <button
        type="button"
        disabled={busy || !id || !/^\d{4}-\d{2}$/.test(month)}
        onClick={download}
        className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer"
      >
        {busy ? 'PDF maken...' : 'Maandoverzicht (PDF)'}
      </button>
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </div>
  )
}
