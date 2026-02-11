'use client'

import { useEffect, useState } from "react"
import { startOfMonth, endOfMonth, format } from "date-fns"
import { useSalesDashboard, useSalesForecast } from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import * as tasksApi from "@/api/tasks"
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { useUserContext } from "@/context/UserContext" // Assuming you have this context for headers
import {
    ExecutiveSummary,
    TurnoverChart,
    MyAgenda,
    TopProductsWidget
} from "@/components/modules/home/HomeWidgets"
import { Loader2 } from "lucide-react"

export default function Home() {
    const { currentUser } = useUserContext()
    const today = new Date()
    const startDate = startOfMonth(today)
    const endDate = endOfMonth(today)

    // --- Data Fetching ---

    // 1. Sales Data
    const { data: salesData, isLoading: isSalesLoading } = useSalesDashboard({
        startDate,
        endDate
    })

    // 2. Forecast Data
    const { data: forecastResponse, isLoading: isForecastLoading } = useSalesForecast()
    const forecastSummary = forecastResponse?.summary

    // 3. Inventory Data
    const { data: inventoryData, isLoading: isInventoryLoading } = useInventory(1000) // Get enough items to check alerts

    // 4. Tasks Data (Manual fetch via API due to headers requirement)
    const [tasks, setTasks] = useState<Task[]>([])
    const [events, setEvents] = useState<CalendarEvent[]>([])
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

                const [apiTasks, apiEvents] = await Promise.all([
                    tasksApi.fetchTasks(undefined, headers),
                    tasksApi.fetchEvents()
                ])

                // Convert API to Frontend types (simplified for Home)
                const convertedTasks: Task[] = apiTasks.map(t => ({
                    id: String(t.id),
                    title: t.title,
                    description: t.description,
                    status: t.status as any,
                    priority: t.priority as any,
                    startDate: t.start_date || '',
                    dueDate: t.due_date || '',
                    assignees: [], // Not needed for summary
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
            } catch (error) {
                console.error("Failed to load tasks for Home", error)
            } finally {
                setIsTasksLoading(false)
            }
        }

        fetchTasksData()
    }, [currentUser])

    // --- Loading State ---
    const isLoading = isSalesLoading || isForecastLoading || isInventoryLoading || isTasksLoading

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
        <div className="max-w-[1600px] mx-auto py-4 px-2 space-y-6">

            {/* 1. Executive Summary (KPIs) */}
            <ExecutiveSummary
                salesData={salesData}
                forecastData={forecastSummary}
                inventoryData={inventoryData}
                tasksData={tasks}
            />

            {/* 2. Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[500px]">

                {/* Left: Revenue Chart (2/3) */}
                <div className="lg:col-span-2 h-full">
                    <TurnoverChart data={salesData?.kpi_series.total_revenue || []} />
                </div>

                {/* Right: Agenda & Tasks (1/3) */}
                <div className="lg:col-span-1 h-full">
                    <MyAgenda tasks={tasks} events={events} />
                </div>
            </div>

            {/* 3. Bottom Row: Top Products & More */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[400px]">
                <div className="h-full">
                    <TopProductsWidget products={salesData?.top_products || []} />
                </div>
                {/* Placeholder for future widgets (e.g., Financial Transactions) */}
                <div className="h-full flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="text-center">
                        <p className="text-sm font-medium text-slate-400">Próximos passos...</p>
                        <p className="text-xs text-slate-400 mt-1">Widgets Financeiros e de Marketing em breve.</p>
                    </div>
                </div>
            </div>

        </div>
    )
}
