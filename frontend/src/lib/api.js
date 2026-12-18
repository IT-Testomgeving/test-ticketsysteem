async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
  })

  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error || `Fout ${response.status}`)
  return data
}

export const api = {
  list: () => request('/tickets'),
  create: ticket => request('/tickets', { method: 'POST', body: JSON.stringify(ticket) }),
  update: (id, ticket) => request(`/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(ticket) }),
  setStatus: (id, status) =>
    request(`/tickets/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  remove: id => request(`/tickets/${id}`, { method: 'DELETE' }),
}
