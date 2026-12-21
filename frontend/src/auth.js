import { createClient } from '@supabase/supabase-js'

// Wat er in de link uit een uitnodigings- of herstelmail stond. Dit wordt gelezen
// voordat Supabase de link verwerkt en uit de adresbalk haalt.
const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
export const linkType = hashParams.get('type') // 'invite', 'recovery' of null
export const linkError = hashParams.get('error_description')

let supabase = null
let onUnauthorized = () => {}

let initPromise = null

// Haalt de instellingen op. Geeft null terug als de backend geen accounts kent
// (CT 101: daar regelt Nginx Basic Auth de toegang). Wordt maar één keer uitgevoerd.
export function initAuth() {
  if (!initPromise) {
    initPromise = loadConfig().catch(err => {
      initPromise = null
      throw err
    })
  }
  return initPromise
}

async function loadConfig() {
  let response
  try {
    response = await fetch('/api/config')
  } catch {
    throw new Error('Kan de server niet bereiken.')
  }

  if (response.status === 404) return null
  if (!response.ok) throw new Error('De server is niet goed ingesteld.')

  let config
  try {
    config = await response.json()
  } catch {
    return null
  }
  if (!config?.auth) return null

  supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  })

  return supabase
}

export function getAuthClient() {
  return supabase
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

// fetch met het inlogtoken erbij. Zonder accountsysteem een gewone fetch.
// Nooit eindeloos wachten: na de tijdslimiet volgt een TimeoutError.
function withTimeout(promise, ms) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error('Time-out'), { name: 'TimeoutError' })), ms)
    })
  ]).finally(() => clearTimeout(timer))
}

export async function apiFetch(url, options = {}) {
  const signal = options.signal || AbortSignal.timeout(20000)
  if (!supabase) return fetch(url, { ...options, signal })

  const { data } = await withTimeout(supabase.auth.getSession(), 10000)
  const token = data?.session?.access_token
  const headers = { ...(options.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(url, { ...options, headers, signal })
  if (response.status === 401) onUnauthorized()
  return response
}

export async function readError(response, fallback) {
  try {
    const data = await response.json()
    return data?.error || fallback
  } catch {
    return fallback
  }
}
