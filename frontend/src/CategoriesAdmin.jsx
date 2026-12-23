import { useState } from 'react'
import { apiFetch, readError } from './auth.js'

export default function CategoriesAdmin({ categories, onReload }) {
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(null)
  const [editName, setEditName] = useState('')
  const [message, setMessage] = useState(null)

  async function request(url, method, body, success) {
    setMessage(null)
    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      if (!response.ok) {
        setMessage({ kind: 'error', text: await readError(response, 'Opslaan mislukt.') })
        return false
      }
      setMessage({ kind: 'ok', text: success })
      await onReload()
      return true
    } catch {
      setMessage({ kind: 'error', text: 'Opslaan mislukt.' })
      return false
    }
  }

  async function add(e) {
    e.preventDefault()
    if (await request('/api/categories', 'POST', { name }, `Categorie "${name.trim()}" toegevoegd.`)) {
      setName('')
    }
  }

  async function rename(e, category) {
    e.preventDefault()
    if (await request(`/api/categories/${category.id}`, 'PATCH', { name: editName },
      `"${category.name}" heet nu "${editName.trim()}".`)) {
      setEditing(null)
    }
  }

  return (
    <section className="bg-white rounded-xl shadow p-5">
      <h3 className="text-base font-semibold mb-1">Categorieën</h3>
      <p className="text-sm text-slate-500 mb-5">
        Geldt voor iedereen. Uitgeschakelde categorieën blijven zichtbaar bij bestaande tickets,
        maar kunnen niet meer gekozen worden.
      </p>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded mb-4 text-sm ${
            message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
          }`}
        >
          {message.text}
        </p>
      )}

      <ul className="divide-y border rounded-lg mb-5">
        {categories.map(category => (
          <li key={category.id} className="flex flex-wrap items-center gap-3 p-3">
            {editing === category.id ? (
              <form onSubmit={e => rename(e, category)} className="flex flex-1 gap-2">
                <input
                  className="flex-1 border rounded-md px-2.5 py-1.5"
                  aria-label={`Nieuwe naam voor ${category.name}`}
                  maxLength={50}
                  required
                  autoFocus
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                />
                <button className="bg-blue-600 text-white rounded-lg px-3 font-semibold cursor-pointer">Opslaan</button>
                <button type="button" onClick={() => setEditing(null)} className="border rounded-lg px-3 cursor-pointer">
                  Annuleren
                </button>
              </form>
            ) : (
              <>
                <span className={`flex-1 font-medium ${category.active ? '' : 'text-slate-400 line-through'}`}>
                  {category.name}
                </span>
                <button
                  type="button"
                  onClick={() => { setEditing(category.id); setEditName(category.name) }}
                  className="text-sm border rounded-md px-2.5 py-1 cursor-pointer"
                >
                  Hernoemen
                </button>
                <button
                  type="button"
                  onClick={() => request(`/api/categories/${category.id}`, 'PATCH', { active: !category.active },
                    category.active ? `"${category.name}" is uitgeschakeld.` : `"${category.name}" is weer beschikbaar.`)}
                  className={`text-sm rounded-md px-2.5 py-1 cursor-pointer ${
                    category.active ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'
                  }`}
                >
                  {category.active ? 'Uitschakelen' : 'Inschakelen'}
                </button>
              </>
            )}
          </li>
        ))}
        {categories.length === 0 && <li className="p-3 text-slate-500">Nog geen categorieën.</li>}
      </ul>

      <form onSubmit={add} className="flex gap-2">
        <input
          className="flex-1 border rounded-md px-3 py-2"
          placeholder="Nieuwe categorie"
          aria-label="Nieuwe categorie"
          maxLength={50}
          required
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <button className="bg-blue-600 text-white rounded-lg px-5 font-bold cursor-pointer">Toevoegen</button>
      </form>
    </section>
  )
}
