import { useState } from 'react'
import { apiFetch, readError } from './auth.js'

const EMPTY = { ticket: { name: '', title: '', body: '', priority: '', category: '', checklist: '' }, notitie: { name: '', body: '' } }

function TemplateForm({ type, initial, categories, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY[type], ...initial })
  const set = key => e => setForm({ ...form, [key]: e.target.value })
  return (
    <form
      aria-label={type === 'ticket' ? 'Ticketsjabloon' : 'Vaste tekst'}
      onSubmit={e => { e.preventDefault(); onSubmit(form) }}
      className="grid gap-2 border rounded-md px-3 py-2 bg-slate-50"
    >
      <input className="border rounded-md px-2.5 py-1.5" aria-label="Naam sjabloon" placeholder="Naam *" required maxLength={80} value={form.name} onChange={set('name')} />
      {type === 'ticket' && (
        <>
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Titel ticket" placeholder="Titel van het ticket *" required maxLength={200} value={form.title} onChange={set('title')} />
          <textarea className="border rounded-md px-2.5 py-1.5" aria-label="Omschrijving ticket" placeholder="Omschrijving (optioneel)" rows={3} maxLength={5000} value={form.body} onChange={set('body')} />
          <div className="grid grid-cols-2 gap-2">
            <select className="border rounded-md px-2.5 py-1.5" aria-label="Prioriteit sjabloon" value={form.priority || ''} onChange={set('priority')}>
              <option value="">Prioriteit: standaard</option>
              {['Laag', 'Normaal', 'Hoog', 'Kritiek'].map(p => <option key={p}>{p}</option>)}
            </select>
            <select className="border rounded-md px-2.5 py-1.5" aria-label="Categorie sjabloon" value={form.category || ''} onChange={set('category')}>
              <option value="">Geen categorie</option>
              {categories.filter(c => c.active).map(c => <option key={c.id}>{c.name}</option>)}
            </select>
          </div>
          <label className="text-sm">
            <span className="font-semibold">Checklist</span> <span className="text-slate-500">(één stap per regel)</span>
            <textarea className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Checklist sjabloon" rows={4} value={form.checklist} onChange={set('checklist')} />
          </label>
        </>
      )}
      {type === 'notitie' && (
        <textarea className="border rounded-md px-2.5 py-1.5" aria-label="Tekst" placeholder="Tekst *" required rows={4} maxLength={5000} value={form.body} onChange={set('body')} />
      )}
      <div className="flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-2.5 py-1 font-semibold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-2.5 py-1 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

function toBody(type, form) {
  if (type === 'notitie') return { type, name: form.name, body: form.body }
  return {
    type, name: form.name, title: form.title, body: form.body, priority: form.priority || null, category: form.category || null,
    checklist: form.checklist.split('\n').map(s => s.trim()).filter(Boolean)
  }
}

export default function TemplatesSettings({ templates, categories, onReload }) {
  const [editing, setEditing] = useState(null) // { type, id|'new' }
  const [message, setMessage] = useState(null)

  async function save(type, form) {
    const isNew = editing.id === 'new'
    const body = toBody(type, form)
    if (!isNew) delete body.type
    const response = await apiFetch(isNew ? '/api/templates' : `/api/templates/${editing.id}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Opslaan mislukt.') })
    setMessage({ kind: 'ok', text: isNew ? `Sjabloon "${form.name.trim()}" toegevoegd.` : 'Sjabloon bijgewerkt.' })
    setEditing(null)
    onReload()
  }

  async function remove(t) {
    if (!window.confirm(`Sjabloon "${t.name}" verwijderen?`)) return
    const response = await apiFetch(`/api/templates/${t.id}`, { method: 'DELETE' })
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Verwijderen mislukt.') })
    setMessage({ kind: 'ok', text: `Sjabloon "${t.name}" verwijderd.` })
    onReload()
  }

  const section = (type, heading, help) => {
    const list = templates.filter(t => t.type === type)
    return (
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h4 className="font-bold">{heading} ({list.length})</h4>
          {!editing && (
            <button type="button" onClick={() => setEditing({ type, id: 'new' })} className="border rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">
              {type === 'ticket' ? 'Ticketsjabloon toevoegen' : 'Vaste tekst toevoegen'}
            </button>
          )}
        </div>
        <p className="text-sm text-slate-500 mb-2">{help}</p>
        {editing?.type === type && editing.id === 'new' && (
          <div className="mb-2"><TemplateForm type={type} categories={categories} submitLabel="Toevoegen" onSubmit={f => save(type, f)} onCancel={() => setEditing(null)} /></div>
        )}
        <ul className="divide-y border rounded-lg empty:hidden">
          {list.map(t => editing?.id === t.id ? (
            <li key={t.id} className="p-2">
              <TemplateForm
                type={type}
                categories={categories}
                initial={{ ...t, priority: t.priority || '', category: t.category || '', checklist: (t.checklist || []).join('\n') }}
                submitLabel="Opslaan"
                onSubmit={f => save(type, f)}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={t.id} className="p-3 flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div className="font-semibold">{t.name}</div>
                <div className="text-slate-600 truncate">
                  {type === 'ticket'
                    ? [t.title, t.priority, t.category, t.checklist?.length ? `${t.checklist.length} stappen` : null].filter(Boolean).join(' · ')
                    : t.body}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => setEditing({ type, id: t.id })} className="border rounded-md px-2.5 py-1 cursor-pointer">Bewerken</button>
                <button type="button" onClick={() => remove(t)} className="text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 cursor-pointer">Verwijderen</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <section className="bg-white rounded-xl shadow p-5 space-y-6" aria-label="Sjablonen">
      <h3 className="text-base font-semibold">Sjablonen</h3>
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={`p-3 rounded text-sm ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>{message.text}</p>
      )}
      {section('ticket', 'Ticketsjablonen', 'Vult bij een nieuw ticket titel, omschrijving, prioriteit, categorie en checklist in.')}
      {section('notitie', 'Vaste teksten', 'Met één klik in een notitie of klantcontact zetten.')}
    </section>
  )
}
