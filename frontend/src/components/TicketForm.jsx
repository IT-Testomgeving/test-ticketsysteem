import { useState } from 'react'
import { PRIORITIES } from '../lib/constants'
import { Button, Field, inputClass } from './ui'

const EMPTY = { title: '', description: '', priority: 'Normaal' }

/**
 * Formulier voor zowel nieuw als bestaand ticket.
 * onSubmit krijgt { title, description, priority } en geeft true terug bij succes.
 */
export default function TicketForm({ initial = EMPTY, submitLabel, onSubmit, onCancel, resetOnSuccess = false }) {
  const [values, setValues] = useState(initial)
  const [saving, setSaving] = useState(false)

  const set = key => e => setValues(v => ({ ...v, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving || !values.title.trim()) return

    setSaving(true)
    const ok = await onSubmit({ ...values, title: values.title.trim() })
    setSaving(false)
    if (ok && resetOnSuccess) setValues(EMPTY)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Titel">
        <input
          className={`${inputClass} w-full`}
          placeholder="Bijv. printer werkt niet"
          value={values.title}
          onChange={set('title')}
          maxLength={200}
          required
        />
      </Field>

      <Field label="Omschrijving">
        <textarea
          className={`${inputClass} w-full`}
          placeholder="Beschrijf het probleem"
          rows={5}
          maxLength={5000}
          value={values.description}
          onChange={set('description')}
        />
      </Field>

      <Field label="Prioriteit">
        <select className={`${inputClass} w-full`} value={values.priority} onChange={set('priority')}>
          {PRIORITIES.map(p => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </Field>

      <div className="flex gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="secondary" className="flex-1" disabled={saving} onClick={onCancel}>
            Annuleren
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? 'Opslaan...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
