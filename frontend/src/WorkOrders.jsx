import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { parseDuration, formatMinutes, isoDate } from './time.js'
import { buildWorkOrderPdf, workOrderFileName } from './workOrderPdf.js'
import { FileText, Download, Plus, Trash2, X } from './icons.js'

// Handtekening tekenen met muis, vinger of pen.
function SignaturePad({ onChange }) {
  const canvas = useRef(null)
  const drawing = useRef(false)
  const empty = useRef(true)

  useEffect(() => {
    const c = canvas.current
    const ratio = window.devicePixelRatio || 1
    c.width = c.offsetWidth * ratio
    c.height = c.offsetHeight * ratio
    const ctx = c.getContext('2d')
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#14213D'
  }, [])

  const point = e => {
    const r = canvas.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  function down(e) {
    e.preventDefault()
    canvas.current.setPointerCapture?.(e.pointerId)
    drawing.current = true
    const ctx = canvas.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(...point(e))
  }
  function move(e) {
    if (!drawing.current) return
    const ctx = canvas.current.getContext('2d')
    ctx.lineTo(...point(e))
    ctx.stroke()
    if (empty.current) { empty.current = false }
  }
  function up() {
    if (!drawing.current) return
    drawing.current = false
    onChange(empty.current ? null : canvas.current.toDataURL('image/png'))
  }
  function clear() {
    const c = canvas.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    empty.current = true
    onChange(null)
  }

  return (
    <div>
      <div className="relative border-2 border-dashed border-slate-300 rounded-md bg-white">
        <canvas ref={canvas} aria-label="Handtekening" role="img" className="w-full h-36 touch-none cursor-crosshair block"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
        <span className="absolute bottom-1.5 left-3 text-[11px] text-slate-400 pointer-events-none">Teken hier de handtekening</span>
      </div>
      <button type="button" onClick={clear} className="mt-1 text-xs text-slate-600 hover:underline cursor-pointer">Handtekening wissen</button>
    </div>
  )
}

async function downloadPdf(id) {
  const response = await apiFetch(`/api/work-orders/${id}`)
  if (!response.ok) throw new Error(await readError(response, 'Werkbon ophalen mislukt.'))
  const wo = await response.json()
  const doc = await buildWorkOrderPdf(wo)
  doc.save(workOrderFileName(wo))
}

function WorkOrderForm({ ticket, contactName, onSaved, onCancel }) {
  const [form, setForm] = useState({ work_date: isoDate(new Date()), performed: '', duration: '', signer_name: contactName || '', book_time: true, billable: true })
  const [materials, setMaterials] = useState([])
  const [signature, setSignature] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function submit(e) {
    e.preventDefault()
    const minutes = parseDuration(form.duration)
    if (!minutes) return setError('Vul de tijd in, bijvoorbeeld 1:30 of 45m.')
    if (!signature) return setError('Laat de klant eerst tekenen.')
    setBusy(true)
    try {
      const response = await apiFetch(`/api/tickets/${ticket.id}/work-orders`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ work_date: form.work_date, performed: form.performed, minutes, signer_name: form.signer_name, materials, signature, book_time: form.book_time, billable: form.billable })
      })
      if (!response.ok) throw new Error(await readError(response, 'Werkbon opslaan mislukt.'))
      onSaved(await response.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full border rounded-md px-2.5 py-1.5 bg-white'
  return (
    <form onSubmit={submit} aria-label="Werkbon maken" className="space-y-3 border rounded-md p-3 bg-slate-50">
      <div className="grid sm:grid-cols-3 gap-2">
        <label className="text-sm"><span className="text-slate-600">Datum</span><input type="date" required className={input} value={form.work_date} onChange={set('work_date')} /></label>
        <label className="text-sm"><span className="text-slate-600">Tijd</span><input className={input} required placeholder="bijv. 1:30" value={form.duration} onChange={set('duration')} /></label>
        <label className="text-sm"><span className="text-slate-600">Naam klant (ondertekenaar)</span><input className={input} required maxLength={120} value={form.signer_name} onChange={set('signer_name')} /></label>
      </div>
      <label className="text-sm block"><span className="text-slate-600">Uitgevoerde werkzaamheden</span>
        <textarea className={input} rows={4} required maxLength={4000} value={form.performed} onChange={set('performed')} />
      </label>
      <div className="text-sm">
        <span className="text-slate-600">Materialen</span>
        {materials.map((m, i) => (
          <div key={i} className="flex gap-2 mt-1">
            <input className={`${input} flex-1`} aria-label={`Materiaal ${i + 1}`} placeholder="Omschrijving" maxLength={200} value={m.description}
              onChange={e => setMaterials(materials.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            <input className={`${input} w-20`} aria-label={`Aantal ${i + 1}`} inputMode="decimal" value={m.quantity}
              onChange={e => setMaterials(materials.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            <button type="button" aria-label={`Materiaal ${i + 1} weghalen`} onClick={() => setMaterials(materials.filter((_, j) => j !== i))} className="px-2 text-slate-500 hover:text-red-700 cursor-pointer"><X size={14} aria-hidden="true" /></button>
          </div>
        ))}
        <button type="button" onClick={() => setMaterials([...materials, { description: '', quantity: '1' }])} className="mt-1 inline-flex items-center gap-1 text-sm text-blue-700 hover:underline cursor-pointer">
          <Plus size={13} aria-hidden="true" /> Materiaal toevoegen
        </button>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.book_time} onChange={set('book_time')} /> Tijd ook boeken op dit ticket</label>
        {form.book_time && <label className="flex items-center gap-2"><input type="checkbox" checked={form.billable} onChange={set('billable')} /> Factureerbaar</label>}
      </div>
      <SignaturePad onChange={setSignature} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-60">Ondertekend opslaan</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer bg-white">Annuleren</button>
      </div>
      <p className="text-xs text-slate-500">Na het opslaan kan de werkbon niet meer worden gewijzigd.</p>
    </form>
  )
}

export default function WorkOrders({ ticket, user, contactName, onChanged }) {
  const [items, setItems] = useState([])
  const [creating, setCreating] = useState(false)
  const [message, setMessage] = useState(null)

  const load = useCallback(async () => {
    const response = await apiFetch(`/api/tickets/${ticket.id}/work-orders`).catch(() => null)
    if (response?.ok) setItems(await response.json())
  }, [ticket.id])
  useEffect(() => { load() }, [load])

  async function pdf(id) {
    try { await downloadPdf(id) } catch (err) { setMessage({ ok: false, text: err.message }) }
  }

  async function remove(w) {
    if (!window.confirm(`Werkbon ${w.number} verwijderen? Geboekte uren blijven staan.`)) return
    const response = await apiFetch(`/api/work-orders/${w.id}`, { method: 'DELETE' })
    if (!response.ok) return setMessage({ ok: false, text: await readError(response, 'Verwijderen mislukt.') })
    setMessage({ ok: true, text: `Werkbon ${w.number} verwijderd.` })
    load()
    onChanged?.()
  }

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Werkbonnen">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="text-[15px] font-semibold">Werkbonnen ({items.length})</h3>
        {!creating && (
          <button type="button" onClick={() => { setCreating(true); setMessage(null) }} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer">
            <Plus size={13} aria-hidden="true" /> Werkbon maken
          </button>
        )}
      </div>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`text-sm mb-2 ${message.ok ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>}
      {creating && (
        <div className="mb-3">
          <WorkOrderForm ticket={ticket} contactName={contactName}
            onCancel={() => setCreating(false)}
            onSaved={w => { setCreating(false); setMessage({ ok: true, text: `Werkbon ${w.number} opgeslagen.` }); load(); onChanged?.(); pdf(w.id) }} />
        </div>
      )}
      {items.length > 0 ? (
        <ul className="divide-y border rounded-md">
          {items.map(w => (
            <li key={w.id} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div className="font-medium flex items-center gap-1.5"><FileText size={14} className="text-slate-400" aria-hidden="true" />{w.number}
                  <span className="font-normal text-slate-500">· {w.work_date.split('-').reverse().join('-')} · {formatMinutes(w.minutes)} · getekend door {w.signer_name}</span>
                </div>
                <div className="text-slate-600 truncate">{w.performed}</div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button type="button" onClick={() => pdf(w.id)} aria-label={`PDF ${w.number}`} className="inline-flex items-center gap-1 border rounded-md px-2 py-1 cursor-pointer"><Download size={13} aria-hidden="true" /> PDF</button>
                {user.role === 'beheerder' && (
                  <button type="button" onClick={() => remove(w)} aria-label={`Werkbon ${w.number} verwijderen`} className="text-red-700 rounded-md px-2 py-1 hover:bg-red-50 cursor-pointer"><Trash2 size={14} aria-hidden="true" /></button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        !creating && <p className="text-sm text-slate-500">Maak een werkbon na een bezoek; de klant tekent op je telefoon, tablet of laptop.</p>
      )}
    </section>
  )
}
