export default function handler(req, res) {
  res.status(200).json({
    status: 'online',
    application: 'ICTmyday Ticketsysteem'
  })
}
