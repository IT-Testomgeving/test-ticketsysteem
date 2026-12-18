import { route } from './_lib/http.js'

export default route({
  GET: (req, res) => res.json({ status: 'online', application: 'ICTmyday Ticketsysteem' }),
})
