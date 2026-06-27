import React from 'react'
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { HomeHubData } from "@/api/home"
import { DashboardResponse } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { Circle, Terminal, Bot, Zap, AlertTriangle, ArrowRight } from 'lucide-react'

interface OptionProps {
    salesData?: DashboardResponse;
    inventoryData?: InventoryItem[];
    tasks: Task[];
    events: CalendarEvent[];
    hubData: HomeHubData | null;
}

export default function OptionE({ salesData, inventoryData, tasks, hubData }: OptionProps) {
    const urgentTasks = tasks.filter(t => t.status === 'todo' || t.status === 'in_progress').slice(0, 3)
    const stockAlerts = inventoryData?.filter(i => i.quantity <= 0) || []

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-3xl mx-auto py-8">
            
            <div className="mb-10 flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-3">
                    <Terminal className="w-5 h-5 text-white/50" />
                    <h2 className="text-xl font-medium text-[#ededed] font-mono tracking-tight">System Events</h2>
                </div>
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse"></span>
                    <span className="text-[10px] text-[#4ade80] font-mono uppercase tracking-widest">LIVE</span>
                </div>
            </div>

            <div className="relative border-l border-white/[0.08] ml-4 space-y-10 pb-8">
                
                {/* Event 1: AI Briefing Generated */}
                <div className="relative pl-8 group">
                    <div className="absolute -left-[5px] top-1 w-[9px] h-[9px] rounded-full bg-[#050505] border border-[#0070f3] group-hover:bg-[#0070f3] transition-colors shadow-[0_0_8px_rgba(0,112,243,0.5)]" />
                    
                    <div className="flex items-center gap-4 mb-2">
                        <span className="text-xs font-mono text-[#0070f3]">08:00:00</span>
                        <span className="text-[10px] uppercase font-mono tracking-widest border border-[#0070f3]/30 bg-[#0070f3]/10 text-[#0070f3] px-1.5 py-0.5 rounded">SYSTEM_INIT</span>
                    </div>
                    
                    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 hover:border-white/20 transition-all">
                        <div className="flex items-center gap-2 mb-3">
                            <Bot className="w-4 h-4 text-white/50" />
                            <span className="text-sm font-medium text-[#ededed]">Daily Briefing Compiled</span>
                        </div>
                        <p className="text-sm text-white/60 font-mono leading-relaxed">
                            {`> Compilando dados da operação... [OK]\n`}
                            {`> O faturamento consolidado de ontem foi de ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis.total_revenue || 0)}.\n`}
                            {`> A performance está dentro da margem projetada (+2.4%).\n`}
                            {`> Executando varredura de pendências...`}
                        </p>
                    </div>
                </div>

                {/* Event 2: Data Snapshot */}
                <div className="relative pl-8 group">
                    <div className="absolute -left-[5px] top-1 w-[9px] h-[9px] rounded-full bg-[#050505] border border-white/20 group-hover:bg-white/50 transition-colors" />
                    
                    <div className="flex items-center gap-4 mb-2">
                        <span className="text-xs font-mono text-white/40">08:00:05</span>
                        <span className="text-[10px] uppercase font-mono tracking-widest border border-white/10 text-white/50 px-1.5 py-0.5 rounded">DATA_SNAPSHOT</span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-[#050505] border border-white/[0.08] rounded-lg p-4">
                            <span className="text-[10px] text-white/40 uppercase font-mono tracking-widest flex items-center gap-2 mb-2">
                                <Zap className="w-3 h-3 text-[#4ade80]" /> Vendas (Sessão)
                            </span>
                            <span className="text-2xl text-[#ededed] font-mono tabular-nums">{hubData?.team.sales_today || 0}</span>
                        </div>
                        <div className="bg-[#050505] border border-white/[0.08] rounded-lg p-4">
                            <span className="text-[10px] text-white/40 uppercase font-mono tracking-widest mb-2 flex items-center gap-2">
                                Importações Ativas
                            </span>
                            <span className="text-2xl text-[#ededed] font-mono tabular-nums">{hubData?.team.active_imports || 0}</span>
                        </div>
                    </div>
                </div>

                {/* Event 3: Error / Alert */}
                {stockAlerts.length > 0 && (
                    <div className="relative pl-8 group">
                        <div className="absolute -left-[5px] top-1 w-[9px] h-[9px] rounded-full bg-[#050505] border border-[#f43f5e] group-hover:bg-[#f43f5e] transition-colors shadow-[0_0_8px_rgba(244,63,94,0.5)]" />
                        
                        <div className="flex items-center gap-4 mb-2">
                            <span className="text-xs font-mono text-[#f43f5e]">08:00:12</span>
                            <span className="text-[10px] uppercase font-mono tracking-widest border border-[#f43f5e]/30 bg-[#f43f5e]/10 text-[#f43f5e] px-1.5 py-0.5 rounded">CRITICAL_WARN</span>
                        </div>
                        
                        <div className="bg-[#f43f5e]/[0.02] border border-[#f43f5e]/20 rounded-xl p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <AlertTriangle className="w-4 h-4 text-[#f43f5e]" />
                                <span className="text-sm font-medium text-[#f43f5e]">Ruptura de Estoque Detectada</span>
                            </div>
                            <div className="space-y-2">
                                {stockAlerts.slice(0, 3).map((item, i) => (
                                    <div key={i} className="flex justify-between items-center text-sm border-b border-white/[0.05] pb-2 last:border-0 last:pb-0">
                                        <span className="text-white/70">{item.product_name}</span>
                                        <button className="text-[10px] font-mono text-[#f43f5e] hover:underline uppercase">Action Required</button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Event 4: Pending Tasks Queue */}
                <div className="relative pl-8 group">
                    <div className="absolute -left-[5px] top-1 w-[9px] h-[9px] rounded-full bg-[#050505] border border-white/20 group-hover:bg-white/50 transition-colors" />
                    
                    <div className="flex items-center gap-4 mb-2">
                        <span className="text-xs font-mono text-white/40">08:00:15</span>
                        <span className="text-[10px] uppercase font-mono tracking-widest border border-white/10 text-white/50 px-1.5 py-0.5 rounded">TASK_QUEUE</span>
                    </div>
                    
                    <div className="space-y-2">
                        {urgentTasks.map((task, i) => (
                            <div key={i} className="flex justify-between items-center bg-[#0a0a0a] border border-white/[0.08] rounded-lg p-3 hover:bg-white/[0.02] transition-colors cursor-pointer group/task">
                                <span className="text-sm text-white/70 font-mono truncate max-w-[80%]">{task.title}</span>
                                <ArrowRight className="w-4 h-4 text-white/20 group-hover/task:text-[#ededed] transition-colors" />
                            </div>
                        ))}
                    </div>
                </div>

                <div className="absolute -left-[3px] bottom-0 w-1.5 h-1.5 rounded-full bg-white/20" />
            </div>

            <div className="mt-8 text-center">
                <button className="text-[10px] text-white/30 font-mono uppercase tracking-widest hover:text-white/70 transition-colors">
                    Load Historical Events...
                </button>
            </div>
        </div>
    )
}
