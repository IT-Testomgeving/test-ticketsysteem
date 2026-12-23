import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'

const KINDS = [
  ['assigned', 'Een ticket wordt aan mij toegewezen', true],
  ['comment', 'Nieuwe reactie op mijn ticket of een ticket van mij', false],
  ['status', 'De status van mijn melding verandert', false],
  ['created', 'Er komt een nieuwe melding binnen', true]
]

const STATUS_STYLE = {
  verzonden: 'bg-green-100 text-green-800',
  mislukt: 'bg-red-100 text-red-800',
  uit: 'bg-slate-100 text-slate-700'
}

export function NotificationPrefs({ user }) {
  const [prefs, setPrefs] = useState(user.notify || {})
  const [message, setMessage] = useState(null)

  async function toggle(key, value) {
    const previous = prefs
    setPrefs({ ...prefs, [key]: value })
    setMessage(null)
    try {
      const response = await apiFetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notify: { [key]: value } })
      })
      if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
      const data = await response.json()
      setPrefs(data.notify)
      user.notify = data.notify
      setMessage({ kind: 'ok', text: 'Opgeslagen.' })
    } catch (err) {
      setPrefs(previous)
      setMessage({ kind: 'error', text: err.message })
    }
  }

  const staff = user.role !== 'medewerker'

  return (
    <section className="bg-white rounded-xl shadow p-5">
      <h3 className="text-base font-semibold mb-1">E-mailmeldingen</h3>
      <p className="text-sm text-slate-500 mb-5">
        Naar {user.email}. Geldt voor je account, op elk apparaat.
      </p>

      <div className="space-y-3">
        {KINDS.filter(([, , staffOnly]) => staff || !staffOnly).map(([key, label]) => (
          <label key={key} className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5"
              checked={Boolean(prefs[key])}
              onChange={e => toggle(key, e.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`mt-4 text-sm ${message.kind === 'error' ? 'text-red-700' : 'text-green-700'}`}
        >
          {message.text}
        </p>
      )}
    </section>
  )
}

export function NotificationLog() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    try {
      const response = await apiFetch('/api/notifications')
      if (!response.ok) throw new Error(await readError(response, 'Ophalen mislukt.'))
      setData(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const config = data?.config

  return (
    <section className="bg-white rounded-xl shadow p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold">Verzending van e-mail</h3>
          <p className="text-sm text-slate-500">Alleen zichtbaar voor beheerders.</p>
        </div>
        <button type="button" onClick={load} className="text-sm text-blue-700 underline cursor-pointer">
          Vernieuwen
        </button>
      </div>

      {error && <p role="alert" className="bg-red-100 text-red-800 p-3 rounded text-sm mb-4">{error}</p>}

      {config && (
        config.ready ? (
          <p className="bg-green-100 text-green-800 p-3 rounded text-sm mb-4">
            <b>Aan</b> via {config.provider === 'resend' ? 'Resend' : 'SMTP'}, afzender {config.from}.
          </p>
        ) : (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded text-sm mb-4 space-y-2">
            <p>
              <b>Uit.</b> Meldingen worden wel bepaald en hieronder gelogd, maar niet verstuurd.
            </p>
            <p>
              Aanzetten: zet in Vercel (Settings → Environment Variables) <code>MAIL_PROVIDER</code> op
              {' '}<code>resend</code> of <code>smtp</code>, plus <code>MAIL_FROM</code> en de bijbehorende
              {' '}gegevens, en publiceer opnieuw.
              {config.provider && config.missing.length > 0 && (
                <> Nog nodig: {config.missing.map(m => <code key={m} className="mr-1">{m}</code>)}</>
              )}
            </p>
          </div>
        )
      )}

      <h4 className="font-semibold mb-2">Laatste meldingen</h4>
      {data?.items?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 pr-3 font-medium">Wanneer</th>
                <th className="py-2 pr-3 font-medium">Aan</th>
                <th className="py-2 pr-3 font-medium">Onderwerp</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map(item => (
                <tr key={item.id} className="border-b last:border-0 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">{formatDate(item.created_at)}</td>
                  <td className="py-2 pr-3">{item.email}</td>
                  <td className="py-2 pr-3">{item.subject}</td>
                  <td className="py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[item.status]}`} title={item.error || ''}>
                      {item.status === 'uit' ? 'niet verstuurd (uit)' : item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-slate-500">Nog geen meldingen.</p>
      )}
    </section>
  )
}
