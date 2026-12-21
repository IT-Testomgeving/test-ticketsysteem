import { getSupabase, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser, isUuid } from '../../../_lib/auth.js'
import { sendInvite } from '../../../_lib/users.js'

// POST /api/users/:id/invite -> uitnodiging opnieuw sturen (alleen beheerder)
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    const id = req.query.id
    if (!isUuid(id)) return res.status(400).json({ error: 'Ongeldige gebruiker' })

    const { data: profile, error } = await getSupabase()
      .from('profiles')
      .select('email, full_name, active')
      .eq('id', id)
      .maybeSingle()

    if (error) return dbError(res, error)
    if (!profile) return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    if (!profile.active) return res.status(400).json({ error: 'Account is geblokkeerd' })

    const { error: inviteError } = await sendInvite(req, profile.email, profile.full_name)

    if (inviteError) {
      console.error('Opnieuw uitnodigen mislukt:', inviteError.message)
      return res.status(409).json({
        error: 'Opnieuw uitnodigen lukt niet. Heeft deze collega al een wachtwoord gekozen? Dan kan hij "Wachtwoord vergeten" gebruiken.'
      })
    }

    return res.status(200).json({ message: 'Uitnodiging opnieuw verstuurd' })
  } catch (err) {
    return dbError(res, err)
  }
}
