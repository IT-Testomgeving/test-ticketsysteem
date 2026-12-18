import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

export function useTickets() {
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setTickets(await api.list())
      setError('')
    } catch {
      setError('Kan tickets niet ophalen.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  // Voert een API-actie uit, herlaadt de lijst en geeft true terug bij succes.
  const run = useCallback(
    async (action, failMessage) => {
      try {
        await action()
        await reload()
        return true
      } catch (err) {
        setError(`${failMessage} ${err.message}`.trim())
        return false
      }
    },
    [reload],
  )

  return {
    tickets,
    loading,
    error,
    clearError: () => setError(''),
    createTicket: ticket => run(() => api.create(ticket), 'Ticket aanmaken mislukt.'),
    updateTicket: (id, ticket) => run(() => api.update(id, ticket), 'Ticket wijzigen mislukt.'),
    changeStatus: (id, status) => run(() => api.setStatus(id, status), 'Status wijzigen mislukt.'),
    deleteTicket: id => run(() => api.remove(id), 'Ticket verwijderen mislukt.'),
  }
}
