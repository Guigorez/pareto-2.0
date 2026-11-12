import type { WorkItem } from '@/features/work-management/types'
import type { FinancialPosting } from '@/types/finance'

export interface HomeNotification {
  id: number
  title: string
  message: string
  type: string
  is_read: boolean
  created_at: string
  entity_type?: string | null
  entity_id?: number | null
  url?: string | null
}

export interface HomePriority {
  id: string
  title: string
  description: string
  area: string
  label: string
  tone: 'danger' | 'warning' | 'neutral'
  owner: string
  dueDate?: string
  source: 'tasks' | 'postings' | 'notifications'
  sourceLabel: string
  updatedAt?: string
  href?: string
  action: string
  rank: number
}

export function homePeriod(now = new Date(), timeZone = 'America/Sao_Paulo') {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(value => value.type === name)?.value
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const end = new Date(`${today}T12:00:00Z`)
  end.setUTCDate(end.getUTCDate() + 6)
  return { today, monthStart: `${today.slice(0, 7)}-01`, upcomingEnd: end.toISOString().slice(0, 10) }
}

export function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function safeHomeHref(value?: string | null): string | undefined {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020]/.test(value)) return undefined
  return value
}

export function activeWork(items: WorkItem[]) {
  return items.filter(item => !item.archived_at && item.status !== 'done' && item.status !== 'canceled')
}

export function isMyWork(item: WorkItem, actorIds: string[]) {
  return Boolean((item.owner_id && actorIds.includes(item.owner_id)) || item.assignees.some(person => actorIds.includes(person.id) && person.role !== 'supervisor'))
}

function ownerName(item: WorkItem, actorIds: string[]) {
  if (item.owner_id && actorIds.includes(item.owner_id)) return 'Você'
  return item.assignees.find(person => person.id === item.owner_id)?.name
    || item.assignees.find(person => person.role === 'primary')?.name
    || (item.owner_id ? 'Responsável atribuído' : 'Sem responsável')
}

export function sortWork(items: WorkItem[]) {
  const order = { urgent: 0, high: 1, medium: 2, low: 3 }
  return [...items].sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || order[a.priority] - order[b.priority] || a.id - b.id)
}

export function upcomingPayables(postings: FinancialPosting[], today: string, end: string) {
  return postings.filter(item => item.type === 'payable' && item.status !== 'paid' && item.due_date >= today && item.due_date <= end)
}

/** Presentation ordering only: business severity and financial calculations stay in their source modules. */
export function buildHomePriorities({ tasks, postings, notifications, actorIds, today, upcomingEnd }: {
  tasks: WorkItem[]
  postings: FinancialPosting[]
  notifications: HomeNotification[]
  actorIds: string[]
  today: string
  upcomingEnd: string
}): HomePriority[] {
  const priorities: HomePriority[] = []
  const represented = new Set<string>()
  for (const item of activeWork(tasks)) {
    const overdue = Boolean(item.due_date && item.due_date < today)
    const dueToday = item.due_date === today
    const review = item.status === 'review' || item.approval_state === 'pending'
    const blocked = item.status === 'blocked' || item.status === 'waiting_third_party'
    if (!overdue && !dueToday && !review && !blocked && item.priority !== 'urgent' && item.priority !== 'high') continue
    represented.add(`task:${item.id}`)
    const label = overdue ? 'Prazo vencido' : item.priority === 'urgent' ? 'Urgente' : review ? 'Em revisão' : blocked ? 'Bloqueado' : dueToday ? 'Hoje' : 'Prioridade alta'
    priorities.push({
      id: `task:${item.id}`, title: item.title,
      description: item.blocked_reason || (item.status === 'waiting_third_party' ? `Aguardando ${item.waiting_third_party_entity || 'retorno de terceiro'}.` : item.description)
        || (review ? 'A entrega está aguardando revisão no fluxo de trabalho.' : overdue ? 'O prazo registrado venceu e a tarefa permanece aberta.' : 'Acompanhe a próxima etapa desta tarefa.'),
      label, tone: overdue || item.priority === 'urgent' ? 'danger' : 'warning',
      area: item.project || 'Trabalho', owner: ownerName(item, actorIds), dueDate: item.due_date,
      source: 'tasks', sourceLabel: `Trabalho · tarefa #${item.id}`, updatedAt: item.updated_at,
      href: `/tarefas?task_id=${item.id}`, action: review ? 'Revisar entrega' : 'Abrir tarefa',
      rank: overdue || item.priority === 'urgent' ? 0 : review || dueToday ? 1 : 2,
    })
  }
  for (const item of postings) {
    if (item.type !== 'payable' || item.status === 'paid' || !item.due_date || item.due_date > upcomingEnd) continue
    represented.add(`posting:${item.id}`)
    const overdue = item.due_date < today
    const dueToday = item.due_date === today
    const amount = finiteNumber(item.amount)
    const amountLabel = amount === null ? 'Valor não informado' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount)
    priorities.push({
      id: `posting:${item.id}`, title: item.title,
      description: `${item.beneficiary ? `${item.beneficiary} · ` : ''}${amountLabel}. ${overdue ? 'Vencimento ultrapassado, sem baixa registrada.' : 'Pagamento ainda não registrado.'}`,
      area: 'Financeiro', label: overdue ? 'Vencido' : dueToday ? 'Hoje' : 'Próximos 7 dias',
      tone: overdue ? 'danger' : dueToday ? 'warning' : 'neutral',
      owner: 'Financeiro', dueDate: item.due_date, source: 'postings', sourceLabel: `Financeiro · lançamento #${item.id}`,
      updatedAt: item.updated_at, href: `/financeiro/lancamentos?posting_id=${item.id}`, action: 'Ver compromisso', rank: overdue ? 0 : dueToday ? 1 : 3,
    })
  }
  for (const item of notifications) {
    if (item.is_read || !['warning', 'error', 'alert'].includes(item.type)) continue
    const entityKey = item.entity_type === 'task' ? `task:${item.entity_id}` : item.entity_type === 'financial_posting' || item.entity_type === 'posting' ? `posting:${item.entity_id}` : undefined
    if (entityKey && represented.has(entityKey)) continue
    if (entityKey) represented.add(entityKey)
    priorities.push({
      id: `notification:${item.id}`, title: item.title, description: item.message,
      area: 'Notificações', label: item.type === 'error' ? 'Alerta registrado' : 'Atenção', tone: item.type === 'error' ? 'danger' : 'warning',
      owner: 'Responsável não informado', source: 'notifications', sourceLabel: `Notificação #${item.id}`, updatedAt: item.created_at,
      href: safeHomeHref(item.url), action: 'Abrir origem', rank: item.type === 'error' ? 0 : 2,
    })
  }
  return priorities.sort((a, b) => a.rank - b.rank || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.id.localeCompare(b.id))
}
