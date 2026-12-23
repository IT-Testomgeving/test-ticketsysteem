import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'

export default function TeamsPanel() {
  const [status, setStatus] = useState(null)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState('')

  useEffect(() => {
    apiFetch('/api/teams/status').then(r => (r.ok ? r.json() : null)).then(setStatus).catch(() => {})
  }, [])

  async function run(path, label) {
    setBusy(path)
    setMessage(null)
    try {
      const response = await apiFetch(path, { method: 'POST' })
      if (!response.ok) throw new Error(await readError(response, 'Versturen mislukt.'))
      const data = await response.json()
      setMessage({ kind: 'ok', text: data.status === 'overgeslagen' ? data.detail : `${label} verstuurd naar Teams.` })
    } catch (err) {
      setMessage({ kind: 'error', text: err.message })
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="bg-white rounded-xl shadow p-5" aria-label="Microsoft Teams">
      <h3 className="text-base font-semibold mb-2">Microsoft Teams</h3>
      <p className="text-sm text-slate-600 mb-3">
        Berichten in een Teams-kanaal bij een nieuw kritiek ticket (of verhoogd naar Kritiek), een SLA die binnen een uur
        verloopt of verlopen is, een strippenkaart die op is, en elke werkdag een ochtendsamenvatting (open tickets, te laat,
        deadlines van vandaag, bezoeken per collega en wat binnenkort verloopt).
      </p>
      {status && !status.configured && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded text-sm mb-3">
          <b>Nog niet ingesteld.</b> In Teams: open het kanaal → <i>Werkstromen</i> (Workflows) → sjabloon
          <i> "Post to a channel when a webhook request is received"</i> → kopieer de webhook-URL. Zet die in Vercel als
          <code> TEAMS_WEBHOOK_URL</code> en doe een Redeploy.
        </div>
      )}
      {status?.configured && (
        <p className="bg-green-50 border border-green-200 text-green-900 p-3 rounded text-sm mb-3">Teams is gekoppeld.</p>
      )}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={`p-3 rounded text-sm mb-3 ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>{message.text}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!status?.configured || busy} onClick={() => run('/api/teams/test', 'Testbericht')}
          className="border rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer">
          {busy === '/api/teams/test' ? 'Bezig...' : 'Testbericht sturen'}
        </button>
        <button type="button" disabled={!status?.configured || busy} onClick={() => run('/api/teams/summary', 'Ochtendsamenvatting')}
          className="border rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer">
          {busy === '/api/teams/summary' ? 'Bezig...' : 'Samenvatting nu sturen'}
        </button>
      </div>
    </section>
  )
}
