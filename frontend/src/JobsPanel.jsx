import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'

const STYLE = { ok: 'bg-green-100 text-green-800', fout: 'bg-red-100 text-red-800', overgeslagen: 'bg-slate-100 text-slate-700' }
const JOB_LABELS = { terugkerend: 'Terugkerende taken', backup: 'Back-up' }

export default function JobsPanel() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function load() {
    const response = await apiFetch('/api/cron/log')
    if (response.ok) setData(await response.json())
    else setMessage({ kind: 'error', text: await readError(response, 'Ophalen mislukt.') })
  }

  useEffect(() => { load() }, [])

  async function runNow() {
    setBusy(true)
    setMessage(null)
    const response = await apiFetch('/api/cron/daily', { method: 'POST' })
    setBusy(false)
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Uitvoeren mislukt.') })
    setMessage({ kind: 'ok', text: 'Dagelijkse taak uitgevoerd.' })
    load()
  }

  return (
    <section className="bg-white rounded-xl shadow p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-xl font-bold">Dagelijkse taak</h3>
          <p className="text-sm text-slate-500">Elke ochtend rond 5:00-6:00: terugkerende taken en de back-up.</p>
        </div>
        <button type="button" disabled={busy} onClick={runNow} className="border rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer">
          {busy ? 'Bezig...' : 'Nu uitvoeren'}
        </button>
      </div>

      {data && !data.cron_secret_set && (
        <p className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded text-sm mb-3">
          <b>Nog niet automatisch.</b> Zet in Vercel (Settings → Environment Variables) een variabele <code>CRON_SECRET</code> met
          een lange willekeurige waarde en publiceer opnieuw. Tot die tijd kun je de taak hier met "Nu uitvoeren" starten.
        </p>
      )}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={`p-2 rounded text-sm mb-3 ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
          {message.text}
        </p>
      )}

      {data?.items?.length ? (
        <table className="w-full text-sm">
          <tbody>
            {data.items.map(item => (
              <tr key={item.id} className="border-b last:border-0 align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{formatDate(item.ran_at)}</td>
                <td className="py-2 pr-3">{JOB_LABELS[item.job] || item.job}</td>
                <td className="py-2 pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STYLE[item.status]}`}>{item.status}</span></td>
                <td className="py-2 text-slate-600">{item.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="text-sm text-slate-500">Nog niet uitgevoerd.</p>}
    </section>
  )
}
