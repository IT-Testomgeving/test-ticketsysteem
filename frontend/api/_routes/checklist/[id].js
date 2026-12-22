import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { logEvents } from '../../_lib/events.js'
import { notifyChange } from '../../_lib/realtime.js'

// PATCH  /api/checklist/:id { done?, text? }
// DELETE /api/checklist/:id
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige regel' })
    const supabase = getSupabase()
    const { data: item } = await supabase.from('ticket_checklist_items').select('*').eq('id', id).maybeSingle()
    if (!item) return res.status(404).json({ error: 'Checklistregel niet gevonden' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('ticket_checklist_items').delete().eq('id', id)
      if (error) return dbError(res, error)
      await notifyChange(item.ticket_id, 'checklist')
      return res.status(200).json({ message: 'Regel verwijderd' })
    }

    const body = readBody(req) || {}
    const update = {}
    if ('text' in body) {
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text || text.length > 300) return res.status(400).json({ error: 'Checklistregel mag niet leeg zijn (max. 300 tekens)' })
      update.text = text
    }
    if ('done' in body) {
      if (typeof body.done !== 'boolean') return res.status(400).json({ error: 'Ongeldige waarde voor afgevinkt' })
      update.done = body.done
      update.done_by = body.done ? user.id : null
      update.done_at = body.done ? new Date().toISOString() : null
    }
    if (!Object.keys(update).length) return res.status(400).json({ error: 'Niets om te wijzigen' })
    const { data, error } = await supabase.from('ticket_checklist_items').update(update).eq('id', id).select('*').single()
    if (error) return dbError(res, error)

    if ('done' in update && update.done !== item.done) {
      await logEvents(item.ticket_id, user.id, [{
        type: update.done ? 'checklist_done' : 'checklist_undone', old_value: null, new_value: data.text
      }])
    } else {
      await notifyChange(item.ticket_id, 'checklist')
    }
    return res.status(200).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
