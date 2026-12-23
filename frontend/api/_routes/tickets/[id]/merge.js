import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { getTicket, logEvents } from '../../../_lib/events.js'
import { notifyChange } from '../../../_lib/realtime.js'

// Verplaatst alle regels van een tabel van het ene ticket naar het andere. Tabel nog niet
// aangemaakt = overslaan. Geeft het aantal verplaatste regels terug.
async function move(table, from, to) {
  const supabase = getSupabase()
  const { data, error } = await supabase.from(table).select('*').eq('ticket_id', from)
  if (error || !data?.length) return 0
  const { error: updateError } = await supabase.from(table).update({ ticket_id: to }).eq('ticket_id', from)
  if (updateError) throw updateError
  return data.length
}

// POST /api/tickets/:id/merge { into } -> ticket :id samenvoegen in ticket "into".
// Notities, uren, bijlagen, checklist, apparaten, bezoeken en koppelingen gaan mee;
// het samengevoegde ticket wordt Gesloten en gemarkeerd als dubbel.
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    const into = parseId((readBody(req) || {}).into)
    if (!id || !into) return res.status(400).json({ error: 'Kies het ticket waarin dit ticket moet worden samengevoegd' })
    if (id === into) return res.status(400).json({ error: 'Een ticket kan niet met zichzelf worden samengevoegd' })
    const [source, target] = await Promise.all([getTicket(id), getTicket(into)])
    if (!source || !target) return res.status(404).json({ error: 'Ticket niet gevonden' })
    const supabase = getSupabase()
    const { data: merged } = await supabase.from('ticket_events').select('new_value').eq('ticket_id', id).eq('type', 'merged_into')
    if (merged?.length) return res.status(409).json({ error: `Dit ticket is al samengevoegd in #${merged[0].new_value}` })
    const moved = {}
    for (const table of ['ticket_comments', 'time_entries', 'ticket_attachments', 'visits']) {
      moved[table] = await move(table, id, into)
    }

    // Checklist: achteraan de checklist van het doelticket.
    const { data: items, error: checklistError } = await supabase.from('ticket_checklist_items').select('*').eq('ticket_id', id)
    if (!checklistError && items?.length) {
      const { data: existing } = await supabase.from('ticket_checklist_items').select('position').eq('ticket_id', into)
      let next = (existing || []).reduce((m, i) => Math.max(m, i.position + 1), 0)
      for (const item of [...items].sort((a, b) => a.position - b.position)) {
        await supabase.from('ticket_checklist_items').update({ ticket_id: into, position: next++ }).eq('id', item.id)
      }
      moved.ticket_checklist_items = items.length
    }

    // Apparaten: dubbele koppelingen overslaan.
    const { data: assets, error: assetsError } = await supabase.from('ticket_assets').select('*').eq('ticket_id', id)
    if (!assetsError && assets?.length) {
      const { data: have } = await supabase.from('ticket_assets').select('asset_id').eq('ticket_id', into)
      const known = new Set((have || []).map(a => a.asset_id))
      const add = assets.filter(a => !known.has(a.asset_id)).map(a => ({ ticket_id: into, asset_id: a.asset_id }))
      if (add.length) await supabase.from('ticket_assets').insert(add)
      await supabase.from('ticket_assets').delete().eq('ticket_id', id)
      moved.ticket_assets = add.length
    }

    // Koppelingen met andere tickets omzetten naar het doelticket (zonder dubbele of naar zichzelf).
    const { data: links, error: linksError } = await supabase.from('ticket_links').select('*')
    if (!linksError) {
      const all = links || []
      const exists = (a, b) => all.some(l => (l.ticket_id === a && l.linked_ticket_id === b) || (l.ticket_id === b && l.linked_ticket_id === a))
      for (const l of all.filter(l => l.ticket_id === id || l.linked_ticket_id === id)) {
        const other = l.ticket_id === id ? l.linked_ticket_id : l.ticket_id
        await supabase.from('ticket_links').delete().eq('id', l.id)
        if (other !== into && !exists(into, other)) {
          const row = l.ticket_id === id ? { ticket_id: into, linked_ticket_id: other } : { ticket_id: other, linked_ticket_id: into }
          await supabase.from('ticket_links').insert({ ...row, kind: l.kind, created_by: l.created_by })
          all.push({ ...row, kind: l.kind })
        }
      }
      // Het samengevoegde ticket wordt "dubbel van" het doelticket.
      await supabase.from('ticket_links').insert({ ticket_id: id, linked_ticket_id: into, kind: 'dubbel', created_by: user.id })
    }

    // Een lopende timer op het oude ticket loopt door op het doelticket.
    await supabase.from('timers').update({ ticket_id: into }).eq('ticket_id', id)

    const now = new Date().toISOString()
    const { error: closeError } = await supabase.from('tickets')
      .update({ status: 'Gesloten', updated_by: user.id, updated_at: now, sla_paused_at: null }).eq('id', id)
    if (closeError) return dbError(res, closeError)
    await supabase.from('ticket_comments').insert({
      ticket_id: id, author_id: user.id, kind: 'notitie', internal: true,
      body: `Samengevoegd in #${into} ${target.title}. Notities, uren en bijlagen staan nu daar.`
    })
    await supabase.from('tickets').update({ updated_by: user.id, updated_at: now }).eq('id', into)
    await logEvents(id, user.id, [
      { type: 'status', old_value: source.status, new_value: 'Gesloten' },
      { type: 'merged_into', old_value: null, new_value: String(into) }
    ])
    await logEvents(into, user.id, [{ type: 'merged_from', old_value: null, new_value: `#${id} ${source.title}`.slice(0, 200) }])
    await notifyChange(into, 'merge')
    return res.status(200).json({ into, moved })
  } catch (err) {
    return dbError(res, err)
  }
}
