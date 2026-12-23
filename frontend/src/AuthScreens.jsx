import { useState } from 'react'
import { getRemember, setRemember } from './auth.js'

export const MIN_PASSWORD_LENGTH = 10

function AuthLayout({ title, children }) {
  return (
    <div className="min-h-screen bg-[#101D35] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="logo-box bg-white rounded-xl p-4 mb-6 mx-auto w-56">
          <img src="/ictmyday-logo.png" alt="ICTmyday" className="w-full h-auto" />
        </div>

        <section className="bg-white rounded-2xl shadow-2xl p-7">
          <div className="flex items-center justify-between gap-3 mb-5">
            <h1 className="text-2xl font-bold text-[#101D35]">{title}</h1>
            <span className="bg-[#D4DF00] text-[#101D35] px-2 py-1 rounded text-xs font-bold">
              TESTOMGEVING
            </span>
          </div>
          {children}
        </section>

        <p className="text-center text-xs text-slate-400 mt-6">
          ICTmyday Ticketsysteem | IT Support
        </p>
      </div>
    </div>
  )
}

function Notice({ kind = 'error', children }) {
  const style = kind === 'error'
    ? 'bg-red-100 text-red-800'
    : 'bg-green-100 text-green-800'
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={`${style} p-3 rounded mb-4 text-sm`}>
      {children}
    </p>
  )
}

export function LoadingScreen({ text = 'Laden...' }) {
  return (
    <div className="min-h-screen bg-[#101D35] flex items-center justify-center text-white">
      {text}
    </div>
  )
}

export function ErrorScreen({ message, onRetry }) {
  return (
    <AuthLayout title="Er ging iets mis">
      <Notice>{message}</Notice>
      <button
        type="button"
        onClick={onRetry}
        className="w-full bg-blue-600 text-white rounded-lg p-2.5 font-semibold"
      >
        Opnieuw proberen
      </button>
    </AuthLayout>
  )
}

export function LoginScreen({ client, initialError }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError || '')
  const [info, setInfo] = useState('')
  const [remember, setRemember2] = useState(getRemember)

  async function login(e) {
    e.preventDefault()
    setBusy(true)
    setError('')

    setRemember(remember)
    const { error: loginError } = await client.auth.signInWithPassword({
      email: email.trim(),
      password
    })

    setBusy(false)
    if (loginError) {
      setError(
        /invalid login credentials/i.test(loginError.message)
          ? 'E-mailadres of wachtwoord klopt niet.'
          : /banned/i.test(loginError.message)
            ? 'Dit account is geblokkeerd. Neem contact op met een beheerder.'
            : 'Inloggen mislukt. Probeer het opnieuw.'
      )
    }
  }

  async function sendReset(e) {
    e.preventDefault()
    setBusy(true)
    setError('')

    await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin
    })

    // Altijd dezelfde melding, zodat niet te zien is welke adressen een account hebben.
    setBusy(false)
    setInfo('Als dit adres een account heeft, ontvang je een e-mail met een link om een nieuw wachtwoord te kiezen.')
  }

  if (mode === 'reset') {
    return (
      <AuthLayout title="Wachtwoord vergeten">
        {error && <Notice>{error}</Notice>}
        {info && <Notice kind="info">{info}</Notice>}

        <form onSubmit={sendReset} className="space-y-4">
          <label className="block">
            <span className="font-semibold">E-mailadres</span>
            <input
              type="email"
              autoComplete="email"
              required
              className="w-full border rounded-md px-3 py-2 mt-1"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </label>

          <button
            disabled={busy}
            className="w-full bg-blue-600 text-white rounded-lg p-2.5 font-semibold disabled:opacity-50"
          >
            {busy ? 'Versturen...' : 'Herstellink versturen'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => { setMode('login'); setInfo(''); setError('') }}
          className="text-blue-700 underline text-sm mt-5"
        >
          Terug naar inloggen
        </button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Inloggen">
      {error && <Notice>{error}</Notice>}

      <form onSubmit={login} className="space-y-4">
        <label className="block">
          <span className="font-semibold">E-mailadres</span>
          <input
            type="email"
            autoComplete="email"
            required
            className="w-full border rounded-md px-3 py-2 mt-1"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </label>

        <label className="block">
          <span className="font-semibold">Wachtwoord</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            className="w-full border rounded-md px-3 py-2 mt-1"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </label>

        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="h-4 w-4" checked={remember} onChange={e => setRemember2(e.target.checked)} />
          Ingelogd blijven op dit apparaat
        </label>

        <button
          disabled={busy}
          className="w-full bg-blue-600 text-white rounded-lg p-2.5 font-semibold disabled:opacity-50"
        >
          {busy ? 'Inloggen...' : 'Inloggen'}
        </button>
      </form>

      <button
        type="button"
        onClick={() => { setMode('reset'); setError('') }}
        className="text-blue-700 underline text-sm mt-5"
      >
        Wachtwoord vergeten?
      </button>

      <p className="text-xs text-slate-500 mt-5">
        Nog geen account? Vraag een beheerder om je uit te nodigen.
      </p>
    </AuthLayout>
  )
}

export function SetPasswordScreen({ client, isInvite, onDone }) {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    setError('')

    if (password.length < MIN_PASSWORD_LENGTH) {
      return setError(`Kies een wachtwoord van minstens ${MIN_PASSWORD_LENGTH} tekens.`)
    }
    if (password !== repeat) {
      return setError('De wachtwoorden zijn niet gelijk.')
    }

    setBusy(true)
    const { error: updateError } = await client.auth.updateUser({ password })
    setBusy(false)

    if (updateError) {
      setError(
        /different from the old/i.test(updateError.message)
          ? 'Kies een ander wachtwoord dan je vorige.'
          : /weak|pwned|leaked/i.test(updateError.message)
            ? 'Dit wachtwoord is te zwak of komt voor in gelekte lijsten. Kies een ander.'
            : 'Wachtwoord opslaan mislukt. Vraag zo nodig een nieuwe link aan.'
      )
      return
    }

    onDone()
  }

  return (
    <AuthLayout title={isInvite ? 'Welkom! Kies je wachtwoord' : 'Nieuw wachtwoord kiezen'}>
      {isInvite && (
        <p className="text-sm text-slate-600 mb-4">
          Je bent uitgenodigd voor het ICTmyday-ticketsysteem. Kies een wachtwoord
          om je account te activeren.
        </p>
      )}
      {error && <Notice>{error}</Notice>}

      <form onSubmit={save} className="space-y-4">
        <label className="block">
          <span className="font-semibold">Nieuw wachtwoord</span>
          <span className="block text-xs text-slate-500">
            Minstens {MIN_PASSWORD_LENGTH} tekens.
          </span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            className="w-full border rounded-md px-3 py-2 mt-1"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </label>

        <label className="block">
          <span className="font-semibold">Herhaal wachtwoord</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            className="w-full border rounded-md px-3 py-2 mt-1"
            value={repeat}
            onChange={e => setRepeat(e.target.value)}
          />
        </label>

        <button
          disabled={busy}
          className="w-full bg-blue-600 text-white rounded-lg p-2.5 font-semibold disabled:opacity-50"
        >
          {busy ? 'Opslaan...' : 'Wachtwoord opslaan'}
        </button>
      </form>
    </AuthLayout>
  )
}

export function NoAccessScreen({ message, onSignOut }) {
  return (
    <AuthLayout title="Geen toegang">
      <Notice>{message}</Notice>
      <button
        type="button"
        onClick={onSignOut}
        className="w-full border rounded-md px-3 py-2 font-semibold"
      >
        Uitloggen
      </button>
    </AuthLayout>
  )
}
