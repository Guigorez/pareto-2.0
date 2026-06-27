import React from 'react'
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { HomeHubData } from "@/api/home"
import { DashboardResponse } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { CheckSquare, AlertTriangle, MessageSquare, ArrowRight, Activity, Box, DollarSign, Clock } from 'lucide-react'

interface OptionProps {
    salesData?: DashboardResponse;
    inventoryData?: InventoryItem[];
    tasks: Task[];
    events: CalendarEvent[];
    hubData: HomeHubData | null;
}

export default function OptionA({ salesData, inventoryData, tasks, events, hubData }: OptionProps) {
    const urgentTasks = tasks.filter(t => t.status === 'todo' || t.status === 'in_progress').slice(0, 5)
    const mentions = hubData?.my_day?.recent_mentions || []
    const stockAlerts = inventoryData?.filter(i => i.quantity <= 0) || []

    return (
        <div className="flex flex-col lg:flex-row gap-6">
            {/* Left Column: Action Feed (70%) */}
            <div className="flex-1 space-y-6">
                <div className="pb-4 border-b border-white/[0.08]">
                    <h2 className="text-xl font-medium tracking-tight text-[#ededed]">Action Feed</h2>
                    <p className="text-white/40 text-[10px] uppercase tracking-wider mt-1">Timeline operacional imediata</p>
                </div>

                <div className="space-y-3">
                    {/* Mentions Block */}
                    {mentions.map((m, i) => (
                        <div key={`m-${i}`} className="flex gap-4 p-4 bg-[#0a0a0a] border border-white/[0.08] rounded-xl hover:bg-white/[0.02] hover:border-white/20 transition-all cursor-pointer group shadow-xl">
                            <div className="mt-1">
                                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.03] text-[#0070f3] border border-white/[0.05]">
                                    <MessageSquare className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-sm font-medium text-[#ededed]">{m.author}</span>
                                    <span className="text-[10px] text-white/40 font-mono tracking-widest">{m.created_at ? new Date(m.created_at).toLocaleTimeString() : 'Recent'}</span>
                                </div>
                                <p className="text-sm text-white/60 italic leading-relaxed">"{m.content}"</p>
                            </div>
                            <div>
                                <button className="border border-white/10 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-[10px] uppercase tracking-wider flex items-center gap-1 opacity-0 group-hover:opacity-100">
                                    Responder <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    ))}

                    {/* Stock Alerts Block */}
                    {stockAlerts.slice(0, 3).map((item, i) => (
                        <div key={`s-${i}`} className="flex gap-4 p-4 bg-[#0a0a0a] border border-white/[0.08] rounded-xl hover:bg-white/[0.02] hover:border-white/20 transition-all cursor-pointer group shadow-xl">
                            <div className="mt-1">
                                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.03] text-[#f5a623] border border-white/[0.05]">
                                    <AlertTriangle className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-sm font-medium text-[#ededed]">Alerta de Estoque</span>
                                    <span className="text-[10px] text-[#f5a623] font-mono border border-[#f5a623]/30 bg-[#f5a623]/10 px-1.5 py-0.5 rounded uppercase">ZERADO</span>
                                </div>
                                <p className="text-sm text-white/60">{item.product_name} sofreu ruptura de estoque.</p>
                            </div>
                            <div>
                                <button className="border border-white/10 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-[10px] uppercase tracking-wider flex items-center gap-1 opacity-0 group-hover:opacity-100">
                                    Solicitar <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    ))}

                    {/* Tasks Block */}
                    {urgentTasks.map((task, i) => (
                        <div key={`t-${i}`} className="flex gap-4 p-4 bg-[#0a0a0a] border border-white/[0.08] rounded-xl hover:bg-white/[0.02] hover:border-white/20 transition-all cursor-pointer group shadow-xl">
                            <div className="mt-1">
                                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.03] text-white/70 border border-white/[0.05]">
                                    <CheckSquare className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-sm font-medium text-[#ededed] truncate">{task.title}</span>
                                    {task.priority === 'high' && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#f43f5e] shadow-[0_0_8px_rgba(244,63,94,0.8)]"></span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-white/40 font-mono tracking-wider">
                                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'Sem prazo'}</span>
                                    <span className="px-1.5 py-0.5 border border-white/10 rounded">{task.project || 'GERAL'}</span>
                                </div>
                            </div>
                            <div>
                                <button className="border border-white/10 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-[10px] uppercase tracking-wider flex items-center gap-1 opacity-0 group-hover:opacity-100">
                                    Concluir <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Right Column: System Status (30%) */}
            <div className="w-full lg:w-80 shrink-0 space-y-6">
                <div className="pb-4 border-b border-white/[0.08]">
                    <h2 className="text-xl font-medium tracking-tight text-[#ededed]">System Status</h2>
                    <p className="text-white/40 text-[10px] uppercase tracking-wider mt-1">Métricas ao Vivo</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="p-5 bg-[#0a0a0a] border border-white/[0.08] rounded-2xl shadow-xl flex flex-col justify-between hover:border-white/20 transition-colors">
                        <Activity className="w-4 h-4 text-[#4ade80] mb-4" />
                        <div>
                            <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Vendas Hoje</p>
                            <p className="text-3xl font-medium font-mono tabular-nums text-[#ededed]">{hubData?.team.sales_today || 0}</p>
                        </div>
                    </div>
                    
                    <div className="p-5 bg-[#0a0a0a] border border-white/[0.08] rounded-2xl shadow-xl flex flex-col justify-between hover:border-white/20 transition-colors">
                        <Box className="w-4 h-4 text-[#0070f3] mb-4" />
                        <div>
                            <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Importações</p>
                            <p className="text-3xl font-medium font-mono tabular-nums text-[#ededed]">{hubData?.team.active_imports || 0}</p>
                        </div>
                    </div>

                    <div className="p-5 bg-[#0a0a0a] border border-white/[0.08] rounded-2xl shadow-xl col-span-2 relative overflow-hidden hover:border-white/20 transition-colors">
                        <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[50px] opacity-10 pointer-events-none bg-[#4ade80]" />
                        <DollarSign className="w-4 h-4 text-white/50 mb-4 relative z-10" />
                        <div className="relative z-10">
                            <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Faturamento (Mês)</p>
                            <p className="text-4xl font-medium font-mono tabular-nums text-[#ededed] tracking-tighter">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis.total_revenue || 0)}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="mt-8 pt-6 border-t border-white/[0.08]">
                    <h3 className="text-white/40 text-[10px] uppercase tracking-wider mb-4 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0070f3] animate-pulse"></span>
                        Último Briefing da IA
                    </h3>
                    <div className="p-4 text-sm text-white/60 bg-[#050505] border border-white/[0.08] rounded-xl italic leading-relaxed">
                        "O sistema está operando nominalmente. A receita mantém a trajetória ascendente. Observe os alertas críticos de estoque reportados acima."
                    </div>
                </div>
            </div>
        </div>
    )
}
