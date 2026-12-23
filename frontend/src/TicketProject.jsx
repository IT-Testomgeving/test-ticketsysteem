import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { FolderKanban } from './icons.js'

// Project en fase van een ticket kiezen.
export default function TicketProject({ ticket, projects, onChanged, onOpenProject }) {
  const [phases, setPhases] = useState([])
  const [error, setError] = useState('')
  const projectId = ticket.project_id ?? null

  useEffect(() => {
    if (!projectId) { setPhases([]); return }
    let stop = false
    apiFetch(`/api/projects/${projectId}`)
      .then(r => (r.ok ? r.json() : null))
      .then(p => { if (!stop) setPhases(p?.phases || []) })
      .catch(() => {})
    return () => { stop = true }
  }, [projectId])

  async function save(project_id, phase_id) {
    try {
      const response = await apiFetch(`/api/tickets/${ticket.id}/project`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id, phase_id })
      })
      if (!response.ok) throw new Error(await readError(response, 'Project koppelen mislukt.'))
      setError('')
      onChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  const options = projects.filter(p => p.status !== 'Afgerond' || p.id === projectId)
  if (!options.length && !projectId) return null

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <FolderKanban size={14} className="text-slate-400" aria-hidden="true" />
      <select aria-label="Project" className="border rounded-md px-2 py-1 max-w-56" value={projectId ?? ''}
        onChange={e => save(e.target.value ? Number(e.target.value) : null, null)}>
        <option value="">Geen project</option>
        {options.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {projectId && phases.length > 0 && (
        <select aria-label="Fase" className="border rounded-md px-2 py-1" value={ticket.phase_id ?? ''}
          onChange={e => save(projectId, e.target.value ? Number(e.target.value) : null)}>
          <option value="">Geen fase</option>
          {phases.map(ph => <option key={ph.id} value={ph.id}>{ph.name}</option>)}
        </select>
      )}
      {projectId && <button type="button" onClick={() => onOpenProject?.(projectId)} className="text-blue-700 hover:underline cursor-pointer">Project openen</button>}
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </div>
  )
}
