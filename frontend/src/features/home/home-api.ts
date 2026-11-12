import api from '@/services/api'
import type { FinancialPosting } from '@/types/finance'
import type { HomeNotification } from './home-model'

export async function fetchHomeNotifications(signal?: AbortSignal) {
  const { data } = await api.get<{ notifications: HomeNotification[] }>('/notifications', { signal })
  if (!Array.isArray(data.notifications)) throw new Error('Resposta de notificações inválida.')
  return data.notifications
}

export async function fetchHomePayables(endDate: string, signal?: AbortSignal) {
  // No status filter: the service reclassifies overdue items during a read. Paging a
  // changing status predicate would skip rows. Keep paid items until after pagination.
  const items = new Map<number, FinancialPosting>()
  const pageSize = 200
  for (let offset = 0; ; offset += pageSize) {
    const { data } = await api.get<FinancialPosting[]>('/finance/postings', {
      signal, params: { type: 'payable', end_date: endDate, date_basis: 'due_date', offset, limit: pageSize },
    })
    if (!Array.isArray(data)) throw new Error('Resposta de lançamentos inválida.')
    for (const item of data) items.set(item.id, item)
    if (data.length < pageSize) break
  }
  return [...items.values()].filter(item => item.status !== 'paid')
}
