import { useEffect, useState } from 'react'
import App from './App.jsx'
import {
  initAuth,
  apiFetch,
  readError,
  linkType,
  linkError,
  setUnauthorizedHandler
} from './auth.js'
import {
  LoadingScreen,
  ErrorScreen,
  LoginScreen,
  SetPasswordScreen,
  NoAccessScreen
} from './AuthScreens.jsx'

function translateLinkError(message) {
  if (!message) return ''
  return /expired|invalid/i.test(message)
    ? 'Deze link is verlopen of al gebruikt. Vraag een beheerder om een nieuwe uitnodiging, of gebruik "Wachtwoord vergeten".'
    : 'De link uit de e-mail werkt niet. Probeer het opnieuw.'
}

export default function Root() {
  const [config, setConfig] = useState({ status: 'loading' })
  const [client, setClient] = useState(null)
  const [session, setSession] = useState(undefined)
  const [needsPassword, setNeedsPassword] = useState(
    linkType === 'invite' || linkType === 'recovery'
  )
  const [profile, setProfile] = useState({ status: 'idle' })

  useEffect(() => {
    let unsubscribe = () => {}
    let cancelled = false

    initAuth()
      .then(authClient => {
        if (cancelled) return
        if (!authClient) return setConfig({ status: 'legacy' })

        setClient(authClient)
        setConfig({ status: 'ready' })
        setUnauthorizedHandler(() => authClient.auth.signOut())

        authClient.auth.getSession().then(({ data }) => {
          if (!cancelled) setSession(data.session)
        })

        const { data } = authClient.auth.onAuthStateChange((event, newSession) => {
          // Geen andere Supabase-aanroepen in deze callback (kan vastlopen).
          if (event === 'PASSWORD_RECOVERY') setNeedsPassword(true)
          setSession(newSession)
        })
        unsubscribe = () => data.subscription.unsubscribe()
      })
      .catch(err => {
        if (!cancelled) setConfig({ status: 'error', message: err.message })
      })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const userId = session?.user?.id

  useEffect(() => {
    if (!userId || needsPassword) return
    let cancelled = false

    setProfile({ status: 'loading' })

    apiFetch('/api/me')
      .then(async response => {
        if (cancelled) return
        if (response.ok) return setProfile({ status: 'ok', user: await response.json() })
        if (response.status === 401) return
        setProfile({
          status: 'denied',
          message: await readError(response, 'Je hebt geen toegang tot het ticketsysteem.')
        })
      })
      .catch(() => {
        if (!cancelled) setProfile({ status: 'denied', message: 'Kan de server niet bereiken.' })
      })

    return () => { cancelled = true }
  }, [userId, needsPassword])

  function signOut() {
    setProfile({ status: 'idle' })
    client?.auth.signOut()
  }

  if (config.status === 'loading') return <LoadingScreen />
  if (config.status === 'error') {
    return <ErrorScreen message={config.message} onRetry={() => window.location.reload()} />
  }
  if (config.status === 'legacy') return <App user={null} />

  if (session === undefined) return <LoadingScreen />
  if (!session) return <LoginScreen client={client} initialError={translateLinkError(linkError)} />

  if (needsPassword) {
    return (
      <SetPasswordScreen
        client={client}
        isInvite={linkType === 'invite'}
        onDone={() => setNeedsPassword(false)}
      />
    )
  }

  if (profile.status === 'denied') {
    return <NoAccessScreen message={profile.message} onSignOut={signOut} />
  }
  if (profile.status !== 'ok') return <LoadingScreen />

  return <App user={profile.user} onSignOut={signOut} />
}
