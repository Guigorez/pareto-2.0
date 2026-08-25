'use client'

import React, { useEffect, useState } from "react"
import { startOfMonth, endOfMonth } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import * as tasksApi from "@/api/tasks"
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { useUserContext } from "@/context/UserContext"
import { fetchHomeHub, HomeHubData } from "@/api/home"
import { Loader2, Activity, AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react"
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts"
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider"
import { formatCurrency } from "@/lib/utils"

export default function Home() {
    const { currentUser } = useUserContext()
    const { chartPalette } = useThemeCustomizer()
    const primaryChartColor = chartPalette?.[0] || "#059669"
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

    // Interactive State for Focus Lens
    const [activeLens, setActiveLens] = useState<'none' | 'sales' | 'alerts' | 'tasks'>('none')
    const toggleLens = (lens: 'sales' | 'alerts' | 'tasks') => {
        if (activeLens === lens) setActiveLens('none')
        else setActiveLens(lens)
    }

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
            <div className="flex h-[80vh] w-full items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    <p className="text-sm font-medium text-muted-foreground">Carregando centro de inteligência...</p>
                </div>
            </div>
        )
    }

    // Processed Data
    const urgentTasks = tasks.filter(t => t.status === 'todo' || t.status === 'in_progress').slice(0, 3)
    const stockAlerts = inventoryData?.filter(i => i.quantity <= 0) || []
    const chartData = salesData?.kpi_series?.total_revenue || [
        { date: '2026-06-20', value: 1200 },
        { date: '2026-06-21', value: 1800 },
        { date: '2026-06-22', value: 1500 },
        { date: '2026-06-23', value: 2200 },
        { date: '2026-06-24', value: 2800 },
    ]

    return (
        <div className="min-h-[85vh] flex flex-col justify-center max-w-5xl mx-auto px-4 py-8 animate-in fade-in duration-700">
            <div className="grid grid-cols-1 gap-12 items-center">
                <div className="space-y-10 max-w-3xl mx-auto w-full">
                    
                    {/* Header: Date & Status */}
                    <div className="flex flex-col items-center gap-2 border-b border-border pb-6">
                        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
                            <span>{new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(today)}</span>
                            <span>•</span>
                            <span className="flex items-center gap-1 text-emerald-600">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Sistema Operacional
                            </span>
                        </div>
                    </div>

                    <div className="space-y-8 text-2xl md:text-3xl text-muted-foreground leading-snug font-light text-center relative z-10">
                        
                        <p>
                            O sistema operou nominalmente durante a madrugada. 
                            O faturamento diário já pode ser acompanhado em tempo real através das suas{' '}
                            <button 
                                onClick={() => toggleLens('sales')}
                                className="font-medium transition-colors border-b border-dashed pb-0.5 hover:opacity-80"
                                style={{ color: primaryChartColor, borderColor: primaryChartColor }}
                            >
                                métricas de receita
                            </button>.
                        </p>

                        {/* Expanding Lens: Sales */}
                        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'sales' ? 'max-h-[500px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                            <div className="p-6 bg-card border border-border shadow-2xs rounded-xl text-left">
                                <div className="flex justify-between items-end mb-6">
                                    <div>
                                        <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Faturamento MTD</p>
                                        <p className="text-3xl font-medium font-mono mt-1 tabular-nums" style={{ color: primaryChartColor }}>
                                            {formatCurrency(salesData?.kpis?.total_revenue || 0)}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Vendas (Sessão)</p>
                                        <p className="text-xl font-medium font-mono text-foreground mt-1 tabular-nums">{hubData?.team?.sales_today || 0}</p>
                                    </div>
                                </div>
                                <div className="h-[150px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={chartData}>
                                            <defs>
                                                <linearGradient id="colorValueLight" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor={primaryChartColor} stopOpacity={0.25} />
                                                    <stop offset="95%" stopColor={primaryChartColor} stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid vertical={false} stroke="rgba(0,0,0,0.05)" />
                                            <XAxis dataKey="date" hide axisLine={false} tickLine={false} />
                                            <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} axisLine={false} tickLine={false} />
                                            <Tooltip 
                                                contentStyle={{ backgroundColor: 'var(--card)', color: 'var(--card-foreground)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                                                itemStyle={{ color: primaryChartColor, fontFamily: 'monospace' }}
                                                labelStyle={{ display: 'none' }}
                                            />
                                            <Area type="monotone" dataKey="value" stroke={primaryChartColor} strokeWidth={2} fillOpacity={1} fill="url(#colorValueLight)" />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {stockAlerts.length > 0 ? (
                            <p>
                                Apesar disso, o motor de logística identificou falhas graves. Identificamos {stockAlerts.length} produtos com ruptura, gerando{' '}
                                <button 
                                    onClick={() => toggleLens('alerts')}
                                    className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'alerts' ? 'text-rose-600 border-rose-600' : 'text-foreground border-slate-300 hover:text-rose-600 hover:border-rose-600'}`}
                                >
                                    alertas críticos de estoque
                                </button>{' '}
                                que demandam atenção.
                            </p>
                        ) : (
                            <p>
                                O motor de logística reporta operação normal. Não há rupturas registradas no momento, atestando a estabilidade nos{' '}
                                <button 
                                    onClick={() => toggleLens('alerts')}
                                    className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'alerts' ? 'text-emerald-600 border-emerald-600' : 'text-foreground border-slate-300 hover:text-emerald-600 hover:border-emerald-600'}`}
                                >
                                    níveis de estoque
                                </button>.
                            </p>
                        )}

                        {/* Expanding Lens: Alerts */}
                        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'alerts' ? 'max-h-[500px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                            <div className={`p-6 border shadow-2xs rounded-xl text-left ${stockAlerts.length > 0 ? 'bg-rose-50/50 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900/40' : 'bg-card border-border'}`}>
                                <div className="space-y-3">
                                    {stockAlerts.slice(0, 3).map((item: any, i: number) => (
                                        <div key={i} className="flex justify-between items-center text-sm group">
                                            <span className="font-medium text-foreground">{item.name || item.product_name}</span>
                                            <button className="text-rose-600 border border-rose-200 dark:border-rose-800 px-3 py-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors text-xs font-mono uppercase">Repor</button>
                                        </div>
                                    ))}
                                    {stockAlerts.length === 0 && (
                                        <p className="text-sm text-muted-foreground italic">Nenhuma ruptura identificada.</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {urgentTasks.length > 0 ? (
                            <p>
                                Para organizar seu dia, separamos as pendências operacionais urgentes no seu{' '}
                                <button 
                                    onClick={() => toggleLens('tasks')}
                                    className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'tasks' ? 'text-blue-600 border-blue-600' : 'text-foreground border-slate-300 hover:text-blue-600 hover:border-blue-600'}`}
                                >
                                    quadro de tarefas
                                </button>.
                            </p>
                        ) : (
                            <p>
                                Você não possui ações pendentes urgentes, mas pode revisar seu planejamento diário no{' '}
                                <button 
                                    onClick={() => toggleLens('tasks')}
                                    className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'tasks' ? 'text-blue-600 border-blue-600' : 'text-foreground border-slate-300 hover:text-blue-600 hover:border-blue-600'}`}
                                >
                                    quadro de tarefas
                                </button>.
                            </p>
                        )}

                        {/* Expanding Lens: Tasks */}
                        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'tasks' ? 'max-h-[500px] opacity-100 mt-8' : 'max-h-0 opacity-0 m-0'}`}>
                            <div className="p-6 bg-card border border-border shadow-2xs rounded-xl text-left">
                                <div className="space-y-3">
                                    {urgentTasks.map((task, i) => (
                                        <div key={i} className="flex items-center gap-4 group cursor-pointer p-3 -mx-3 rounded-lg hover:bg-background transition-colors border border-transparent hover:border-slate-200">
                                            <button className="w-5 h-5 rounded-full border border-slate-300 flex items-center justify-center text-transparent hover:border-blue-600 hover:text-blue-600 transition-colors">
                                                <CheckCircle2 className="w-3 h-3" />
                                            </button>
                                            <span className="text-base text-secondary-foreground group-hover:text-foreground">{task.title}</span>
                                        </div>
                                    ))}
                                    {urgentTasks.length === 0 && (
                                        <p className="text-sm text-muted-foreground italic">Nenhuma ação pendente.</p>
                                    )}
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </div>
    )
}
