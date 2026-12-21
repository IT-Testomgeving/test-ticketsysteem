import { useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { ROLE_LABELS } from './roles.js'

function formatDate(value) {
  if (!value) return null
  return new Date(value).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' })
}

export default function UsersPage({ currentUser, users, onReload }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('ict')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  function show(kind, text) {
    setMessage({ kind, text })
  }

  async function invite(e) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)

    try {
      const response = await apiFetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName, email, role })
      })

      if (!response.ok) {
        return show('error', await readError(response, 'Uitnodigen mislukt.'))
      }

      show('ok', `Uitnodiging verstuurd naar ${email.trim()}.`)
      setFullName('')
      setEmail('')
      setRole('ict')
      await onReload()
    } catch {
      show('error', 'Uitnodigen mislukt.')
    } finally {
      setBusy(false)
    }
  }

  async function update(user, changes, successText) {
    setMessage(null)

    try {
      const response = await apiFetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes)
      })

      if (!response.ok) {
        return show('error', await readError(response, 'Wijzigen mislukt.'))
      }

      show('ok', successText)
      await onReload()
    } catch {
      show('error', 'Wijzigen mislukt.')
    }
  }

  async function resendInvite(user) {
    setMessage(null)

    try {
      const response = await apiFetch(`/api/users/${user.id}/invite`, { method: 'POST' })
      if (!response.ok) {
        return show('error', await readError(response, 'Opnieuw uitnodigen mislukt.'))
      }
      show('ok', `Nieuwe uitnodiging verstuurd naar ${user.email}.`)
    } catch {
      show('error', 'Opnieuw uitnodigen mislukt.')
    }
  }

  function toggleActive(user) {
    if (user.active &&
        !window.confirm(`${user.full_name || user.email} blokkeren? Deze collega kan dan niet meer inloggen.`)) {
      return
    }
    update(
      user,
      { active: !user.active },
      user.active ? `${user.full_name || user.email} is geblokkeerd.` : `${user.full_name || user.email} heeft weer toegang.`
    )
  }

  return (
    <div className="grid lg:grid-cols-3 gap-6">

      <section className="bg-white rounded-xl shadow p-6 h-fit">
        <h3 className="text-xl font-bold mb-1">Collega uitnodigen</h3>
        <p className="text-sm text-slate-500 mb-5">
          De collega krijgt een e-mail met een link en kiest zelf een wachtwoord.
        </p>

        <form onSubmit={invite} className="space-y-4">
          <label className="block">
            <span className="font-semibold">Naam</span>
            <input
              className="w-full border rounded-lg p-3 mt-1"
              required
              maxLength={100}
              value={fullName}
              onChange={e => setFullName(e.target.value)}
            />
          </label>

          <label className="block">
            <span className="font-semibold">E-mailadres</span>
            <input
              type="email"
              className="w-full border rounded-lg p-3 mt-1"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </label>

          <label className="block">
            <span className="font-semibold">Rol</span>
            <select
              className="w-full border rounded-lg p-3 mt-1"
              value={role}
              onChange={e => setRole(e.target.value)}
            >
              <option value="ict">ICT-medewerker</option>
              <option value="medewerker">Medewerker (meldportaal)</option>
              <option value="beheerder">Beheerder</option>
            </select>
          </label>

          <button
            disabled={busy}
            className="w-full bg-blue-600 text-white rounded-lg p-3 font-bold disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Versturen...' : 'Uitnodiging versturen'}
          </button>
        </form>

        <div className="text-xs text-slate-500 mt-5 space-y-1">
          <p><strong>Beheerder:</strong> alles, plus accounts beheren.</p>
          <p><strong>ICT-medewerker:</strong> alle tickets bekijken, aanmaken, wijzigen, toewijzen en verwijderen.</p>
          <p><strong>Medewerker:</strong> meldingen indienen, alle meldingen lezen en reageren. Ziet geen interne notities.</p>
        </div>
      </section>

      <section className="lg:col-span-2 bg-white rounded-xl shadow p-6">
        <h3 className="text-xl font-bold mb-5">Accounts ({users.length})</h3>

        {message && (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded mb-5 text-sm ${
              message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
            }`}
          >
            {message.text}
          </p>
        )}

        <div className="space-y-4">
          {users.map(user => {
            const isSelf = user.id === currentUser.id
            const neverSignedIn = !user.last_sign_in_at
            const status = !user.active
              ? ['Geblokkeerd', 'bg-red-100 text-red-800']
              : neverSignedIn
                ? ['Uitgenodigd', 'bg-amber-100 text-amber-900']
                : ['Actief', 'bg-green-100 text-green-800']

            return (
              <article key={user.id} className="border rounded-xl p-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h4 className="font-bold">
                      {user.full_name || user.email}
                      {isSelf && <span className="text-slate-500 font-normal"> (jij)</span>}
                    </h4>
                    <p className="text-sm text-slate-600">{user.email}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {user.last_sign_in_at
                        ? `Laatst ingelogd: ${formatDate(user.last_sign_in_at)}`
                        : user.invited_at
                          ? `Uitgenodigd op ${formatDate(user.invited_at)}, nog niet ingelogd`
                          : 'Nog niet ingelogd'}
                    </p>
                  </div>

                  <span className={`h-fit rounded-full px-3 py-1 text-sm font-semibold ${status[1]}`}>
                    {status[0]}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 mt-4">
                  <select
                    className="border rounded-lg p-2"
                    aria-label={`Rol van ${user.full_name || user.email}`}
                    value={user.role}
                    disabled={isSelf}
                    title={isSelf ? 'Je kunt je eigen rol niet wijzigen' : undefined}
                    onChange={e => update(
                      user,
                      { role: e.target.value },
                      `${user.full_name || user.email} is nu ${ROLE_LABELS[e.target.value]}.`
                    )}
                  >
                    <option value="ict">ICT-medewerker</option>
                    <option value="medewerker">Medewerker</option>
                    <option value="beheerder">Beheerder</option>
                  </select>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => toggleActive(user)}
                      className={`rounded-lg px-4 py-2 font-semibold cursor-pointer ${
                        user.active ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'
                      }`}
                    >
                      {user.active ? 'Blokkeren' : 'Deblokkeren'}
                    </button>
                  )}

                  {!isSelf && user.active && neverSignedIn && (
                    <button
                      type="button"
                      onClick={() => resendInvite(user)}
                      className="border rounded-lg px-4 py-2 font-semibold cursor-pointer"
                    >
                      Uitnodiging opnieuw sturen
                    </button>
                  )}
                </div>
              </article>
            )
          })}

          {users.length === 0 && (
            <p className="text-slate-500">Nog geen accounts.</p>
          )}
        </div>
      </section>
    </div>
  )
}
