import React from "react"
import { cn } from "@/lib/utils"

const mockChannel = {
    channel: "MERCADO LIVRE",
    total_revenue: 1728.35,
    commission_amount: 278.61,
    freight_amount: 96.96,
    tax_amount: 51.85,
    logistics_amount: 79.50,
    cost: 828.63,
    ads_spend: 0,
    items_sold: 3,
}

const mockMkpConfig = {
    "MERCADO LIVRE": { commission: 16.1, freight: 5.6 }
}

const mockGlobalConfig = {
    tax_percent: 3.0,
    commission_percent: 15.0,
    ads_percent: 0,
    logistics_fixed_per_order: 2.56,
    logistics_fixed_per_item: 1.60,
    freight_percent: 0
}

const formatCurrencyRaw = (value: number) => 
    new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

function getDerivedData() {
    const channel = mockChannel
    const rawName = channel.channel.split(' ')[0].toUpperCase()
    const mkpConfig = mockMkpConfig[rawName as keyof typeof mockMkpConfig] || {}

    const commRate = mkpConfig.commission ?? mockGlobalConfig.commission_percent
    const freightRate = mkpConfig.freight ?? mockGlobalConfig.freight_percent
    const taxRate = mockGlobalConfig.tax_percent
    
    // Calcula o custo logístico baseado no pedido
    const logisticsAmount = mockGlobalConfig.logistics_fixed_per_order + (channel.items_sold * mockGlobalConfig.logistics_fixed_per_item)
    // Atualiza o channel temporariamente com o novo valor
    channel.logistics_amount = logisticsAmount
    
    const profit = channel.total_revenue - 
                   channel.commission_amount - 
                   channel.freight_amount - 
                   channel.tax_amount - 
                   channel.logistics_amount - 
                   channel.cost - 
                   channel.ads_spend

    const isProfitable = profit >= 0

    const revenue = channel.total_revenue || 1
    const totalTaxes = channel.commission_amount + channel.freight_amount + channel.tax_amount + channel.logistics_amount
    const ads = channel.ads_spend
    const cost = channel.cost
    
    const taxesPct = Math.max(0, (totalTaxes / revenue) * 100)
    const adsPct = Math.max(0, (ads / revenue) * 100)
    const costPct = Math.max(0, (cost / revenue) * 100)
    const marginPct = Math.max(1, (profit / revenue) * 100)

    return { channel, commRate, freightRate, taxRate, profit, isProfitable, taxesPct, adsPct, costPct, marginPct }
}

function OptionA() {
    const { channel, commRate, freightRate, taxRate, profit, isProfitable, taxesPct, adsPct, costPct, marginPct } = getDerivedData()

    return (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 p-6 md:p-12 w-full max-w-5xl mx-auto flex flex-col lg:flex-row gap-12">
            
            {/* Esquerda: DRE Estilo "Receipt / Ledger" Puro Brutalismo */}
            <div className="flex-1 space-y-6">
                <div>
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white pb-2 mb-4">
                        DRE Operacional
                    </h3>
                    
                    <div className="space-y-0 text-[11px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-400">
                        <div className="flex justify-between py-2 text-slate-900 dark:text-white text-[13px] font-black tracking-tight border-b border-dashed border-slate-200 dark:border-slate-800">
                            <span>Receita Bruta</span>
                            <span>{formatCurrencyRaw(channel.total_revenue)}</span>
                        </div>
                        
                        <div className="flex justify-between py-2 border-b border-dashed border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors group cursor-default">
                            <span className="flex gap-4">
                                <span className="opacity-50 group-hover:opacity-100">[-] Comissões</span>
                                <span className="text-[9px] opacity-40 font-mono mt-0.5">{commRate.toFixed(1)}%</span>
                            </span>
                            <span className="font-mono">{formatCurrencyRaw(channel.commission_amount)}</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-dashed border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors group cursor-default">
                            <span className="flex gap-4">
                                <span className="opacity-50 group-hover:opacity-100">[-] Frete</span>
                                <span className="text-[9px] opacity-40 font-mono mt-0.5">{freightRate.toFixed(1)}%</span>
                            </span>
                            <span className="font-mono">{formatCurrencyRaw(channel.freight_amount)}</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-dashed border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors group cursor-default">
                            <span className="flex gap-4">
                                <span className="opacity-50 group-hover:opacity-100">[-] Logística</span>
                                <span className="text-[9px] opacity-40 font-mono mt-0.5">R$ {(mockGlobalConfig.logistics_fixed_per_order + mockGlobalConfig.logistics_fixed_per_item).toFixed(2)}/un</span>
                            </span>
                            <span className="font-mono">{formatCurrencyRaw(channel.logistics_amount)}</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-dashed border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors group cursor-default">
                            <span className="flex gap-4">
                                <span className="opacity-50 group-hover:opacity-100">[-] Impostos</span>
                                <span className="text-[9px] opacity-40 font-mono mt-0.5">{taxRate.toFixed(2)}%</span>
                            </span>
                            <span className="font-mono">{formatCurrencyRaw(channel.tax_amount)}</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-dashed border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors group cursor-default">
                            <span className="opacity-50 group-hover:opacity-100">[-] CMV (Custo)</span>
                            <span className="font-mono">{formatCurrencyRaw(channel.cost)}</span>
                        </div>
                        <div className="flex justify-between py-2 hover:text-slate-900 dark:hover:text-white transition-colors group cursor-default">
                            <span className="opacity-50 group-hover:opacity-100">[-] Ads (Ads)</span>
                            <span className="font-mono">{formatCurrencyRaw(channel.ads_spend)}</span>
                        </div>

                        <div className="flex justify-between items-end pt-4 mt-2 border-t-2 border-slate-900 dark:border-white">
                            <span className="text-[13px] font-black tracking-tight text-slate-900 dark:text-white">Resultado Líquido</span>
                            <span className={cn(
                                "text-[18px] font-black tracking-tighter",
                                isProfitable ? "text-emerald-500" : "text-rose-500"
                            )}>
                                R$ {formatCurrencyRaw(profit)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Direita: Métricas Compactas */}
            <div className="flex-1 space-y-8">
                <div>
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white pb-2 mb-4">
                        Eficiência & KPI
                    </h3>
                    
                    <div className="grid grid-cols-2 gap-8">
                        <div>
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Volume Mensal</p>
                            <p className="font-mono text-[24px] font-black text-slate-900 dark:text-white leading-none tracking-tighter">
                                {channel.items_sold} <span className="text-[11px] text-slate-400 font-bold tracking-normal ml-1">UN</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Ticket Médio</p>
                            <p className="font-mono text-[24px] font-black text-slate-900 dark:text-white leading-none tracking-tighter">
                                R$ {formatCurrencyRaw(channel.total_revenue / (channel.items_sold || 1))}
                            </p>
                        </div>
                    </div>
                </div>

                <div>
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2 mb-4">
                        Composição do Preço
                    </h3>
                    <div className="h-6 flex w-full relative overflow-hidden rounded-sm ring-1 ring-slate-200 dark:ring-white/10">
                        <div className="h-full bg-slate-900 dark:bg-white" style={{ width: `${taxesPct}%` }} />
                        {adsPct > 0 && <div className="h-full bg-slate-500 dark:bg-slate-400" style={{ width: `${adsPct}%` }} />}
                        <div className="h-full bg-slate-400 dark:bg-slate-600" style={{ width: `${costPct}%` }} />
                        <div className={cn("h-full", isProfitable ? "bg-emerald-500" : "bg-rose-500")} style={{ width: `${marginPct}%` }} />
                    </div>
                    
                    <div className="flex flex-wrap gap-x-6 gap-y-3 mt-4 text-[9px] font-black uppercase tracking-widest">
                        <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                            <div className="w-2 h-2 bg-slate-900 dark:bg-white rounded-sm" /> Taxas / Op
                        </div>
                        {adsPct > 0 && (
                            <div className="flex items-center gap-2 text-slate-500">
                                <div className="w-2 h-2 bg-slate-500 dark:bg-slate-400 rounded-sm" /> Ads
                            </div>
                        )}
                        <div className="flex items-center gap-2 text-slate-400">
                            <div className="w-2 h-2 bg-slate-400 dark:bg-slate-600 rounded-sm" /> Produto (CMV)
                        </div>
                        <div className={cn(
                            "flex items-center gap-2",
                            isProfitable ? "text-emerald-500" : "text-rose-500"
                        )}>
                            <div className={cn("w-2 h-2 rounded-sm", isProfitable ? "bg-emerald-500" : "bg-rose-500")} /> Margem
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

function OptionB() {
    const { channel, commRate, freightRate, taxRate, profit, isProfitable, taxesPct, adsPct, costPct, marginPct } = getDerivedData()

    return (
        <div className="bg-slate-50 dark:bg-[#0a0a0a] rounded-[16px] shadow-inner ring-1 ring-slate-200/50 dark:ring-white/5 p-6 md:p-12 w-full max-w-5xl mx-auto flex flex-col gap-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b-2 border-slate-900 dark:border-white pb-4">
                <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Visão Financeira</p>
                    <h2 className="text-[18px] font-black tracking-tight text-slate-900 dark:text-white uppercase leading-none">Detalhamento de Custos</h2>
                </div>
                <div className="text-right">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Resultado Líquido</p>
                    <p className={cn(
                        "font-mono text-[24px] font-black tracking-tighter leading-none",
                        isProfitable ? "text-emerald-500" : "text-rose-500"
                    )}>
                        R$ {formatCurrencyRaw(profit)}
                    </p>
                </div>
            </div>

            {/* Matrix Data Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-4">Receita Bruta</p>
                    <p className="font-mono text-[16px] font-black text-slate-900 dark:text-white tracking-tighter">R$ {formatCurrencyRaw(channel.total_revenue)}</p>
                </div>
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between group hover:ring-slate-400 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Comissões</p>
                        <span className="text-[9px] font-mono text-slate-300 dark:text-slate-600">{commRate.toFixed(1)}%</span>
                    </div>
                    <p className="font-mono text-[16px] font-bold text-rose-500 tracking-tighter">- R$ {formatCurrencyRaw(channel.commission_amount)}</p>
                </div>
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between group hover:ring-slate-400 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Frete</p>
                        <span className="text-[9px] font-mono text-slate-300 dark:text-slate-600">{freightRate.toFixed(1)}%</span>
                    </div>
                    <p className="font-mono text-[16px] font-bold text-rose-500 tracking-tighter">- R$ {formatCurrencyRaw(channel.freight_amount)}</p>
                </div>
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between group hover:ring-slate-400 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Logística</p>
                        <span className="text-[9px] font-mono text-slate-300 dark:text-slate-600">Fixo</span>
                    </div>
                    <p className="font-mono text-[16px] font-bold text-rose-500 tracking-tighter">- R$ {formatCurrencyRaw(channel.logistics_amount)}</p>
                </div>
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between group hover:ring-slate-400 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Impostos</p>
                        <span className="text-[9px] font-mono text-slate-300 dark:text-slate-600">{taxRate.toFixed(2)}%</span>
                    </div>
                    <p className="font-mono text-[16px] font-bold text-rose-500 tracking-tighter">- R$ {formatCurrencyRaw(channel.tax_amount)}</p>
                </div>
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-4">Custo Prod. (CMV)</p>
                    <p className="font-mono text-[16px] font-bold text-slate-600 dark:text-slate-400 tracking-tighter">- R$ {formatCurrencyRaw(channel.cost)}</p>
                </div>
                <div className="bg-white dark:bg-black p-4 rounded-xl ring-1 ring-slate-200 dark:ring-white/10 flex flex-col justify-between">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-4">Ads</p>
                    <p className="font-mono text-[16px] font-bold text-slate-600 dark:text-slate-400 tracking-tighter">- R$ {formatCurrencyRaw(channel.ads_spend)}</p>
                </div>
                <div className="bg-slate-900 border-none p-4 rounded-xl flex flex-col justify-between">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-4">Margem Final</p>
                    <p className={cn(
                        "font-mono text-[20px] font-black tracking-tighter flex items-baseline gap-1",
                        isProfitable ? "text-emerald-400" : "text-rose-400"
                    )}>
                        {marginPct.toFixed(1)}<span className="text-sm">%</span>
                    </p>
                </div>
            </div>

            {/* Simple Progress Bar inline */}
            <div className="mt-2 text-center flex flex-col md:flex-row items-center gap-6">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 shrink-0">Composição (100%)</p>
                <div className="h-2 flex w-full relative overflow-hidden rounded-full">
                    <div className="h-full bg-rose-500" style={{ width: `${taxesPct}%` }} />
                    {adsPct > 0 && <div className="h-full bg-slate-500" style={{ width: `${adsPct}%` }} />}
                    <div className="h-full bg-slate-700" style={{ width: `${costPct}%` }} />
                    <div className={cn("h-full", isProfitable ? "bg-emerald-500" : "bg-rose-900")} style={{ width: `${marginPct}%` }} />
                </div>
            </div>
        </div>
    )
}

function OptionC() {
    const { channel, commRate, freightRate, taxRate, profit, isProfitable, taxesPct, adsPct, costPct, marginPct } = getDerivedData()

    return (
        <div className="w-full max-w-5xl mx-auto flex flex-col gap-12 font-mono">
            {/* Visual Minimalista "Terminal / Ticket" */}
            <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] border border-slate-200 dark:border-white/10 p-8 w-full overflow-hidden flex flex-col lg:flex-row shadow-sm">
                
                {/* Linhas Densas (DRE) */}
                <div className="flex-[2] lg:border-r border-dashed border-slate-200 dark:border-slate-800 pr-0 lg:pr-12">
                    <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-widest text-slate-400 border-b-2 border-slate-900 dark:border-white pb-3 mb-4">
                        <span>Lançamento</span>
                        <span>[ TAXA ]</span>
                        <span className="w-24 text-right">Valor</span>
                    </div>

                    <div className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-bold uppercase">
                        <div className="flex justify-between items-center py-1 text-slate-900 dark:text-white">
                            <span className="flex-1">+ RECEITA_BRUTA</span>
                            <span className="w-16 text-center text-[9px] opacity-20">---</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.total_revenue)}</span>
                        </div>
                        
                        <div className="h-2" /> {/* Spacer */}

                        <div className="flex justify-between items-center py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded">
                            <span className="flex-1">- COMISSAO</span>
                            <span className="w-16 text-center text-[9px] text-slate-400">{commRate.toFixed(1)}%</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.commission_amount)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded">
                            <span className="flex-1">- FRETE</span>
                            <span className="w-16 text-center text-[9px] text-slate-400">{freightRate.toFixed(1)}%</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.freight_amount)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded">
                            <span className="flex-1">- LOGISTICA</span>
                            <span className="w-16 text-center text-[9px] text-slate-400">FIXO</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.logistics_amount)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded">
                            <span className="flex-1">- IMPOSTOS</span>
                            <span className="w-16 text-center text-[9px] text-slate-400">{taxRate.toFixed(2)}%</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.tax_amount)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded">
                            <span className="flex-1">- CUSTO_PRODUTO</span>
                            <span className="w-16 text-center text-[9px] opacity-20">---</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.cost)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded">
                            <span className="flex-1">- ADS_SPEND</span>
                            <span className="w-16 text-center text-[9px] opacity-20">---</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.ads_spend)}</span>
                        </div>
                    </div>

                    <div className="flex justify-between items-center pt-3 mt-4 border-t-2 border-slate-900 dark:border-white">
                        <span className="text-[12px] font-black uppercase text-slate-900 dark:text-white tracking-widest">= RESULTADO</span>
                        <span className="w-16 text-center font-black text-slate-400">{marginPct.toFixed(1)}%</span>
                        <span className={cn(
                            "w-24 text-right text-[16px] font-black tracking-tighter",
                            isProfitable ? "text-emerald-500" : "text-rose-500"
                        )}>
                            {formatCurrencyRaw(profit)}
                        </span>
                    </div>
                </div>

                {/* Resumo Gráfico Minimalista */}
                <div className="flex-1 pl-0 pt-8 lg:pt-0 lg:pl-12 flex flex-col justify-center">
                    <div className="space-y-6">
                        <div className="flex justify-between items-end border-b border-dashed border-slate-200 dark:border-slate-800 pb-2">
                            <p className="text-[9px] uppercase font-extrabold text-slate-400 font-sans tracking-widest">KPI_Volume</p>
                            <p className="text-xl font-black text-slate-900 dark:text-white tracking-tighter">{channel.items_sold} <span className="text-[10px] text-slate-400 font-normal">UN</span></p>
                        </div>
                        <div className="flex justify-between items-end border-b border-dashed border-slate-200 dark:border-slate-800 pb-2">
                            <p className="text-[9px] uppercase font-extrabold text-slate-400 font-sans tracking-widest">KPI_Ticket</p>
                            <p className="text-xl font-black text-slate-900 dark:text-white tracking-tighter"><span className="text-xs text-slate-500 mr-1">R$</span>{formatCurrencyRaw(channel.total_revenue / channel.items_sold)}</p>
                        </div>

                        {/* Bloco de Composição em Barras Progressivas Suaves */}
                        <div className="pt-4 space-y-3 font-sans">
                            <p className="text-[9px] font-extrabold text-slate-400 tracking-widest uppercase">Distribuição da Receita</p>
                            <div className="space-y-2">
                                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-slate-900 dark:bg-white rounded-full" style={{ width: `${taxesPct}%` }} />
                                </div>
                                <div className="flex justify-between text-[9px] font-bold text-slate-400">
                                    <span>TAXAS & FRETES</span>
                                    <span>{taxesPct.toFixed(1)}%</span>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-slate-400 rounded-full" style={{ width: `${costPct}%` }} />
                                </div>
                                <div className="flex justify-between text-[9px] font-bold text-slate-400">
                                    <span>CMV (PRODUTO)</span>
                                    <span>{costPct.toFixed(1)}%</span>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="h-1.5 w-full bg-emerald-50 dark:bg-emerald-500/10 rounded-full overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${marginPct}%` }} />
                                </div>
                                <div className="flex justify-between text-[9px] font-bold text-emerald-600 dark:text-emerald-500">
                                    <span>LUCRO LÍQUIDO</span>
                                    <span>{marginPct.toFixed(1)}%</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default function SandboxDREPage() {
    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#000000] p-4 md:p-8 space-y-24">
            <div className="text-center max-w-2xl mx-auto space-y-4">
                <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">Sandbox: Detalhamento Financeiro (DRE)</h1>
                <p className="text-sm text-slate-500">3 opções de layout seguindo a linhagem "Compact SaaS". Escolha a sua preferida para substituirmos na tabela de vendas.</p>
            </div>

            <section className="space-y-6">
                <div className="flex gap-4 items-center max-w-5xl mx-auto">
                    <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-black">A</span>
                    <div>
                        <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">Opção A: Ledger Clássico</h2>
                        <p className="text-sm text-slate-500">Grid de leitura limpa. Focado na tipografia "Moneyball", com linhas de separação super leves. Mantém a barra de composição de lucro grossa.</p>
                    </div>
                </div>
                <OptionA />
            </section>

            <section className="space-y-6">
                <div className="flex gap-4 items-center max-w-5xl mx-auto">
                    <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-black">B</span>
                    <div>
                        <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">Opção B: Data Dashboard</h2>
                        <p className="text-sm text-slate-500">Layout em Grid (Mini-Cards). Abandona o formato de lista e transforma cada despesa num bloco denso. Perfeito para visualização imediata dos maiores drenos financeiros.</p>
                    </div>
                </div>
                <OptionB />
            </section>

            <section className="space-y-6">
                <div className="flex gap-4 items-center max-w-5xl mx-auto">
                    <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-black">C</span>
                    <div>
                        <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">Opção C: Terminal Ticket</h2>
                        <p className="text-sm text-slate-500">Fonte monospace nativa para todos os números. Traz 3 colunas perfeitamente alinhadas (Título, %, Valor). Separa os KPIs em barras progressivas em vez de uma barra única.</p>
                    </div>
                </div>
                <OptionC />
            </section>
            
            <div className="h-24" />
        </div>
    )
}
