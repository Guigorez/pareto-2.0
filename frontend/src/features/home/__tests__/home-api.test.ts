import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/services/api'
import { fetchHomeNotifications, fetchHomePayables } from '../home-api'

vi.mock('@/services/api', () => ({ default: { get: vi.fn() } }))

describe('Home: cobertura da consulta financeira', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lê todas as páginas, deduplica IDs e só depois remove os registros pagos', async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) => ({ id: index, status: index === 0 ? 'paid' : 'pending' }))
    vi.mocked(api.get).mockResolvedValueOnce({ data: firstPage }).mockResolvedValueOnce({ data: [{ id: 199, status: 'overdue' }, { id: 200, status: 'pending' }] })
    const result = await fetchHomePayables('2026-11-18')
    expect(result).toHaveLength(200)
    expect(result.find(item => item.id === 199)?.status).toBe('overdue')
    expect(api.get).toHaveBeenNthCalledWith(2, '/finance/postings', { signal: undefined, params: { type: 'payable', end_date: '2026-11-18', date_basis: 'due_date', offset: 200, limit: 200 } })
  })

  it('não apresenta consulta parcial como total quando uma página falha', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: Array.from({ length: 200 }, (_, id) => ({ id, status: 'pending' })) }).mockRejectedValueOnce(new Error('offline'))
    await expect(fetchHomePayables('2026-11-18')).rejects.toThrow('offline')
  })

  it('não transforma contratos inválidos em ausência de pendências', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: {} })
    await expect(fetchHomePayables('2026-11-18')).rejects.toThrow('Resposta de lançamentos inválida')
    vi.mocked(api.get).mockResolvedValueOnce({ data: {} })
    await expect(fetchHomeNotifications()).rejects.toThrow('Resposta de notificações inválida')
  })
})
