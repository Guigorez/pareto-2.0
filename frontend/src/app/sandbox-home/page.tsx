'use client'

import { useEffect, useState } from "react"
import { startOfMonth, endOfMonth } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import * as tasksApi from "@/api/tasks"
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { useUserContext } from "@/context/UserContext"
import { fetchHomeHub, HomeHubData } from "@/api/home"
import { Loader2 } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import OptionA from "./OptionA"
import OptionB from "./OptionB"
import OptionC from "./OptionC"
import OptionD from "./OptionD"
import OptionE from "./OptionE"
import OptionF from "./OptionF"

export default function SandboxHome() {
    const { currentUser } = useUserContext()
    const today = new Date()
    const startDate = startOfMonth(today)
    const endDate = endOfMonth(today)

    // Data Fetching
    const { data: salesData, isLoading: isSalesLoading } = useSalesDashboard({ startDate, endDate })
    const { data: inventoryData, isLoading: isInventoryLoading } = useInventory(1000)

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
    }, [currentUser?.id])

    const isLoading = isSalesLoading || isInventoryLoading || isTasksLoading

    if (isLoading) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#000000]">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="h-8 w-8 animate-spin text-white/50" />
                    <p className="text-[10px] text-white/40 tracking-wider uppercase font-mono">Iniciando Hub</p>
                </div>
            </div>
        )
    }

    const commonProps = {
        salesData,
        inventoryData,
        tasks,
        events,
        hubData
    }

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] p-4 sm:p-8 relative overflow-hidden font-sans">
            <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />

            <div className="max-w-[1600px] mx-auto relative z-10 animate-in fade-in duration-700">
                <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Hub 360°</h1>
                        <p className="text-sm text-white/50 mt-1">Explorando topologias (Vercel Visual Standard)</p>
                    </div>
                </div>

                <Tabs defaultValue="option-d" className="w-full">
                    <TabsList className="mb-8 bg-[#0a0a0a] border border-white/[0.08] p-1 rounded-xl flex-wrap h-auto gap-1">
                        <TabsTrigger value="option-a" className="rounded-lg px-4 py-2 text-sm text-white/50 data-[state=active]:text-[#ededed] data-[state=active]:bg-white/[0.05] transition-all">A: Action Feed</TabsTrigger>
                        <TabsTrigger value="option-b" className="rounded-lg px-4 py-2 text-sm text-white/50 data-[state=active]:text-[#ededed] data-[state=active]:bg-white/[0.05] transition-all">B: Tensão AI</TabsTrigger>
                        <TabsTrigger value="option-c" className="rounded-lg px-4 py-2 text-sm text-white/50 data-[state=active]:text-[#ededed] data-[state=active]:bg-white/[0.05] transition-all">C: Stream</TabsTrigger>
                        <div className="w-px h-6 bg-white/[0.08] mx-2 self-center"></div>
                        <TabsTrigger value="option-d" className="rounded-lg px-4 py-2 text-sm text-[#0070f3]/70 data-[state=active]:text-[#0070f3] data-[state=active]:bg-[#0070f3]/10 data-[state=active]:border-[#0070f3]/20 transition-all border border-transparent">D: Interface Chat</TabsTrigger>
                        <TabsTrigger value="option-e" className="rounded-lg px-4 py-2 text-sm text-[#0070f3]/70 data-[state=active]:text-[#0070f3] data-[state=active]:bg-[#0070f3]/10 data-[state=active]:border-[#0070f3]/20 transition-all border border-transparent">E: System Log</TabsTrigger>
                        <TabsTrigger value="option-f" className="rounded-lg px-4 py-2 text-sm text-[#0070f3]/70 data-[state=active]:text-[#0070f3] data-[state=active]:bg-[#0070f3]/10 data-[state=active]:border-[#0070f3]/20 transition-all border border-transparent">F: Focus Lens</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="option-a" className="mt-0 outline-none"><OptionA {...commonProps} /></TabsContent>
                    <TabsContent value="option-b" className="mt-0 outline-none"><OptionB {...commonProps} /></TabsContent>
                    <TabsContent value="option-c" className="mt-0 outline-none"><OptionC {...commonProps} /></TabsContent>
                    <TabsContent value="option-d" className="mt-0 outline-none"><OptionD {...commonProps} /></TabsContent>
                    <TabsContent value="option-e" className="mt-0 outline-none"><OptionE {...commonProps} /></TabsContent>
                    <TabsContent value="option-f" className="mt-0 outline-none"><OptionF {...commonProps} /></TabsContent>
                </Tabs>
            </div>
        </div>
    )
}
