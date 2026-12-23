import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseEntry, canEditEntry } from '../../_lib/time.js'
import { notifyChange } from '../../_lib/realtime.js'

// PATCH/DELETE /api/time/:id -> eigen urenregel wijzigen/verwijderen (beheerder: alle)
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige urenregel' })

    const supabase = getSupabase()
    const { data: entry, error: findError } = await supabase.from('time_entries').select('*').eq('id', id).maybeSingle()
    if (findError) return dbError(res, findError)
    if (!entry) return res.status(404).json({ error: 'Urenregel niet gevonden' })
    if (!canEditEntry(user, entry)) return res.status(403).json({ error: 'Je kunt alleen je eigen uren wijzigen' })
    if (entry.invoiced_at) return res.status(409).json({ error: 'Deze uren zijn al gefactureerd. Een beheerder kan ze bij Facturatie terugzetten.' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('time_entries').delete().eq('id', id)
      if (error) return dbError(res, error)
      await notifyChange(entry.ticket_id, 'time')
      return res.status(200).json({ message: 'Urenregel verwijderd' })
    }

    const parsed = parseEntry(readBody(req), { partial: true })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

    const { error } = await supabase.from('time_entries').update(parsed.value).eq('id', id)
    if (error) return dbError(res, error)
    await notifyChange(entry.ticket_id, 'time')
    return res.status(200).json({ message: 'Urenregel bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
