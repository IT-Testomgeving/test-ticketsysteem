import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../../_lib/supabase.js'
import { requireUser, isStaff } from '../../../../_lib/auth.js'
import { logEvents, getTicket } from '../../../../_lib/events.js'
import {
  MAX_BYTES, ALLOWED_EXTENSIONS, extensionOf, cleanDisplayName,
  findStoredObject, removeStoredObjects
} from '../../../../_lib/attachments.js'

// POST /api/tickets/:id/attachments/confirm { path, file_name }
// Controleert dat het bestand echt is geüpload en legt het vast bij het ticket.
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    const body = readBody(req)
    const path = typeof body?.path === 'string' ? body.path : ''
    const fileName = cleanDisplayName(body?.file_name)

    if (!id || !fileName || !ALLOWED_EXTENSIONS.includes(extensionOf(fileName))) {
      return res.status(400).json({ error: 'Ongeldige bijlage' })
    }
    // Het pad moet bij dit ticket horen en uit precies twee delen bestaan.
    if (!new RegExp(`^${id}/[0-9a-f-]{36}-[\\w.-]+$`).test(path)) {
      return res.status(400).json({ error: 'Ongeldig opslagpad' })
    }

    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    if (!isStaff(user) && ticket.created_by !== user.id) {
      return res.status(403).json({ error: 'Je kunt alleen bijlagen toevoegen aan je eigen meldingen' })
    }

    const supabase = getSupabase()

    const { data: existing } = await supabase
      .from('ticket_attachments')
      .select('id')
      .eq('storage_path', path)
      .maybeSingle()
    if (existing) return res.status(409).json({ error: 'Deze bijlage is al vastgelegd' })

    const stored = await findStoredObject(path)
    if (!stored) return res.status(400).json({ error: 'Het bestand is niet (volledig) geüpload' })

    const size = Number(stored.metadata?.size ?? 0)
    if (size > MAX_BYTES) {
      await removeStoredObjects([path])
      return res.status(400).json({ error: 'Bestand is groter dan 10 MB' })
    }

    const { data, error } = await supabase
      .from('ticket_attachments')
      .insert({
        ticket_id: id,
        uploaded_by: user.id,
        file_name: fileName,
        storage_path: path,
        size_bytes: size,
        mime_type: stored.metadata?.mimetype || null
      })
      .select('*')
      .single()

    if (error) return dbError(res, error)

    await supabase.from('tickets').update({ updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', id)
    await logEvents(id, user.id, [{ type: 'attachment_added', old_value: null, new_value: fileName }])

    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
