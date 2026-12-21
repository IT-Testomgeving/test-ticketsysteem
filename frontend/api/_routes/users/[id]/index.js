import { getSupabase, readBody, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser, isUuid, ROLES } from '../../../_lib/auth.js'

// PATCH /api/users/:id  { full_name?, role?, active? }  (alleen beheerder)
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    const id = req.query.id
    const body = readBody(req)

    if (!isUuid(id)) return res.status(400).json({ error: 'Ongeldige gebruiker' })
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })

    const changes = {}

    if ('full_name' in body) {
      const name = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      if (!name || name.length > 100) return res.status(400).json({ error: 'Ongeldige naam' })
      changes.full_name = name
    }
    if ('role' in body) {
      if (!ROLES.includes(body.role)) return res.status(400).json({ error: 'Ongeldige rol' })
      changes.role = body.role
    }
    if ('active' in body) {
      if (typeof body.active !== 'boolean') return res.status(400).json({ error: 'Ongeldige waarde' })
      changes.active = body.active
    }

    if (!Object.keys(changes).length) {
      return res.status(400).json({ error: 'Niets om te wijzigen' })
    }

    // Voorkomt dat een beheerder zichzelf buitensluit.
    if (id === admin.id && (changes.role === 'ict' || changes.active === false)) {
      return res.status(400).json({ error: 'Je kunt je eigen rol of toegang niet intrekken' })
    }

    const supabase = getSupabase()

    const { data, error } = await supabase
      .from('profiles')
      .update(changes)
      .eq('id', id)
      .select('id')

    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Gebruiker niet gevonden' })

    // Geblokkeerd account kan ook niet meer inloggen bij Supabase.
    if ('active' in changes) {
      const { error: banError } = await supabase.auth.admin.updateUserById(id, {
        ban_duration: changes.active ? 'none' : '876000h'
      })
      if (banError) console.error('Blokkeren in Supabase Auth mislukt:', banError.message)
    }

    return res.status(200).json({ message: 'Gebruiker bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
