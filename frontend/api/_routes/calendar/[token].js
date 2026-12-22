import { getSupabase, methodNotAllowed } from '../../_lib/supabase.js'
import { siteUrl } from '../../_lib/users.js'
import { hashToken, buildIcs, enrichVisits } from '../../_lib/visits.js'

const DAY = 24 * 60 * 60 * 1000

// GET /api/calendar/<geheime-link>.ics -> iCal-feed met de bezoeken van één collega.
// Geen inlog (Outlook kan geen token meesturen); de lange willekeurige link is de sleutel.
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, ['GET'])
  try {
    const token = String(req.query.token || '').replace(/\.ics$/, '')
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return res.status(404).json({ error: 'Onbekende agenda' })
    const supabase = getSupabase()
    const { data: link } = await supabase.from('calendar_tokens').select('user_id').eq('token_hash', hashToken(token)).maybeSingle()
    if (!link) return res.status(404).json({ error: 'Onbekende agenda' })
    const { data: profile } = await supabase.from('profiles').select('id, full_name, email, active').eq('id', link.user_id).maybeSingle()
    if (!profile || profile.active === false) return res.status(404).json({ error: 'Onbekende agenda' })

    const { data: visits, error } = await supabase.from('visits').select('*').eq('user_id', profile.id)
      .gte('ends_at', new Date(Date.now() - 60 * DAY).toISOString()).order('starts_at', { ascending: true })
    if (error) return res.status(500).json({ error: 'Agenda tijdelijk niet beschikbaar' })

    const body = buildIcs({
      name: `ICTmyday bezoeken – ${profile.full_name || profile.email}`,
      visits: await enrichVisits(visits || []),
      site: siteUrl(req)
    })
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Cache-Control', 'private, max-age=300')
    res.setHeader('Content-Disposition', 'inline; filename="ictmyday-bezoeken.ics"')
    return res.status(200).send(body)
  } catch (err) {
    console.error('Agenda maken mislukt:', err.message)
    return res.status(500).json({ error: 'Agenda tijdelijk niet beschikbaar' })
  }
}
