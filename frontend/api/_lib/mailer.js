// Verstuurt e-mail via de gekozen verzendmethode. Instellen in Vercel:
//   MAIL_PROVIDER = resend | smtp   (leeg = meldingen uit, alleen loggen)
//   MAIL_FROM     = bijv. "ICTmyday Tickets <tickets@ictmyday.nl>"
//   Resend: RESEND_API_KEY
//   SMTP:   SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASS
// Geheimen komen nooit in het antwoord van de API terecht.

export function mailConfig() {
  const provider = (process.env.MAIL_PROVIDER || '').toLowerCase()
  const from = process.env.MAIL_FROM || ''

  if (provider === 'resend') {
    const ready = Boolean(process.env.RESEND_API_KEY && from)
    return { provider, from, ready, missing: ready ? [] : ['RESEND_API_KEY', 'MAIL_FROM'].filter(k => !process.env[k]) }
  }
  if (provider === 'smtp') {
    const needed = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM']
    const missing = needed.filter(k => !process.env[k])
    return { provider, from, ready: missing.length === 0, missing }
  }
  return { provider: null, from, ready: false, missing: ['MAIL_PROVIDER'] }
}

let smtpTransport = null

async function sendSmtp({ to, subject, text, html }) {
  if (!smtpTransport) {
    const nodemailer = (await import('nodemailer')).default
    const port = Number(process.env.SMTP_PORT || 587)
    smtpTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 5000,
      socketTimeout: 8000
    })
  }
  await smtpTransport.sendMail({ from: process.env.MAIL_FROM, to, subject, text, html })
}

async function sendResend({ to, subject, text, html }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(8000)
  })
  if (!response.ok) {
    let detail = ''
    try { detail = (await response.json())?.message || '' } catch { /* geen details */ }
    throw new Error(`Resend ${response.status}${detail ? `: ${detail}` : ''}`)
  }
}

// Geeft 'verzonden', 'uit' of gooit een fout.
export async function sendMail(message) {
  const config = mailConfig()
  if (!config.ready) return 'uit'
  if (config.provider === 'resend') await sendResend(message)
  else await sendSmtp(message)
  return 'verzonden'
}
