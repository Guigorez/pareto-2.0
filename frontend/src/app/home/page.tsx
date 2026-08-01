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

export default function Home() {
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
                    <p className="text-[10px] text-muted-foreground tracking-wider uppercase font-mono">Iniciando Hub</p>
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
        <div className="w-full relative font-sans text-foreground">
            {/* Ambient Background Glow (Light Mode) */}
            <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-slate-100 rounded-full blur-[120px] pointer-events-none" />

            <div className="max-w-[1600px] mx-auto relative z-10 animate-in fade-in duration-700">
                <div className="max-w-3xl mx-auto py-10 md:py-20 relative">
                    
                    <div className="text-center mb-16 relative z-10">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-4">
                            Pareto Intelligence / {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}
                        </p>
                    </div>

                    <div className="space-y-8 text-2xl md:text-3xl text-muted-foreground leading-snug font-light text-center relative z-10">
                        
                        <p>
                            O sistema operou nominalmente durante a madrugada. 
                            O faturamento diário já pode ser acompanhado em tempo real através das suas{' '}
                            <button 
                                onClick={() => toggleLens('sales')}
                                className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'sales' ? 'text-emerald-600 border-emerald-600' : 'text-foreground border-slate-300 hover:text-emerald-600 hover:border-emerald-600'}`}
                            >
                                métricas de receita
                            </button>.
                        </p>

                        {/* Expanding Lens: Sales */}
                        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'sales' ? 'max-h-[500px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                            <div className="p-6 bg-slate-50 border border-slate-200 shadow-vercel rounded-2xl text-left">
                                <div className="flex justify-between items-end mb-6">
                                    <div>
                                        <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Faturamento MTD</p>
                                        <p className="text-3xl font-medium font-mono text-emerald-600 mt-1 tabular-nums">
                                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis?.total_revenue || 0)}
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
                                                    <stop offset="5%" stopColor="#059669" stopOpacity={0.15} />
                                                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid vertical={false} stroke="rgba(0,0,0,0.05)" />
                                            <XAxis dataKey="date" hide axisLine={false} tickLine={false} />
                                            <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} axisLine={false} tickLine={false} />
                                            <Tooltip 
                                                contentStyle={{ backgroundColor: '#fff', color: '#000', border: '1px solid rgba(0,0,0,0.1)', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                                                itemStyle={{ color: '#059669', fontFamily: 'monospace' }}
                                                labelStyle={{ display: 'none' }}
                                            />
                                            <Area type="monotone" dataKey="value" stroke="#059669" strokeWidth={2} fillOpacity={1} fill="url(#colorValueLight)" />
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
                            <div className={`p-6 border shadow-vercel rounded-2xl text-left ${stockAlerts.length > 0 ? 'bg-rose-50/50 border-rose-100' : 'bg-slate-50 border-slate-200'}`}>
                                <div className="space-y-3">
                                    {stockAlerts.slice(0, 3).map((item, i) => (
                                        <div key={i} className="flex justify-between items-center text-sm group">
                                            <span className="font-medium text-foreground">{item.product_name}</span>
                                            <button className="text-rose-600 border border-rose-200 px-3 py-1 rounded-md hover:bg-rose-50 transition-colors text-xs font-mono uppercase">Repor</button>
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
                            <div className="p-6 bg-slate-50 border border-slate-200 shadow-vercel rounded-2xl text-left">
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
