import React from 'react'
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { HomeHubData } from "@/api/home"
import { DashboardResponse } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts"
import { ArrowRight, CheckCircle2 } from 'lucide-react'

interface OptionProps {
    salesData?: DashboardResponse;
    inventoryData?: InventoryItem[];
    tasks: Task[];
    events: CalendarEvent[];
    hubData: HomeHubData | null;
}

export default function OptionC({ salesData, inventoryData, tasks, events, hubData }: OptionProps) {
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

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-3xl mx-auto py-12 font-sans relative">
            
            <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />

            <div className="mb-12 relative z-10">
                <p className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-4">
                    {new Date().toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
                <h1 className="text-3xl md:text-5xl font-medium tracking-tight text-[#ededed] leading-tight">
                    Bom dia. O faturamento de ontem manteve a trajetória de crescimento, enquanto a logística operou sem interrupções.
                </h1>
            </div>

            <div className="space-y-8 text-lg text-white/70 leading-relaxed font-sans relative z-10">
                
                <p>
                    A sua equipe registrou <strong className="text-[#ededed] font-medium">{hubData?.team.sales_today || 0} vendas</strong> até o momento. 
                    O faturamento acumulado do mês já totaliza <strong className="text-[#4ade80] font-medium font-mono tracking-tighter">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis.total_revenue || 0)}</strong>. 
                    O ritmo de vendas segue a tendência histórica projetada para este período do ano.
                </p>

                {/* Inline Chart Widget */}
                <div className="my-8 p-8 bg-[#0a0a0a] border border-white/[0.08] shadow-2xl rounded-2xl">
                    <div className="h-[200px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                                <defs>
                                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#ededed" stopOpacity={0.1} />
                                        <stop offset="95%" stopColor="#ededed" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="date" hide axisLine={false} tickLine={false} />
                                <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} axisLine={false} tickLine={false} />
                                <Tooltip 
                                    contentStyle={{ 
                                        backgroundColor: '#000', 
                                        color: '#ededed', 
                                        border: '1px solid rgba(255,255,255,0.1)', 
                                        borderRadius: '8px', 
                                        fontSize: '12px',
                                        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)'
                                    }}
                                    itemStyle={{ color: '#ededed', fontFamily: 'monospace' }}
                                    labelStyle={{ color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}
                                />
                                <Area type="monotone" dataKey="value" stroke="#ededed" strokeWidth={2} fillOpacity={1} fill="url(#colorValue)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                    <p className="text-[10px] text-center text-white/40 font-mono mt-4 uppercase tracking-wider">Desempenho de Receita Diária</p>
                </div>

                <p>
                    Apesar do bom desempenho nas vendas, identificamos pontos críticos na cadeia de suprimentos. 
                    Existem <strong className="text-[#f43f5e] font-medium">{stockAlerts.length} produtos</strong> com estoque completamente zerado, o que pode impactar as conversões das campanhas de marketing em andamento.
                </p>

                {/* Inline Alerts */}
                {stockAlerts.length > 0 && (
                    <div className="my-6 pl-6 border-l border-[#f43f5e]/30 space-y-3">
                        {stockAlerts.slice(0, 3).map((item, i) => (
                            <div key={i} className="flex justify-between items-center text-sm group">
                                <span className="font-medium text-[#ededed]">{item.product_name}</span>
                                <button className="text-[#f43f5e] opacity-0 group-hover:opacity-100 transition-opacity border-b border-[#f43f5e]/30 hover:border-[#f43f5e]">Solicitar Reposição</button>
                            </div>
                        ))}
                    </div>
                )}

                <p>
                    No contexto logístico, existem <strong className="text-[#ededed] font-medium">{hubData?.team.active_imports || 0} importações ativas</strong> em trânsito no momento. 
                    A equipe foi notificada sobre os prazos de desembaraço aduaneiro.
                </p>

                <div className="mt-16 pt-8 border-t border-white/[0.08]">
                    <h3 className="text-xl font-medium tracking-tight text-[#ededed] mb-8">Suas Ações para Hoje</h3>
                    
                    <div className="space-y-3">
                        {urgentTasks.map((task, i) => (
                            <div key={i} className="flex items-center gap-4 group cursor-pointer p-3 -mx-3 rounded-lg hover:bg-white/[0.02] transition-colors border border-transparent hover:border-white/[0.05]">
                                <button className="w-5 h-5 rounded-full border border-white/20 flex items-center justify-center text-transparent hover:border-white/50 hover:text-[#ededed] transition-colors">
                                    <CheckCircle2 className="w-3 h-3" />
                                </button>
                                <span className="text-base text-white/70 group-hover:text-[#ededed] transition-colors">{task.title}</span>
                                <span className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ArrowRight className="w-4 h-4 text-white/40" />
                                </span>
                            </div>
                        ))}
                        {urgentTasks.length === 0 && (
                            <p className="text-sm text-white/40 italic">Nenhuma ação crítica pendente na sua fila.</p>
                        )}
                    </div>
                </div>

            </div>
        </div>
    )
}
