import { useId, useState } from 'react'
import { SORTS, VIEWS, EMPTY_FILTERS, activeFilterCount } from './ticketFilters.js'

const PRIORITIES = ['Kritiek', 'Hoog', 'Normaal', 'Laag']

function Select({ label, value, onChange, children }) {
  const id = useId()
  return (
    <div className="filter-field flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-slate-500">{label}</label>
      <select
        id={id}
        className="border rounded-md px-2.5 py-1.5 text-sm text-slate-800 bg-white w-full sm:w-auto sm:min-w-36"
        value={value}
        onChange={e => onChange(e.target.value)}
      >
        {children}
      </select>
    </div>
  )
}

export default function TicketToolbar({
  user,
  portal = false,
  clients = [],
  lockView,
  filters,
  onFilters,
  sort,
  onSort,
  categories,
  labels = [],
  users,
  onExport,
  exportCount
}) {
  const set = (key, value) => onFilters({ ...filters, [key]: value })
  const count = activeFilterCount(lockView ? { ...filters, view: 'alle' } : filters)
  const [open, setOpen] = useState(false)

  return (
    <div className={`ticket-toolbar ${open ? 'filters-open' : 'filters-closed'} grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end sm:gap-3 mb-5`}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="filters-toggle hidden col-span-2 items-center justify-between border rounded-md px-3 py-2 text-sm font-medium cursor-pointer">
        <span>Filters en sorteren{count ? ` (${count} actief)` : ''}</span>
        <span aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>
      {user && !lockView && (
        <Select label="Weergave" value={filters.view} onChange={v => set('view', v)}>
          {VIEWS
            .filter(([id]) => !portal || ['alle', 'aangemaakt'].includes(id))
            .map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </Select>
      )}

      <Select label="Prioriteit" value={filters.priority} onChange={v => set('priority', v)}>
        <option value="">Alle prioriteiten</option>
        {PRIORITIES.map(p => <option key={p}>{p}</option>)}
      </Select>

      {user && (
        <Select label="Klant" value={filters.client || ''} onChange={v => set('client', v)}>
          <option value="">Alle klanten</option>
          <option value="__geen__">Zonder klant</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (gearchiveerd)'}</option>)}
        </Select>
      )}

      {user && (
        <Select label="Categorie" value={filters.category} onChange={v => set('category', v)}>
          <option value="">Alle categorieën</option>
          <option value="__geen__">Zonder categorie</option>
          {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </Select>
      )}

      {user && labels.length > 0 && (
        <Select label="Label" value={filters.label || ''} onChange={v => set('label', v)}>
          <option value="">Alle labels</option>
          {labels.map(l => <option key={l} value={l}>{l}</option>)}
        </Select>
      )}

      {user && !lockView && !portal && (
        <Select label="Toegewezen aan" value={filters.assignee} onChange={v => set('assignee', v)}>
          <option value="">Iedereen</option>
          {users.filter(u => u.role !== 'medewerker').map(u => (
            <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
          ))}
        </Select>
      )}

      <Select label="Sorteren" value={sort} onChange={onSort}>
        {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Select>

      {count > 0 && (
        <button
          type="button"
          onClick={() => onFilters({ ...EMPTY_FILTERS, view: lockView ? filters.view : 'alle' })}
          className="col-span-2 sm:col-span-1 text-left text-sm text-blue-700 underline pb-2 cursor-pointer"
        >
          Filters wissen ({count})
        </button>
      )}

      <button
        type="button"
        onClick={onExport}
        disabled={!exportCount}
        className="col-span-2 sm:col-span-1 sm:ml-auto border rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
        title="Exporteert de tickets die je nu ziet, met filters"
      >
        Exporteren ({exportCount})
      </button>
    </div>
  )
}
