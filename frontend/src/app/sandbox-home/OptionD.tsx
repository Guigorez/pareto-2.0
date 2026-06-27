import React from 'react'
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { HomeHubData } from "@/api/home"
import { DashboardResponse } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { Bot, User, ArrowRight, Activity, AlertTriangle } from 'lucide-react'

interface OptionProps {
    salesData?: DashboardResponse;
    inventoryData?: InventoryItem[];
    tasks: Task[];
    events: CalendarEvent[];
    hubData: HomeHubData | null;
}

export default function OptionD({ salesData, inventoryData, tasks, hubData }: OptionProps) {
    const stockAlerts = inventoryData?.filter(i => i.quantity <= 0) || []

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-4xl mx-auto h-[80vh] flex flex-col border border-white/[0.08] rounded-2xl bg-[#050505] shadow-2xl overflow-hidden relative">
            
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/[0.03] to-transparent pointer-events-none" />

            {/* Chat Header */}
            <div className="p-4 border-b border-white/[0.08] bg-[#0a0a0a]/80 backdrop-blur-md flex items-center justify-between z-10">
                <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-[#4ade80] shadow-[0_0_8px_rgba(74,222,128,0.5)]"></span>
                    <span className="text-sm font-medium text-[#ededed]">Pareto Intelligence</span>
                </div>
                <span className="text-[10px] text-white/40 font-mono tracking-widest uppercase">Sessão Segura</span>
            </div>

            {/* Chat Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8 z-10 scrollbar-hide">
                
                {/* User Prompt (Simulated) */}
                <div className="flex justify-end">
                    <div className="max-w-[80%] bg-[#0a0a0a] border border-white/[0.08] p-4 rounded-2xl rounded-tr-sm">
                        <p className="text-sm text-[#ededed]">Resuma o status da operação de hoje.</p>
                    </div>
                </div>

                {/* AI Response 1: Text */}
                <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-white/[0.05] border border-white/[0.1] flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4 text-[#ededed]" />
                    </div>
                    <div className="flex-1 space-y-4">
                        <div className="text-sm text-white/80 leading-relaxed max-w-2xl">
                            Bom dia! O sistema já compilou os dados operacionais da madrugada. 
                            Tivemos um excelente desempenho de receita, atingindo <span className="text-[#4ade80] font-mono">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(salesData?.kpis.total_revenue || 0)}</span> no consolidado. 
                            Abaixo, o card de performance gerado:
                        </div>
                        
                        {/* AI Attached Widget 1 */}
                        <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 max-w-sm hover:border-white/20 transition-colors">
                            <div className="flex items-center gap-2 mb-4">
                                <Activity className="w-4 h-4 text-[#4ade80]" />
                                <span className="text-[10px] text-white/40 uppercase tracking-widest font-mono">Performance de Vendas</span>
                            </div>
                            <div className="space-y-4">
                                <div className="flex justify-between items-end border-b border-white/[0.05] pb-2">
                                    <span className="text-xs text-white/50">Vendas Hoje</span>
                                    <span className="text-xl font-medium font-mono tabular-nums text-[#ededed]">{hubData?.team.sales_today || 0}</span>
                                </div>
                                <div className="flex justify-between items-end">
                                    <span className="text-xs text-white/50">Importações Ativas</span>
                                    <span className="text-xl font-medium font-mono tabular-nums text-[#ededed]">{hubData?.team.active_imports || 0}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* AI Response 2: Warning */}
                <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-[#f43f5e]/10 border border-[#f43f5e]/20 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-4 h-4 text-[#f43f5e]" />
                    </div>
                    <div className="flex-1 space-y-4">
                        <div className="text-sm text-white/80 leading-relaxed max-w-2xl">
                            Atenção: Identifiquei {stockAlerts.length} produtos com ruptura crítica de estoque (quantidade zero). 
                            Isso pode travar as campanhas em andamento. Sugiro solicitar reposição imediatamente.
                        </div>

                        {/* AI Attached Widget 2 */}
                        <div className="bg-[#0a0a0a] border border-[#f43f5e]/20 rounded-xl p-1 max-w-md">
                            {stockAlerts.slice(0, 3).map((item, i) => (
                                <div key={i} className="flex justify-between items-center p-3 hover:bg-white/[0.02] rounded-lg transition-colors">
                                    <span className="text-sm font-medium text-[#ededed]">{item.product_name}</span>
                                    <button className="text-[10px] uppercase tracking-wider text-[#f43f5e] hover:text-[#f43f5e]/70 font-medium">Repor</button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

            </div>

            {/* Chat Input */}
            <div className="p-4 bg-[#0a0a0a]/80 backdrop-blur-md border-t border-white/[0.08] z-10">
                <div className="relative max-w-3xl mx-auto">
                    <input 
                        type="text" 
                        placeholder="Faça uma pergunta sobre seus dados ou peça para criar uma tarefa..." 
                        className="w-full bg-[#050505] border border-white/[0.08] rounded-xl pl-4 pr-12 py-4 text-sm text-[#ededed] focus:outline-none focus:border-white/20 transition-colors placeholder:text-white/30"
                        readOnly
                    />
                    <button className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-white/5 rounded-md hover:bg-white/10 transition-colors">
                        <ArrowRight className="w-4 h-4 text-white/50" />
                    </button>
                </div>
                <div className="flex justify-center gap-4 mt-3">
                    <span className="text-[10px] text-white/30 border border-white/5 rounded-md px-2 py-1 cursor-pointer hover:bg-white/5">Ver agenda</span>
                    <span className="text-[10px] text-white/30 border border-white/5 rounded-md px-2 py-1 cursor-pointer hover:bg-white/5">Listar tarefas</span>
                </div>
            </div>

        </div>
    )
}
