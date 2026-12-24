import { getSupabase } from './supabase.js'

// Alleen ICT gebruikt het systeem; 'medewerker' bestaat niet meer.
export const ROLES = ['beheerder', 'ict']
export const STAFF_ROLES = ['beheerder', 'ict']

export function isStaff(user) {
  return STAFF_ROLES.includes(user?.role)
}

// Controleert het inlogtoken uit de Authorization-header en haalt het profiel op.
// Geeft het profiel terug, of stuurt zelf een foutantwoord en geeft null terug.
export async function requireUser(req, res, { role, staff } = {}) {
  const header = req.headers?.authorization || ''
  const match = header.match(/^Bearer\s+(.+)$/i)

  if (!match) {
    res.status(401).json({ error: 'Niet ingelogd' })
    return null
  }

  const supabase = getSupabase()
  const { data: authData, error: authError } = await supabase.auth.getUser(match[1])

  if (authError || !authData?.user) {
    res.status(401).json({ error: 'Sessie verlopen, log opnieuw in' })
    return null
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, active, notify')
    .eq('id', authData.user.id)
    .maybeSingle()

  if (error) {
    console.error('Profiel ophalen mislukt:', error.message)
    res.status(500).json({ error: 'Databasefout' })
    return null
  }

  if (!profile || !profile.active) {
    res.status(403).json({ error: 'Geen toegang tot het ticketsysteem' })
    return null
  }

  if (role && profile.role !== role) {
    res.status(403).json({ error: 'Hiervoor heb je de rol beheerder nodig' })
    return null
  }

  if (staff && !isStaff(profile)) {
    res.status(403).json({ error: 'Alleen ICT en beheerders kunnen dit doen' })
    return null
  }

  req.authUser = profile // voor het auditlog
  return profile
}

// Controleert of een gebruikers-id een actieve ICT-medewerker of beheerder is (voor toewijzen).
export async function isActiveUser(id) {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('id')
    .eq('id', id)
    .eq('active', true)
    .in('role', STAFF_ROLES)
    .maybeSingle()

  if (error) throw error
  return Boolean(data)
}

export function isUuid(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
