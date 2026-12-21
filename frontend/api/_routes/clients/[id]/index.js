import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { parseClient } from '../../../_lib/clients.js'

// PATCH /api/clients/:id -> klantgegevens wijzigen of archiveren (active: false)
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige klant' })

    const parsed = parseClient(readBody(req), { partial: true })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

    const supabase = getSupabase()

    if (parsed.value.name) {
      const { data: all } = await supabase.from('clients').select('id, name')
      if ((all || []).some(c => c.id !== id && c.name.toLowerCase() === parsed.value.name.toLowerCase())) {
        return res.status(409).json({ error: 'Er bestaat al een klant met deze naam' })
      }
    }
    if (parsed.value.client_number) {
      const { data: num } = await supabase.from('clients').select('id')
        .eq('client_number', parsed.value.client_number).neq('id', id).maybeSingle()
      if (num) return res.status(409).json({ error: 'Dit klantnummer is al in gebruik' })
    }

    const { data, error } = await supabase.from('clients').update(parsed.value).eq('id', id).select('id')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Klant niet gevonden' })
    return res.status(200).json({ message: 'Klant bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
