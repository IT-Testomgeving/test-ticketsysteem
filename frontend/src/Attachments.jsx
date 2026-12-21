import { useRef, useState } from 'react'
import { apiFetch, readError, getAuthClient } from './auth.js'
import { formatDate } from './format.js'

const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.heic,.pdf,.txt,.log,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.eml,.msg'

export function formatSize(bytes) {
  if (!bytes) return '0 kB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

function fileIcon(name) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase()
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic'].includes(ext)) return '🖼'
  if (ext === 'pdf') return '📄'
  if (['xls', 'xlsx', 'csv'].includes(ext)) return '📊'
  if (ext === 'zip') return '🗜'
  if (['eml', 'msg'].includes(ext)) return '✉'
  return '📎'
}

export default function Attachments({ ticketId, attachments, user, nameOf, onChanged, canUpload = true }) {
  const [uploads, setUploads] = useState([])
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  function setUpload(key, changes) {
    setUploads(list => list.map(u => (u.key === key ? { ...u, ...changes } : u)))
  }

  async function uploadOne(file) {
    const key = `${file.name}-${file.size}-${Math.random()}`
    setUploads(list => [...list, { key, name: file.name, state: 'bezig' }])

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

      setUploads(list => list.filter(u => u.key !== key))
      return true
    } catch (err) {
      setUpload(key, { state: 'fout', message: err.message })
      return false
    }
  }

  async function handleFiles(fileList) {
    const files = [...fileList]
    if (!files.length) return
    setError('')
    for (const file of files) await uploadOne(file)
    onChanged()
    if (inputRef.current) inputRef.current.value = ''
  }

  async function download(attachment) {
    setError('')
    try {
      const response = await apiFetch(`/api/attachments/${attachment.id}`)
      if (!response.ok) throw new Error(await readError(response, 'Downloaden mislukt.'))
      const { url } = await response.json()
      const link = document.createElement('a')
      link.href = url
      link.rel = 'noopener'
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(attachment) {
    if (!window.confirm(`Bijlage "${attachment.file_name}" verwijderen?`)) return
    setError('')
    try {
      const response = await apiFetch(`/api/attachments/${attachment.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response, 'Verwijderen mislukt.'))
      onChanged()
    } catch (err) {
      setError(err.message)
    }
  }

  const canDelete = a => user.role !== 'medewerker' || a.uploaded_by === user.id

  return (
    <section className="bg-white rounded-xl shadow p-5">
      <h3 className="text-lg font-bold mb-3">Bijlagen ({attachments.length})</h3>

      {error && <p role="alert" className="bg-red-100 text-red-800 p-3 rounded text-sm mb-3">{error}</p>}

      {attachments.length > 0 && (
        <ul className="divide-y border rounded-lg mb-4">
          {attachments.map(a => (
            <li key={a.id} className="flex items-center gap-3 p-3 text-sm">
              <span aria-hidden="true" className="text-xl">{fileIcon(a.file_name)}</span>
              <div className="flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => download(a)}
                  className="font-semibold text-blue-700 hover:underline truncate block max-w-full text-left cursor-pointer"
                  title={`${a.file_name} downloaden`}
                >
                  {a.file_name}
                </button>
                <span className="text-xs text-slate-500">
                  {formatSize(a.size_bytes)} · {nameOf(a.uploaded_by)} · {formatDate(a.created_at)}
                </span>
              </div>
              {canDelete(a) && (
                <button
                  type="button"
                  onClick={() => remove(a)}
                  aria-label={`Bijlage ${a.file_name} verwijderen`}
                  className="text-red-700 rounded px-2 py-1 hover:bg-red-50 cursor-pointer"
                >
                  Verwijderen
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {uploads.length > 0 && (
        <ul className="mb-4 space-y-1 text-sm">
          {uploads.map(u => (
            <li key={u.key} className={u.state === 'fout' ? 'text-red-700' : 'text-slate-600'}>
              {u.state === 'fout' ? `✕ ${u.name}: ${u.message}` : `Uploaden: ${u.name}...`}
            </li>
          ))}
        </ul>
      )}

      {!canUpload && attachments.length === 0 && (
        <p className="text-sm text-slate-500">Geen bijlagen.</p>
      )}

      {canUpload && (
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files) }}
        className={`border-2 border-dashed rounded-lg p-5 text-center text-sm ${
          dragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300'
        }`}
      >
        <p className="text-slate-600 mb-2">Sleep bestanden hierheen, of</p>
        <label className="inline-block bg-blue-600 text-white rounded-lg px-4 py-2 font-semibold cursor-pointer">
          Bestanden kiezen
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            aria-label="Bijlagen toevoegen"
            onChange={e => handleFiles(e.target.files)}
          />
        </label>
        <p className="text-xs text-slate-500 mt-2">
          Max. 10 MB per bestand. Afbeeldingen, pdf, Office, tekst, zip en e-mail.
        </p>
      </div>
      )}
    </section>
  )
}
