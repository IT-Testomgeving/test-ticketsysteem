import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser, ROLES } from '../../_lib/auth.js'
import { sendInvite, authInfoById } from '../../_lib/users.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// GET  /api/users  -> collega's (voor toewijzen; beheerders zien ook inloggegevens)
// POST /api/users  -> collega uitnodigen (alleen beheerder)
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const user = await requireUser(req, res)
      if (!user) return

      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, active, created_at')
        .order('full_name', { ascending: true })

      if (error) return dbError(res, error)

      if (user.role === 'medewerker') {
        return res.status(200).json(data.map(({ id, full_name, role, active }) =>
          ({ id, full_name, role, active })))
      }

      if (user.role !== 'beheerder') {
        return res.status(200).json(data.map(({ id, full_name, email, role, active }) =>
          ({ id, full_name, email, role, active })))
      }

      const info = await authInfoById()
      return res.status(200).json(data.map(p => ({
        ...p,
        last_sign_in_at: info.get(p.id)?.last_sign_in_at || null,
        invited_at: info.get(p.id)?.invited_at || null
      })))
    }

    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
    const role = body.role

    if (!EMAIL_RE.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Ongeldig e-mailadres' })
    }
    if (!fullName || fullName.length > 100) {
      return res.status(400).json({ error: 'Naam is verplicht' })
    }
    if (!ROLES.includes(role)) {
      return res.status(400).json({ error: 'Ongeldige rol' })
    }

    const { data: existing, error: existingError } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle()

    if (existingError) return dbError(res, existingError)
    if (existing) return res.status(409).json({ error: 'Deze collega heeft al een account' })

    const { data: invited, error: inviteError } = await sendInvite(req, email, fullName)

    if (inviteError || !invited?.user) {
      console.error('Uitnodigen mislukt:', inviteError?.message)
      return res.status(502).json({ error: 'Uitnodiging versturen mislukt' })
    }

    const { error } = await supabase
      .from('profiles')
      .insert({ id: invited.user.id, email, full_name: fullName, role })

    if (error) return dbError(res, error)
    return res.status(201).json({ id: invited.user.id, message: 'Uitnodiging verstuurd' })
  } catch (err) {
    return dbError(res, err)
  }
}
