import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { parseContact } from '../../../_lib/clients.js'

// POST /api/clients/:id/contacts -> contactpersoon toevoegen
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const clientId = parseId(req.query.id)
    if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })

    const parsed = parseContact(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const supabase = getSupabase()
    const { data: client } = await supabase.from('clients').select('id').eq('id', clientId).maybeSingle()
    if (!client) return res.status(404).json({ error: 'Klant niet gevonden' })

    const { data, error } = await supabase
      .from('client_contacts')
      .insert({ ...parsed.value, client_id: clientId })
      .select('*')
      .single()

    if (error) return dbError(res, error)
    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
