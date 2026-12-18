import { useCallback, useState } from 'react'
import EditTicketModal from './components/EditTicketModal'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import StatCards from './components/StatCards'
import TicketForm from './components/TicketForm'
import TicketList from './components/TicketList'
import { Card } from './components/ui'
import { useTickets } from './hooks/useTickets'
import { PAGES } from './lib/constants'

export default function App() {
  const { tickets, loading, error, clearError, createTicket, updateTicket, changeStatus, deleteTicket } =
    useTickets()
  const [page, setPage] = useState('dashboard')
  const [filter, setFilter] = useState('Alle')
  const [editing, setEditing] = useState(null)

  const closeEditor = useCallback(() => setEditing(null), [])

  async function handleCreate(values) {
    const ok = await createTicket(values)
    if (ok && page === 'nieuw') setPage('tickets')
    return ok
  }

  async function handleSave(id, values) {
    const ok = await updateTicket(id, values)
    if (ok) closeEditor()
    return ok
  }

  function handleDelete(id) {
    if (window.confirm(`Ticket #${id} verwijderen?`)) deleteTicket(id)
  }

  const showForm = page === 'dashboard' || page === 'nieuw'
  const showList = page === 'dashboard' || page === 'tickets'

  return (
    <div className="min-h-screen">
      <Sidebar page={page} onNavigate={setPage} />

      <div className="md:ml-60">
        <Header title={PAGES.find(p => p.id === page)?.label} />

        <main className="mx-auto max-w-7xl space-y-6 p-6">
          {error && (
            <div role="alert" className="flex items-start justify-between gap-4 rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
              <span>{error}</span>
              <button type="button" onClick={clearError} className="font-semibold hover:underline">
                Sluiten
              </button>
            </div>
          )}

          {page === 'dashboard' && <StatCards tickets={tickets} filter={filter} onFilter={setFilter} />}

          <div className={`grid gap-6 ${showForm && showList ? 'lg:grid-cols-3' : ''}`}>
            {showForm && (
              <Card className={page === 'nieuw' ? 'max-w-2xl' : 'self-start'}>
                <h3 className="mb-5 text-xl font-bold">Nieuw ticket</h3>
                <TicketForm submitLabel="Ticket aanmaken" onSubmit={handleCreate} resetOnSuccess />
              </Card>
            )}

            {showList && (
              <TicketList
                tickets={tickets}
                loading={loading}
                className={showForm ? 'lg:col-span-2' : ''}
                filter={filter}
                onFilter={setFilter}
                onStatusChange={changeStatus}
                onEdit={setEditing}
                onDelete={handleDelete}
              />
            )}
          </div>
        </main>
      </div>

      {editing && <EditTicketModal ticket={editing} onSave={handleSave} onClose={closeEditor} />}
    </div>
  )
}
