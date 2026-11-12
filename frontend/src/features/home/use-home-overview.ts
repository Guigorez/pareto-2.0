'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUserContext } from '@/context/UserContext'
import { useRBAC } from '@/hooks/useRBAC'
import { PERMISSIONS } from '@/config/permissions'
import { useSandbox } from '@/providers/SandboxProvider'
import { fetchWorkItems } from '@/features/work-management/api'
import { completeFocus } from '@/features/work-management/my-day-api'
import type { WorkItem } from '@/features/work-management/types'
import type { DashboardResponse } from '@/types/dashboard'
import type { DREResponse } from '@/types/dre'
import api from '@/services/api'
import { fetchHomeNotifications, fetchHomePayables } from './home-api'
import { homePeriod } from './home-model'

export function useHomeOverview(now: Date) {
  const { currentUser, activeCompanySlug, isLoading } = useUserContext()
  const { hasPermission, isLoading: isAccessLoading } = useRBAC()
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  const period = homePeriod(now, currentUser?.timezone || 'America/Sao_Paulo')
  const scope = [activeCompanySlug, currentUser?.db_id || currentUser?.id, scenario]
  const ready = !isLoading && !isAccessLoading && Boolean(currentUser && activeCompanySlug)
  const access = {
    tasks: hasPermission(PERMISSIONS.PAGE_TASKS),
    sales: hasPermission(PERMISSIONS.PAGE_SALES_DASHBOARD),
    dre: hasPermission(PERMISSIONS.PAGE_FINANCE_DRE),
    postings: hasPermission(PERMISSIONS.PAGE_FINANCE_POSTINGS),
  }
  const live = scenario === 'off'
  const tasks = useQuery({
    queryKey: ['home-overview', ...scope, 'tasks'],
    enabled: ready && access.tasks,
    queryFn: async () => {
      if (scenario === 'skeleton') return new Promise<WorkItem[]>(() => {})
      if (live) return fetchWorkItems()
      return (await import('@/data/sandbox-data')).getSandboxWorkItems(scenario)
    },
    staleTime: live ? 30_000 : Infinity,
  })
  const notifications = useQuery({
    queryKey: ['home-overview', ...scope, 'notifications'],
    enabled: ready && live,
    queryFn: ({ signal }) => fetchHomeNotifications(signal), staleTime: 30_000,
  })
  const sales = useQuery({
    queryKey: ['home-overview', ...scope, 'sales', period.monthStart, period.today],
    enabled: ready && access.sales,
    queryFn: async ({ signal }) => {
      if (scenario === 'skeleton') return new Promise<DashboardResponse>(() => {})
      if (!live) return (await import('@/data/sandbox-data')).getSandboxDashboard(scenario)
      const { data } = await api.get<DashboardResponse>('/sales/dashboard', { signal, params: { start_date: period.monthStart, end_date: period.today, include_products: false } })
      return data
    }, staleTime: live ? 60_000 : Infinity,
  })
  const dre = useQuery({
    queryKey: ['home-overview', ...scope, 'dre', period.monthStart, period.today],
    enabled: ready && access.dre && live,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<DREResponse>('/finance/dre', { signal, params: { start_date: period.monthStart, end_date: period.today, taxes_mode: 'auto' } })
      return data
    }, staleTime: 60_000,
  })
  const postings = useQuery({
    queryKey: ['home-overview', ...scope, 'postings', period.upcomingEnd],
    enabled: ready && access.postings && live,
    queryFn: ({ signal }) => fetchHomePayables(period.upcomingEnd, signal), staleTime: 60_000,
  })
  const completion = useMutation({
    mutationFn: async (taskId: number) => {
      if (!live) return null
      return completeFocus(taskId, period.today)
    },
    onSuccess: (_result, taskId) => {
      // Mark only after the server accepted the workflow transition.
      queryClient.setQueryData<WorkItem[]>(['home-overview', ...scope, 'tasks'], current => current?.map(item => item.id === taskId ? { ...item, status: 'done' } : item))
      if (live) {
        for (const queryKey of [['home-overview', ...scope, 'tasks'], ['work-items'], ['my-day'], ['my-day-candidates'], ['work-supervision-queue'], ['work-activity-feed']]) {
          void queryClient.invalidateQueries({ queryKey })
        }
      }
    },
  })
  return { tasks, notifications, sales, dre, postings, access, ready, live, period, completion }
}
