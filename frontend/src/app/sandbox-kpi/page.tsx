"use client"

import { cn, formatCurrency, formatNumber } from "@/lib/utils"

// --- MOCK DATA ---
const MOCK_CHANNELS = [
    { channel_name: "Mercado Livre", revenue: 4421, volume: 15, percent: 53.2 },
    { channel_name: "Shopee", revenue: 3893, volume: 12, percent: 46.8 },
]
const MOCK_TOTAL_REVENUE = 8314

const MOCK_STATES = [
    { uf: "SP", total_revenue: 2482, orders_count: 9, share_percent: 29.9 },
    { uf: "RS", total_revenue: 1854, orders_count: 4, share_percent: 22.3 },
    { uf: "SC", total_revenue: 912, orders_count: 3, share_percent: 11.0 },
    { uf: "RJ", total_revenue: 853, orders_count: 3, share_percent: 10.3 },
    { uf: "MG", total_revenue: 630, orders_count: 2, share_percent: 7.6 },
]

const getChannelColor = (name: string) => {
    const lowerName = name.toLowerCase()
    if (lowerName.includes("shopee")) return "bg-orange-500"
    if (lowerName.includes("ml") || lowerName.includes("mercado")) return "bg-yellow-400"
    return "bg-slate-300"
}

// ============================================================================
// OPÇÃO A: SaaS Compacto (Idêntico ao Ranking e KPI atuais)
// ============================================================================
function SidebarOptionA() {
    return (
        <div className="flex flex-col gap-4 w-full">
            {/* Canais - Opção A */}
            <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 p-4 flex flex-col gap-4">
                <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-white/10 pb-3">
                    <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400">
                        Market Share Real
                    </span>
                    <h3 className="text-[13px] font-black uppercase tracking-tight text-slate-900 dark:text-white leading-none">
                        Distribuição por Canal
                    </h3>
                </div>

                <div className="flex items-center justify-between pb-1">
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Faturamento Total</span>
                    <span className="text-[16px] font-black text-slate-900 dark:text-white tracking-tighter">
                        {formatCurrency(MOCK_TOTAL_REVENUE)}
                    </span>
                </div>

                <div className="flex w-full h-2 rounded-full overflow-hidden gap-[1px]">
                    {MOCK_CHANNELS.map((channel) => (
                        <div
                            key={channel.channel_name}
                            className={cn("h-full", getChannelColor(channel.channel_name))}
                            style={{ width: `${channel.percent}%` }}
                        />
                    ))}
                </div>

                <div className="flex flex-col gap-1 mt-1">
                    {MOCK_CHANNELS.map((channel) => (
                        <div key={channel.channel_name} className="flex items-center justify-between py-1.5 group cursor-default">
                            <div className="flex items-center gap-2">
                                <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", getChannelColor(channel.channel_name))} />
                                <span className="text-[11px] font-bold uppercase tracking-tight text-slate-700 dark:text-slate-300">
                                    {channel.channel_name}
                                </span>
                            </div>
                            <div className="flex items-baseline gap-2 font-mono">
                                <span className="text-[9px] text-slate-400">{channel.percent}%</span>
                                <span className="text-[12px] font-bold text-slate-900 dark:text-white">
                                    {formatCurrency(channel.revenue).split(',')[0]}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Estados - Opção A */}
            <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 p-4 flex flex-col gap-3">
                <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-white/10 pb-3">
                    <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400">
                        Top 5
                    </span>
                    <h3 className="text-[13px] font-black uppercase tracking-tight text-slate-900 dark:text-white leading-none">
                        Principais Estados
                    </h3>
                    <span className="text-[9px] text-slate-400 mt-1 uppercase">
                        Concentração Geográfica
                    </span>
                </div>

                <div className="flex flex-col">
                    {MOCK_STATES.map((state, idx) => (
                        <div 
                            key={state.uf} 
                            className="group flex items-center justify-between py-2 border-b border-dashed border-slate-200 dark:border-white/10 last:border-b-0"
                        >
                            <div className="flex items-center gap-3">
                                <span className="text-[9px] font-black text-slate-300 dark:text-slate-600 w-4">
                                    {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="flex flex-col">
                                    <span className="text-[13px] font-black uppercase text-slate-900 dark:text-white tracking-tighter leading-none">
                                        {state.uf}
                                    </span>
                                    <span className="text-[9px] font-mono text-slate-400 mt-0.5 uppercase">
                                        {formatNumber(state.orders_count)} Pedidos
                                    </span>
                                </div>
                            </div>
                            <div className="flex flex-col items-end text-right">
                                <span className="text-[13px] font-black text-slate-900 dark:text-white tracking-tighter leading-none">
                                    {formatCurrency(state.total_revenue).split(',')[0]}
                                </span>
                                <span className="text-[9px] text-slate-400 uppercase mt-0.5">
                                    {state.share_percent.toFixed(1)}% Share
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

// ============================================================================
// OPÇÃO B: Minimalista Clean (Clean Blocks)
// ============================================================================
function SidebarOptionB() {
    return (
        <div className="flex flex-col gap-6 w-full">
            {/* Canais - Opção B */}
            <div className="bg-slate-50/80 dark:bg-white/[0.02] rounded-2xl p-5 flex flex-col gap-5">
                <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-bold uppercase tracking-tight text-slate-800 dark:text-white">
                        Canais de Venda
                    </h3>
                    <div className="flex items-baseline gap-2 mt-2">
                        <span className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter">
                            {formatCurrency(MOCK_TOTAL_REVENUE)}
                        </span>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Total</span>
                    </div>
                </div>

                <div className="flex w-full h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                    {MOCK_CHANNELS.map((channel) => (
                        <div
                            key={channel.channel_name}
                            className={cn("h-full", getChannelColor(channel.channel_name))}
                            style={{ width: `${channel.percent}%` }}
                        />
                    ))}
                </div>

                <div className="flex flex-col gap-2">
                    {MOCK_CHANNELS.map((channel) => (
                        <div key={channel.channel_name} className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className={cn("w-2 h-2 rounded-sm shrink-0", getChannelColor(channel.channel_name))} />
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                    {channel.channel_name}
                                </span>
                            </div>
                            <div className="flex items-baseline gap-3">
                                <span className="text-[10px] text-slate-400 font-medium">{channel.percent}%</span>
                                <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {formatCurrency(channel.revenue).split(',')[0]}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Estados - Opção B */}
            <div className="bg-slate-50/80 dark:bg-white/[0.02] rounded-2xl p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-1 mb-2">
                    <h3 className="text-sm font-bold uppercase tracking-tight text-slate-800 dark:text-white">
                        Top Localidades
                    </h3>
                </div>

                <div className="flex flex-col gap-4">
                    {MOCK_STATES.map((state, idx) => (
                        <div key={state.uf} className="flex items-center gap-4">
                            <span className="text-[11px] font-black text-slate-300 dark:text-slate-600">
                                {idx + 1}.
                            </span>
                            <div className="flex-1 flex flex-col gap-1.5">
                                <div className="flex justify-between items-baseline leading-none">
                                    <span className="text-sm font-black text-slate-800 dark:text-white">{state.uf}</span>
                                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                                        {formatCurrency(state.total_revenue).split(',')[0]}
                                    </span>
                                </div>
                                <div className="w-full bg-slate-200 dark:bg-white/10 h-1.5 rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-emerald-500" 
                                        style={{ width: `${state.share_percent}%` }}
                                    />
                                </div>
                                <div className="flex justify-between items-center text-[9px] text-slate-400 uppercase font-medium">
                                    <span>{state.orders_count} pedidos</span>
                                    <span>{state.share_percent}% do total</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

// ============================================================================
// OPÇÃO C: Neo-Brutalist Light (Estruturado sem ser pesado)
// ============================================================================
function SidebarOptionC() {
    return (
        <div className="flex flex-col gap-6 w-full">
            {/* Canais - Opção C */}
            <div className="bg-white dark:bg-[#0a0a0a] border border-slate-300 dark:border-white/20 p-4 flex flex-col gap-4 shadow-[2px_2px_0px_0px_rgba(203,213,225,1)] dark:shadow-[2px_2px_0px_0px_rgba(255,255,255,0.1)]">
                <div className="flex flex-col gap-0 border-b border-slate-300 dark:border-white/20 pb-3">
                    <span className="text-[9px] font-mono text-slate-500 uppercase tracking-widest text-emerald-600">
                        [SHARE]
                    </span>
                    <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white mt-1">
                        Canais
                    </h3>
                </div>

                <div className="flex bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/20 p-2 justify-between items-center">
                    <span className="text-[10px] font-bold font-mono text-slate-500 uppercase">TOT(R$)</span>
                    <span className="text-lg font-black text-slate-900 dark:text-white font-mono tracking-tighter">
                        {formatCurrency(MOCK_TOTAL_REVENUE)}
                    </span>
                </div>

                <div className="flex w-full h-3 border border-slate-300 dark:border-white/20">
                    {MOCK_CHANNELS.map((channel) => (
                        <div
                            key={channel.channel_name}
                            className={cn("h-full border-r border-slate-300 dark:border-white/20 last:border-r-0", getChannelColor(channel.channel_name))}
                            style={{ width: `${channel.percent}%` }}
                        />
                    ))}
                </div>

                <div className="flex flex-col border border-slate-300 dark:border-white/20 divide-y divide-slate-300 dark:divide-white/20">
                    {MOCK_CHANNELS.map((channel) => (
                        <div key={channel.channel_name} className="flex flex-col xl:flex-row xl:items-center justify-between p-2 gap-1 bg-slate-50 dark:bg-white/[0.02]">
                            <div className="flex items-center gap-2">
                                <div className={cn("w-2 h-2 border border-slate-300 dark:border-transparent shrink-0", getChannelColor(channel.channel_name))} />
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">
                                    {channel.channel_name}
                                </span>
                            </div>
                            <div className="flex justify-between xl:justify-end items-center gap-3 font-mono w-full xl:w-auto">
                                <span className="text-[10px] font-bold text-slate-400">{channel.percent}%</span>
                                <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                                    {formatCurrency(channel.revenue).split(',')[0]}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Estados - Opção C */}
            <div className="bg-white dark:bg-[#0a0a0a] border border-slate-300 dark:border-white/20 p-4 flex flex-col gap-4 shadow-[2px_2px_0px_0px_rgba(203,213,225,1)] dark:shadow-[2px_2px_0px_0px_rgba(255,255,255,0.1)]">
                <div className="flex flex-col gap-0 border-b border-slate-300 dark:border-white/20 pb-3">
                    <span className="text-[9px] font-mono text-slate-500 uppercase tracking-widest text-emerald-600">
                        [GEO]
                    </span>
                    <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white mt-1">
                        Top Estados
                    </h3>
                </div>

                <div className="flex flex-col border border-slate-300 dark:border-white/20 divide-y divide-slate-300 dark:divide-white/20">
                    {MOCK_STATES.map((state, idx) => (
                        <div key={state.uf} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-white/[0.02]">
                            <div className="flex items-center gap-3 w-1/3">
                                <span className="text-[9px] font-black font-mono text-slate-400">
                                    {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                                    {state.uf}
                                </span>
                            </div>
                            <div className="flex items-center justify-end gap-2 font-mono w-2/3 text-right">
                                <span className="text-[10px] font-bold text-slate-900 dark:text-white min-w-[70px]">
                                    {formatCurrency(state.total_revenue).split(',')[0]}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

export default function SandboxSidebarPage() {
    return (
        <div className="min-h-screen bg-[#f4f4f0] dark:bg-[#050505] p-8 md:p-16 flex flex-col items-center gap-12">
            
            <div className="w-full max-w-5xl text-center flex flex-col items-center">
                <h1 className="text-3xl font-black uppercase tracking-tighter mb-2 border-b-4 border-slate-900 dark:border-white pb-2 w-fit">
                    Refinamento da Barra Lateral
                </h1>
                <p className="text-slate-600 dark:text-slate-400 font-mono text-sm max-w-xl text-center">
                    Buscando alinhar os blocos visuais de "Canais" e "Top Estados" com a nova identidade compacta do ranking e do KPI superior.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-7xl">
                
                {/* Coluna A */}
                <div className="flex flex-col gap-4">
                    <div className="text-center mb-2">
                        <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white">Opção A</h3>
                        <p className="text-[10px] font-mono text-slate-500">SaaS Compacto (Idêntico ao Ranking)</p>
                    </div>
                    <SidebarOptionA />
                </div>

                {/* Coluna B */}
                <div className="flex flex-col gap-4">
                    <div className="text-center mb-2">
                        <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white">Opção B</h3>
                        <p className="text-[10px] font-mono text-slate-500">Minimalista Clean (Mais respiro e sem bordas)</p>
                    </div>
                    <SidebarOptionB />
                </div>

                {/* Coluna C */}
                <div className="flex flex-col gap-4">
                    <div className="text-center mb-2">
                        <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white">Opção C</h3>
                        <p className="text-[10px] font-mono text-slate-500">Neo-Brutalist Light (Wireframe Style)</p>
                    </div>
                    <SidebarOptionC />
                </div>

            </div>
        </div>
    )
}
