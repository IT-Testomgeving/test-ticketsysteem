import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'

const STYLE = { ok: 'bg-green-100 text-green-800', fout: 'bg-red-100 text-red-800', overgeslagen: 'bg-slate-100 text-slate-700' }
const JOB_LABELS = { terugkerend: 'Terugkerende taken', ssl: 'SSL-controle', teams: 'Teams', backup: 'Back-up' }

export default function JobsPanel() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function load() {
    const response = await apiFetch('/api/cron/log')
    if (response.ok) setData(await response.json())
    else setMessage({ kind: 'error', text: await readError(response, 'Ophalen mislukt.') })
  }

  const [backup, setBackup] = useState(null)

  useEffect(() => {
    load()
    apiFetch('/api/backup/export?status=1').then(r => (r.ok ? r.json() : null)).then(setBackup).catch(() => {})
  }, [])

  async function download() {
    setMessage(null)
    const response = await apiFetch('/api/backup/export')
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Export mislukt.') })
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = (response.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'ticketsysteem-export.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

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
    <section className="bg-white rounded-xl shadow p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-base font-semibold">Dagelijkse taak</h3>
          <p className="text-sm text-slate-500">Elke ochtend rond 5:00-6:00: terugkerende taken en de back-up.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={download} className="border rounded-md px-3 py-1.5 text-sm font-semibold cursor-pointer">
            Volledige export downloaden
          </button>
          <button type="button" disabled={busy} onClick={runNow} className="border rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer">
            {busy ? 'Bezig...' : 'Nu uitvoeren'}
          </button>
        </div>
      </div>

      {data && !data.cron_secret_set && (
        <p className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded text-sm mb-3">
          <b>Nog niet automatisch.</b> Zet in Vercel (Settings → Environment Variables) een variabele <code>CRON_SECRET</code> met
          een lange willekeurige waarde en publiceer opnieuw. Tot die tijd kun je de taak hier met "Nu uitvoeren" starten.
        </p>
      )}
      {backup && (
        backup.configured ? (
          <p className="bg-green-50 border border-green-200 text-green-900 p-3 rounded text-sm mb-3">
            Back-up gaat dagelijks naar de privé-repository <b>{backup.repo}</b>.
          </p>
        ) : (
          <p className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded text-sm mb-3">
            <b>Back-up naar GitHub nog niet ingesteld.</b> Zet in Vercel <code>BACKUP_GITHUB_REPO</code> (bijv.
            {' '}<code>IT-Testomgeving/ticketsysteem-backups</code>, moet privé zijn) en <code>BACKUP_GITHUB_TOKEN</code>
            {' '}(fine-grained token met alleen "Contents: read and write" op die repository).
          </p>
        )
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
