import React, { useState } from 'react'
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { HomeHubData } from "@/api/home"
import { DashboardResponse } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { Activity, AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts"

interface OptionProps {
    salesData?: DashboardResponse;
    inventoryData?: InventoryItem[];
    tasks: Task[];
    events: CalendarEvent[];
    hubData: HomeHubData | null;
}

export default function OptionF({ salesData, inventoryData, tasks, hubData }: OptionProps) {
    const urgentTasks = tasks.filter(t => t.status === 'todo' || t.status === 'in_progress').slice(0, 3)
    const stockAlerts = inventoryData?.filter(i => i.quantity <= 0) || []
    
    // Mock chart data for inline display
    const chartData = salesData?.kpi_series.total_revenue || [
        { date: '2026-06-20', value: 1200 },
        { date: '2026-06-21', value: 1800 },
        { date: '2026-06-22', value: 1500 },
        { date: '2026-06-23', value: 2200 },
        { date: '2026-06-24', value: 2800 },
    ]

    const [activeLens, setActiveLens] = useState<'none' | 'sales' | 'alerts' | 'tasks'>('none')

    const toggleLens = (lens: 'sales' | 'alerts' | 'tasks') => {
        if (activeLens === lens) setActiveLens('none')
        else setActiveLens(lens)
    }

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-2xl mx-auto py-20 font-sans relative">
            
            <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />

            <div className="text-center mb-16 relative z-10">
                <p className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">
                    Pareto Intelligence / {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}
                </p>
            </div>

            <div className="space-y-8 text-2xl md:text-3xl text-white/60 leading-snug font-light text-center relative z-10">
                
                <p>
                    O sistema operou nominalmente durante a madrugada. 
                    O faturamento manteve a sua tendência de alta, registrando um acumulado que você pode inspecionar nas{' '}
                    <button 
                        onClick={() => toggleLens('sales')}
                        className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'sales' ? 'text-[#4ade80] border-[#4ade80]' : 'text-[#ededed] border-white/40 hover:text-[#4ade80] hover:border-[#4ade80]'}`}
                    >
                        métricas de receita
                    </button>.
                </p>

                {/* Expanding Lens: Sales */}
                <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'sales' ? 'max-h-[500px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                    <div className="p-6 bg-[#0a0a0a] border border-white/[0.08] shadow-2xl rounded-2xl text-left">
                        <div className="flex justify-between items-end mb-6">
                            <div>
                                <p className="text-[10px] text-white/40 font-mono uppercase tracking-widest">Faturamento MTD</p>
                                <p className="text-3xl font-medium font-mono text-[#4ade80] mt-1 tabular-nums">
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis.total_revenue || 0)}
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] text-white/40 font-mono uppercase tracking-widest">Vendas (Sessão)</p>
                                <p className="text-xl font-medium font-mono text-[#ededed] mt-1 tabular-nums">{hubData?.team.sales_today || 0}</p>
                            </div>
                        </div>
                        <div className="h-[150px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData}>
                                    <defs>
                                        <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#4ade80" stopOpacity={0.1} />
                                            <stop offset="95%" stopColor="#4ade80" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.02)" />
                                    <XAxis dataKey="date" hide axisLine={false} tickLine={false} />
                                    <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} axisLine={false} tickLine={false} />
                                    <Tooltip 
                                        contentStyle={{ backgroundColor: '#000', color: '#ededed', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                                        itemStyle={{ color: '#4ade80', fontFamily: 'monospace' }}
                                        labelStyle={{ display: 'none' }}
                                    />
                                    <Area type="monotone" dataKey="value" stroke="#4ade80" strokeWidth={2} fillOpacity={1} fill="url(#colorValue)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                <p>
                    Apesar disso, o motor de logística identificou falhas graves. Identificamos {stockAlerts.length} produtos com ruptura, gerando{' '}
                    <button 
                        onClick={() => toggleLens('alerts')}
                        className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'alerts' ? 'text-[#f43f5e] border-[#f43f5e]' : 'text-[#ededed] border-white/40 hover:text-[#f43f5e] hover:border-[#f43f5e]'}`}
                    >
                        alertas críticos de estoque
                    </button>{' '}
                    que demandam atenção.
                </p>

                {/* Expanding Lens: Alerts */}
                <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'alerts' ? 'max-h-[500px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                    <div className="p-6 bg-[#f43f5e]/[0.02] border border-[#f43f5e]/20 shadow-2xl rounded-2xl text-left">
                        <div className="space-y-3">
                            {stockAlerts.slice(0, 3).map((item, i) => (
                                <div key={i} className="flex justify-between items-center text-sm group">
                                    <span className="font-medium text-[#ededed]">{item.product_name}</span>
                                    <button className="text-[#f43f5e] border border-[#f43f5e]/30 px-3 py-1 rounded-md hover:bg-[#f43f5e]/10 transition-colors text-xs font-mono uppercase">Repor</button>
                                </div>
                            ))}
                            {stockAlerts.length === 0 && (
                                <p className="text-sm text-[#ededed]/50 italic">Nenhuma ruptura identificada.</p>
                            )}
                        </div>
                    </div>
                </div>

                <p>
                    Para organizar seu dia, separamos as pendências operacionais no seu{' '}
                    <button 
                        onClick={() => toggleLens('tasks')}
                        className={`font-medium transition-colors border-b border-dashed pb-0.5 ${activeLens === 'tasks' ? 'text-[#0070f3] border-[#0070f3]' : 'text-[#ededed] border-white/40 hover:text-[#0070f3] hover:border-[#0070f3]'}`}
                    >
                        quadro de tarefas
                    </button>.
                </p>

                {/* Expanding Lens: Tasks */}
                <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'tasks' ? 'max-h-[500px] opacity-100 mt-8' : 'max-h-0 opacity-0 m-0'}`}>
                    <div className="p-6 bg-[#0a0a0a] border border-white/[0.08] shadow-2xl rounded-2xl text-left">
                        <div className="space-y-3">
                            {urgentTasks.map((task, i) => (
                                <div key={i} className="flex items-center gap-4 group cursor-pointer p-3 -mx-3 rounded-lg hover:bg-white/[0.02] transition-colors">
                                    <button className="w-5 h-5 rounded-full border border-white/20 flex items-center justify-center text-transparent hover:border-[#0070f3] hover:text-[#0070f3] transition-colors">
                                        <CheckCircle2 className="w-3 h-3" />
                                    </button>
                                    <span className="text-base text-[#ededed]">{task.title}</span>
                                </div>
                            ))}
                            {urgentTasks.length === 0 && (
                                <p className="text-sm text-white/40 italic">Nenhuma ação pendente.</p>
                            )}
                        </div>
                    </div>
                </div>

            </div>
        </div>
    )
}
