import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { renderArticle } from './kb.jsx'
import { searchArticles } from './kbSearch.js'
import { formatDate } from './format.js'

const EMPTY = { title: '', body: '', category: '', tags: '' }

function Editor({ initial, categories, onSave, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])) })
  const [preview, setPreview] = useState(false)
  const set = key => e => setForm({ ...form, [key]: e.target.value })

  return (
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); onSave({ ...form, category: form.category || null }) }}>
      <input className="w-full border rounded-md px-2.5 py-1.5 text-lg font-semibold" placeholder="Titel" aria-label="Titel artikel" required maxLength={200}
        value={form.title} onChange={set('title')} />
      <div className="flex flex-wrap gap-2">
        <select className="border rounded-md px-2.5 py-1.5" aria-label="Categorie artikel" value={form.category} onChange={set('category')}>
          <option value="">Geen categorie</option>
          {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <input className="border rounded-md px-2.5 py-1.5 flex-1 min-w-48" placeholder="Trefwoorden, met komma's" aria-label="Trefwoorden" maxLength={200}
          value={form.tags} onChange={set('tags')} />
      </div>
      <div className="flex gap-2 text-sm" role="tablist">
        <button type="button" role="tab" aria-selected={!preview} onClick={() => setPreview(false)} className={`px-3 py-1 rounded-full ${!preview ? 'bg-blue-600 text-white' : 'border'}`}>Schrijven</button>
        <button type="button" role="tab" aria-selected={preview} onClick={() => setPreview(true)} className={`px-3 py-1 rounded-full ${preview ? 'bg-blue-600 text-white' : 'border'}`}>Voorbeeld</button>
      </div>
      {preview ? (
        <div className="border rounded-lg p-4 min-h-48">{renderArticle(form.body)}</div>
      ) : (
        <textarea className="w-full border rounded-md px-3 py-2 font-mono text-sm" rows={14} maxLength={20000} aria-label="Tekst artikel"
          placeholder={'# Probleem\nBeschrijf het probleem...\n\n## Oplossing\n1. Eerste stap\n2. Tweede stap\n\n```\ncommando\n```'}
          value={form.body} onChange={set('body')} />
      )}
      <p className="text-xs text-slate-500">Opmaak: # kop, - opsomming, 1. stappen, **vet**, `code`, ``` codeblok ```, links worden klikbaar.</p>
      <div className="flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">Opslaan</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

export default function KnowledgePage({ articles, categories, user, nameOf, onReload, openId, onOpened }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [mode, setMode] = useState('view') // view | edit | new
  const [message, setMessage] = useState(null)

  useEffect(() => {
    if (openId) { setSelectedId(openId); setMode('view'); onOpened?.() }
  }, [openId])

  const visible = searchArticles(articles, search, category)
  const selected = articles.find(a => a.id === selectedId) || null

  async function save(form) {
    setMessage(null)
    const isNew = mode === 'new'
    const response = await apiFetch(isNew ? '/api/kb' : `/api/kb/${selected.id}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    })
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Opslaan mislukt.') })
    const data = await response.json().catch(() => ({}))
    await onReload()
    if (isNew && data.id) setSelectedId(data.id)
    setMode('view')
    setMessage({ kind: 'ok', text: isNew ? 'Artikel toegevoegd.' : 'Artikel bijgewerkt.' })
  }

  async function remove() {
    if (!window.confirm(`Artikel "${selected.title}" verwijderen?`)) return
    const response = await apiFetch(`/api/kb/${selected.id}`, { method: 'DELETE' })
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Verwijderen mislukt.') })
    setSelectedId(null)
    await onReload()
    setMessage({ kind: 'ok', text: 'Artikel verwijderd.' })
  }

  return (
    <div className="grid lg:grid-cols-5 gap-6">
      <section className="lg:col-span-2 bg-white rounded-xl shadow p-4 h-fit">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="text-base font-semibold">Artikelen ({visible.length})</h3>
          <button type="button" onClick={() => { setMode('new'); setSelectedId(null); setMessage(null) }}
            className="bg-blue-600 text-white rounded-md px-3 py-1.5 text-sm font-bold cursor-pointer">Nieuw artikel</button>
        </div>
        <input className="w-full border rounded-md px-2.5 py-1.5 mb-2" placeholder="Zoek in titel, trefwoorden en tekst..." aria-label="Zoek in kennisbank"
          value={search} onChange={e => setSearch(e.target.value)} />
        <select className="w-full border rounded-md px-2.5 py-1.5 mb-3" aria-label="Categorie (kennisbank)" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">Alle categorieën</option>
          {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <ul className="divide-y border rounded-lg max-h-[60vh] overflow-y-auto">
          {visible.map(a => (
            <li key={a.id}>
              <button type="button" onClick={() => { setSelectedId(a.id); setMode('view') }}
                className={`w-full text-left p-3 cursor-pointer ${a.id === selectedId ? 'bg-blue-50' : 'hover:bg-slate-50'}`}>
                <span className="block font-semibold">{a.title}</span>
                <span className="block text-xs text-slate-500">{[a.category, a.tags].filter(Boolean).join(' · ') || 'Geen categorie'}</span>
              </button>
            </li>
          ))}
          {!visible.length && <li className="p-3 text-sm text-slate-500">{articles.length ? 'Niets gevonden.' : 'Nog geen artikelen.'}</li>}
        </ul>
      </section>

      <div className="lg:col-span-3 space-y-4">
        {message && (
          <p role={message.kind === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded text-sm ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>{message.text}</p>
        )}
        {mode === 'new' && (
          <section className="bg-white rounded-xl shadow p-4">
            <h3 className="text-base font-semibold mb-3">Nieuw artikel</h3>
            <Editor initial={EMPTY} categories={categories} onSave={save} onCancel={() => setMode('view')} />
          </section>
        )}
        {mode === 'edit' && selected && (
          <section className="bg-white rounded-xl shadow p-4">
            <Editor key={selected.id} initial={selected} categories={categories} onSave={save} onCancel={() => setMode('view')} />
          </section>
        )}
        {mode === 'view' && selected && (
          <article className="bg-white rounded-xl shadow p-5">
            <div className="flex flex-wrap justify-between gap-3 mb-1">
              <h2 className="text-2xl font-bold">{selected.title}</h2>
              <div className="flex gap-2 text-sm">
                <button type="button" onClick={() => setMode('edit')} className="border rounded-md px-2.5 py-1 cursor-pointer">Bewerken</button>
                {(user.role === 'beheerder' || selected.created_by === user.id) && (
                  <button type="button" onClick={remove} className="text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 cursor-pointer">Verwijderen</button>
                )}
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {[selected.category, selected.tags].filter(Boolean).join(' · ')}
              {selected.updated_at && ` · bijgewerkt ${formatDate(selected.updated_at)} door ${nameOf(selected.updated_by)}`}
            </p>
            <div className="text-slate-800">{renderArticle(selected.body)}</div>
          </article>
        )}
        {mode === 'view' && !selected && (
          <p className="bg-white rounded-xl shadow p-4 text-slate-500">Kies een artikel of schrijf een nieuw artikel.</p>
        )}
      </div>
    </div>
  )
}
