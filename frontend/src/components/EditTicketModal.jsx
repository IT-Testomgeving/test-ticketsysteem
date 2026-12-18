import { useEffect } from 'react'
import TicketForm from './TicketForm'

export default function EditTicketModal({ ticket, onSave, onClose }) {
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4 backdrop-blur-sm"
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-ticket-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <h2 id="edit-ticket-title" className="mb-5 text-2xl font-bold">
          Ticket #{ticket.id} bewerken
        </h2>
        <TicketForm
          initial={{ title: ticket.title, description: ticket.description ?? '', priority: ticket.priority }}
          submitLabel="Wijzigingen opslaan"
          onSubmit={values => onSave(ticket.id, values)}
          onCancel={onClose}
        />
      </section>
    </div>
  )
}
