'use client'

import { useEffect, useState } from "react"
import { startOfMonth, endOfMonth, format } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import * as tasksApi from "@/api/tasks"
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { useUserContext } from "@/context/UserContext"
import {
  ExecutiveSummary,
  TurnoverChart,
  MyAgenda,
  TopProductsWidget
} from "@/components/modules/home/HomeWidgets"
import { MorningBriefing } from "@/components/modules/home/MorningBriefing"
import { MyDay } from "@/components/modules/home/MyDay"
import { TeamPulse } from "@/components/modules/home/TeamPulse"
import { fetchHomeHub, HomeHubData } from "@/api/home"
import { Loader2 } from "lucide-react"

export default function Home() {
  const { currentUser } = useUserContext()
  const today = new Date()
  const startDate = startOfMonth(today)
  const endDate = endOfMonth(today)
  
  const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === 'true';

  // --- Data Fetching ---

  // 1. Sales Data
  const { data: salesData, isLoading: isSalesLoading } = useSalesDashboard({
    startDate,
    endDate
  })

  // 2. Inventory Data
  const { data: inventoryData, isLoading: isInventoryLoading } = useInventory(1000)

  // 4. Tasks Data & Hub Data
  const [tasks, setTasks] = useState<Task[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [hubData, setHubData] = useState<HomeHubData | null>(null)
  const [isTasksLoading, setIsTasksLoading] = useState(true)

  useEffect(() => {
    const fetchTasksData = async () => {
      if (!currentUser?.id) return

      try {
        const headers = {
          'X-User-Id': currentUser.id,
          'X-Team-Id': (currentUser.teams?.[0] || 'team_default'),
          'X-User-Role': currentUser.role || 'user',
          'X-User-Teams': (currentUser.teams || []).join(',')
        }

        const [apiTasks, apiEvents, hubRes] = await Promise.all([
          tasksApi.fetchTasks(undefined, headers),
          tasksApi.fetchEvents(),
          fetchHomeHub()
        ])

        const convertedTasks: Task[] = apiTasks.map(t => ({
          id: String(t.id),
          title: t.title,
          description: t.description,
          status: t.status as any,
          priority: t.priority as any,
          startDate: t.start_date || '',
          dueDate: t.due_date || '',
          assignees: [],
          tags: [],
          project: t.project,
          visibilityScope: t.visibility_scope as any,
          ownerId: t.owner_id,
          teamId: t.team_id,
          subtasks: []
        }))

        const convertedEvents: CalendarEvent[] = apiEvents.map(e => ({
          id: String(e.id),
          title: e.title,
          description: e.description,
          startDate: e.start_date,
          endDate: e.end_date,
          type: e.event_type as any,
          color: e.color
        }))

        setTasks(convertedTasks)
        setEvents(convertedEvents)
        setHubData(hubRes)
      } catch (error) {
        console.error("Failed to load tasks for Home", error)
      } finally {
        setIsTasksLoading(false)
      }
    }

    fetchTasksData()
  }, [currentUser])

  // --- Loading State ---
  const isLoading = isSalesLoading || isInventoryLoading || isTasksLoading

  if (isLoading) {
    return (
      <div className="flex h-[80vh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
          <p className="text-sm text-slate-500">Carregando seus dados...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-[1600px] mx-auto py-6 px-4 space-y-10">

      {/* =============== CAMADA 1: INDIVIDUAL =============== */}
      <section className="space-y-4">
        <div className="flex items-center gap-3 mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Visão Individual</h2>
          <span className="text-xs font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full border border-slate-200 dark:border-slate-700">Meu Dia</span>
        </div>

        <MyDay data={hubData?.my_day} />

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className={IS_BETA ? "xl:col-span-3" : "xl:col-span-2"}>
            <MorningBriefing />
          </div>
          {!IS_BETA && (
            <div className="xl:col-span-1 h-[400px]">
              <MyAgenda tasks={tasks} events={events} />
            </div>
          )}
        </div>
      </section>

      {/* =============== CAMADA 2: EQUIPE =============== */}
      <section className="space-y-4">
        <div className="flex items-center gap-3 mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Visão da Equipe</h2>
          <span className="text-xs font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full border border-slate-200 dark:border-slate-700">Contexto Coletivo</span>
        </div>

        <TeamPulse data={hubData?.team} />
      </section>

      {/* =============== CAMADA 3: GERAL =============== */}
      <section className="space-y-4 pb-12">
        <div className="flex items-center gap-3 mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Visão Geral</h2>
          <span className="text-xs font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full border border-slate-200 dark:border-slate-700">Empresa 360°</span>
        </div>

        <ExecutiveSummary
          salesData={salesData}
          inventoryData={inventoryData}
          tasksData={tasks}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[400px]">
          <div className="lg:col-span-2 h-full">
            <TurnoverChart data={salesData?.kpi_series.total_revenue || []} />
          </div>
          <div className="lg:col-span-1 h-full">
            <TopProductsWidget products={salesData?.top_products || []} />
          </div>
        </div>
      </section>

    </div>
  )
}
