import { apiFetch, readError, getAuthClient } from './auth.js'

export const MAX_BYTES = 10 * 1024 * 1024

// Bijlage uploaden: toestemming vragen, rechtstreeks naar Supabase Storage, daarna vastleggen.
export async function uploadAttachment(ticketId, file) {
  try {
    if (file.size > MAX_BYTES) throw new Error('groter dan 10 MB')
    const start = await apiFetch(`/api/tickets/${ticketId}/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_name: file.name, size: file.size })
    })
    if (!start.ok) throw new Error(await readError(start, 'uploaden niet toegestaan'))
    const { bucket, path, token, file_name: fileName } = await start.json()

    const { error: uploadError } = await getAuthClient()
      .storage.from(bucket)
      .uploadToSignedUrl(path, token, file, { contentType: file.type || 'application/octet-stream' })
    if (uploadError) throw new Error('uploaden mislukt')

    const confirm = await apiFetch(`/api/tickets/${ticketId}/attachments/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, file_name: fileName })
    })
    if (!confirm.ok) throw new Error(await readError(confirm, 'vastleggen mislukt'))
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err.message }
  }
}

// Geplakte afbeelding een herkenbare naam geven: screenshot-2026-12-23-1405.png
export function screenshotName(type, now = new Date()) {
  const ext = (type.split('/')[1] || 'png').replace('jpeg', 'jpg')
  const pad = n => String(n).padStart(2, '0')
  return `screenshot-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.${ext}`
}
