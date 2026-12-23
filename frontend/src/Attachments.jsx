import { useRef, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { uploadAttachment } from './upload.js'
import { formatDate } from './format.js'
import { FileImage, FileText, FileSpreadsheet, FileArchive, Mail, Paperclip } from './icons.js'

const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.heic,.pdf,.txt,.log,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.eml,.msg'

export function formatSize(bytes) {
  if (!bytes) return '0 kB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

function fileIcon(name) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase()
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic'].includes(ext)) return FileImage
  if (ext === 'pdf') return FileText
  if (['xls', 'xlsx', 'csv'].includes(ext)) return FileSpreadsheet
  if (ext === 'zip') return FileArchive
  if (['eml', 'msg'].includes(ext)) return Mail
  return Paperclip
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
    const result = await uploadAttachment(ticketId, file)
    if (result.ok) setUploads(list => list.filter(u => u.key !== key))
    else setUpload(key, { state: 'fout', message: result.error })
    return result.ok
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
    <section className="bg-white rounded-xl shadow p-4">
      <h3 className="text-[15px] font-semibold mb-3">Bijlagen ({attachments.length})</h3>

      {error && <p role="alert" className="bg-red-100 text-red-800 p-3 rounded text-sm mb-3">{error}</p>}

      {attachments.length > 0 && (
        <ul className="divide-y border rounded-lg mb-4">
          {attachments.map(a => (
            <li key={a.id} className="flex items-center gap-3 p-3 text-sm">
              {(() => { const FileIcon = fileIcon(a.file_name); return <FileIcon size={18} aria-hidden="true" className="text-slate-500 shrink-0" /> })()}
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
              {u.state === 'fout' ? `${u.name}: ${u.message}` : `Uploaden: ${u.name}...`}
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
        <label className="inline-block bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">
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
