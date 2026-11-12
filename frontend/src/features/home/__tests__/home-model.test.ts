import { describe, expect, it } from 'vitest'
import type { WorkItem } from '@/features/work-management/types'
import type { FinancialPosting } from '@/types/finance'
import { activeWork, buildHomePriorities, finiteNumber, homePeriod, isMyWork, safeHomeHref, upcomingPayables, type HomeNotification } from '../home-model'

function task(overrides: Partial<WorkItem> = {}): WorkItem {
  return { id: 1, version: 1, title: 'Conferir documentos', status: 'todo', priority: 'medium', approval_state: 'not_required', visibility_scope: 'team', owner_id: 'db-matheus', tags: [], assignees: [], subtasks: [], created_at: '2026-11-10T10:00:00Z', updated_at: '2026-11-12T10:00:00Z', ...overrides }
}
function posting(overrides: Partial<FinancialPosting> = {}): FinancialPosting {
  return { id: 1, type: 'payable', title: 'Frete', due_date: '2026-11-12', amount: 849.9, status: 'pending', beneficiary: 'Transportadora', attachments: [], created_at: '2026-11-10T10:00:00Z', updated_at: '2026-11-12T10:00:00Z', ...overrides }
}
function notification(overrides: Partial<HomeNotification> = {}): HomeNotification {
  return { id: 1, title: 'Alerta', message: 'Conferir registro', type: 'warning', is_read: false, created_at: '2026-11-12T10:00:00Z', ...overrides }
}
const context = { actorIds: ['clerk-matheus', 'db-matheus'], today: '2026-11-12', upcomingEnd: '2026-11-18' }

describe('Home: prioridades com origem real', () => {
  it('exclui trabalhos encerrados e não confunde uma tarefa futura com atraso', () => {
    const tasks = [task({ id: 1, status: 'done', due_date: '2026-11-01' }), task({ id: 2, status: 'canceled' }), task({ id: 3, archived_at: '2026-11-11T10:00:00Z' }), task({ id: 4, due_date: '2026-11-20' }), task({ id: 5, due_date: '2026-11-11' })]
    const priorities = buildHomePriorities({ ...context, tasks, postings: [], notifications: [] })
    expect(priorities.map(item => item.id)).toEqual(['task:5'])
    expect(priorities[0]).toMatchObject({ label: 'Prazo vencido', owner: 'Você', href: '/tarefas?task_id=5' })
    expect(activeWork(tasks).map(item => item.id)).toEqual([4, 5])
  })

  it('traz bloqueio e revisão mesmo sem vencimento, preservando a razão registrada', () => {
    const priorities = buildHomePriorities({ ...context, tasks: [task({ id: 2, status: 'blocked', blocked_reason: 'Falta comprovante' }), task({ id: 3, status: 'review', approval_state: 'pending' })], postings: [], notifications: [] })
    expect(priorities.map(item => item.id)).toEqual(['task:3', 'task:2'])
    expect(priorities[1].description).toBe('Falta comprovante')
    expect(priorities[0].label).toBe('Em revisão')
  })

  it('mantém vencidos na atenção, exclui pagos e limita o indicador ao intervalo informado', () => {
    const postings = [posting({ id: 1, due_date: '2026-11-01' }), posting({ id: 2, amount: 0 }), posting({ id: 3, due_date: '2026-11-18' }), posting({ id: 4, due_date: '2026-11-19' }), posting({ id: 5, status: 'paid' })]
    const priorities = buildHomePriorities({ ...context, tasks: [], notifications: [], postings })
    expect(priorities.map(item => item.id)).toEqual(['posting:1', 'posting:2', 'posting:3'])
    expect(priorities[1].description).toContain('0,00')
    expect(upcomingPayables(postings, context.today, context.upcomingEnd).map(item => item.id)).toEqual([2, 3])
    expect(upcomingPayables([], context.today, context.upcomingEnd)).toEqual([])
  })

  it('deduplica alerta vinculado ao mesmo registro sem transformar lido em resolvido', () => {
    const notifications = [notification({ entity_type: 'task', entity_id: 1 }), notification({ id: 2, type: 'error' }), notification({ id: 3, is_read: true }), notification({ id: 4, type: 'success' })]
    const priorities = buildHomePriorities({ ...context, tasks: [task({ priority: 'urgent' })], postings: [], notifications })
    expect(priorities.map(item => item.id).sort()).toEqual(['notification:2', 'task:1'])
    expect(buildHomePriorities({ ...context, tasks: [task({ priority: 'urgent' })], postings: [], notifications: [notification({ is_read: true, entity_type: 'task', entity_id: 1 })] })).toHaveLength(1)
  })

  it('reconhece IDs do cadastro e da sessão, sem tratar supervisor como executor', () => {
    expect(isMyWork(task(), context.actorIds)).toBe(true)
    expect(isMyWork(task({ owner_id: 'outro', assignees: [{ id: 'clerk-matheus', name: 'Matheus', role: 'collaborator' }] }), context.actorIds)).toBe(true)
    expect(isMyWork(task({ owner_id: 'outro', assignees: [{ id: 'clerk-matheus', name: 'Matheus', role: 'supervisor' }] }), context.actorIds)).toBe(false)
  })
})

describe('Home: integridade de apresentação', () => {
  it('distingue zero de ausente e inválido', () => {
    expect(finiteNumber(0)).toBe(0)
    for (const value of [null, undefined, '', '0', NaN, Infinity]) expect(finiteNumber(value)).toBeNull()
  })
  it('usa o dia da empresa e atravessa o fim de mês no intervalo de sete dias', () => {
    expect(homePeriod(new Date('2026-12-01T01:00:00Z'))).toEqual({ today: '2026-11-30', monthStart: '2026-11-01', upcomingEnd: '2026-12-06' })
  })
  it('só permite links internos sem escapes de protocolo', () => {
    expect(safeHomeHref('/tarefas?task_id=8')).toBe('/tarefas?task_id=8')
    for (const href of ['javascript:alert(1)', 'https://example.com', '//example.com', '/\\example.com', '/\nexample.com']) expect(safeHomeHref(href)).toBeUndefined()
  })
})
