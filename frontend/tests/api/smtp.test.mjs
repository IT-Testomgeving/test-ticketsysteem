import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
const calls = []
mock.module('nodemailer', { defaultExport: { createTransport: opts => ({ sendMail: async msg => { calls.push([opts, msg]) } }) } })
Object.assign(process.env, { MAIL_PROVIDER: 'smtp', MAIL_FROM: 'Tickets <tickets@ictmyday.nl>', SMTP_HOST: 'smtp.office365.com', SMTP_USER: 'tickets@ictmyday.nl' })
const { mailConfig, sendMail } = await import(process.cwd() + '/api/_lib/mailer.js')
test('smtp', async () => {
  assert.deepEqual(mailConfig().missing, ['SMTP_PASS'])
  assert.equal(await sendMail({ to: 'a@b.nl', subject: 's', text: 't', html: 'h' }), 'uit')
  process.env.SMTP_PASS = 'x'
  assert.equal(await sendMail({ to: 'a@b.nl', subject: 's', text: 't', html: 'h' }), 'verzonden')
  const [opts, msg] = calls[0]
  assert.equal(opts.host, 'smtp.office365.com'); assert.equal(opts.port, 587); assert.equal(opts.secure, false); assert.equal(opts.requireTLS, true)
  assert.equal(msg.from, 'Tickets <tickets@ictmyday.nl>'); assert.equal(msg.to, 'a@b.nl')
})
