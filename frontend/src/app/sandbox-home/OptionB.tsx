import React from 'react'
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { HomeHubData } from "@/api/home"
import { DashboardResponse } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { Bot, ArrowRight, Zap, AlertCircle } from 'lucide-react'

interface OptionProps {
    salesData?: DashboardResponse;
    inventoryData?: InventoryItem[];
    tasks: Task[];
    events: CalendarEvent[];
    hubData: HomeHubData | null;
}

export default function OptionB({ salesData, inventoryData, tasks, events, hubData }: OptionProps) {
    const urgentTasks = tasks.filter(t => t.status === 'todo' || t.status === 'in_progress').slice(0, 3)

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            
            {/* Top Section: Extreme Asymmetry */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 mb-6">
                
                {/* Left: Huge Briefing Block (8 columns) */}
                <div className="xl:col-span-8 bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-8 md:p-12 relative overflow-hidden flex flex-col justify-between min-h-[400px] shadow-2xl">
                    {/* Ambient Glow for the AI Block */}
                    <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] bg-white/5 rounded-full blur-[120px] pointer-events-none" />
                    
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-8">
                            <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.05] text-[#ededed] border border-white/10">
                                <Bot className="w-4 h-4" />
                            </span>
                            <span className="text-[10px] font-mono tracking-widest text-white/40 uppercase">Pareto AI Briefing</span>
                        </div>

                        <h2 className="text-3xl md:text-5xl font-medium tracking-tight text-[#ededed] leading-[1.15] mb-6 max-w-2xl">
                            Bom dia. O faturamento ontem atingiu a marca de <span className="text-[#4ade80]">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis.total_revenue || 0)}</span>. 
                            O sistema operou nominalmente, mas temos <span className="text-[#f43f5e] underline decoration-white/20 underline-offset-8">rupturas críticas</span> em 3 produtos.
                        </h2>
                    </div>

                    <div className="flex items-center gap-4 mt-8 relative z-10">
                        <button className="border border-white/10 px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-[#ededed] text-sm font-medium flex items-center gap-2">
                            Ver Relatório Completo <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Right: Fragmented Stats (4 columns) */}
                <div className="xl:col-span-4 flex flex-col gap-6">
                    {/* Stat 1 */}
                    <div className="bg-[#050505] border border-white/[0.08] rounded-2xl p-8 flex-1 flex flex-col justify-between shadow-xl relative overflow-hidden group hover:border-white/20 transition-all">
                        <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#4ade80] rounded-full blur-[80px] opacity-[0.03] pointer-events-none group-hover:opacity-[0.06] transition-opacity" />
                        <div className="relative z-10">
                            <Zap className="w-5 h-5 text-white/40 mb-4" />
                            <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Vendas Hoje</p>
                        </div>
                        <p className="text-6xl font-medium tracking-tighter text-[#ededed] font-mono tabular-nums relative z-10">
                            {hubData?.team.sales_today || 0}
                        </p>
                    </div>

                    {/* Stat 2 */}
                    <div className="bg-[#050505] border border-white/[0.08] rounded-2xl p-8 flex-1 flex flex-col justify-between shadow-xl relative overflow-hidden group hover:border-white/20 transition-all">
                        <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#f43f5e] rounded-full blur-[80px] opacity-[0.03] pointer-events-none group-hover:opacity-[0.06] transition-opacity" />
                        <div className="relative z-10">
                            <AlertCircle className="w-5 h-5 text-[#f43f5e] mb-4" />
                            <p className="text-[10px] text-[#f43f5e]/80 uppercase tracking-widest mb-1">Alertas de Estoque</p>
                        </div>
                        <div className="flex items-end justify-between relative z-10">
                            <p className="text-6xl font-medium tracking-tighter text-[#f43f5e] font-mono tabular-nums">
                                {inventoryData?.filter(i => i.quantity <= 0).length || 0}
                            </p>
                            <span className="text-[10px] font-mono text-[#f43f5e]/50 mb-2 border border-[#f43f5e]/20 bg-[#f43f5e]/10 px-2 py-1 rounded-md">PRODUTOS ZERADOS</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Section: Minimal Tasks */}
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-8 shadow-xl">
                <div className="flex items-center justify-between mb-8">
                    <h3 className="text-lg font-medium tracking-tight text-[#ededed]">Ações Requeridas</h3>
                    <button className="text-sm font-medium text-white/50 hover:text-[#ededed] transition-colors border-b border-transparent hover:border-white/20 pb-0.5">
                        Ver Quadro Completo
                    </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {urgentTasks.map((task, i) => (
                        <div key={i} className="p-6 bg-[#050505] border border-white/[0.08] rounded-xl group cursor-pointer hover:border-white/20 hover:bg-white/[0.02] transition-all">
                            <div className="flex items-center justify-between mb-4">
                                <span className="text-[10px] font-mono tracking-widest uppercase text-white/40 border border-white/10 px-2 py-1 rounded">{task.project || 'Geral'}</span>
                                {task.priority === 'high' && <span className="w-2 h-2 rounded-full bg-[#f43f5e] shadow-[0_0_8px_rgba(244,63,94,0.8)]"></span>}
                            </div>
                            <p className="text-sm font-medium text-[#ededed] mb-6 line-clamp-2 leading-relaxed">{task.title}</p>
                            <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                                <span className="text-[11px] font-mono text-white/40">{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'Sem prazo'}</span>
                                <ArrowRight className="w-4 h-4 text-white/20 group-hover:text-[#ededed] transition-colors" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>

        </div>
    )
}
