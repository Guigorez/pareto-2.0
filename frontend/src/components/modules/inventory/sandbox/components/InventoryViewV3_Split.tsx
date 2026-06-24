"use client";

import { cn } from "@/lib/utils";
import { useState } from "react";
import { Search, AlertTriangle, ChevronRight } from "lucide-react";

interface InventoryProduct {
    id: string;
    name: string;
    sku: string;
    stock: number;
    cost: number;
    dailySales: number;
    leadTime: number;
    abc: 'A' | 'B' | 'C';
}

interface Props {
    products: InventoryProduct[];
    totalSkus: number;
    totalStockUnits: number;
    totalStockValue: number;
}

/**
 * V3: Split Layout — KPIs on top, then a 2-column layout:
 * Left sidebar with scrollable product list, right panel with selected product details.
 * Inspired by SalesViewV5C (Full Width) but with a split detail approach.
 */
export function InventoryViewV3({ products, totalSkus, totalStockUnits, totalStockValue }: Props) {
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedId, setSelectedId] = useState(products[0]?.id || "");

    const filtered = products.filter(p => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term);
    });

    const activeProduct = products.find(p => p.id === selectedId) || products[0];
    const coverage = activeProduct ? (activeProduct.dailySales > 0 ? activeProduct.stock / activeProduct.dailySales : 999) : 0;
    const isRisk = activeProduct ? (coverage < activeProduct.leadTime || activeProduct.stock === 0) : false;
    const isOverstock = coverage > 180;

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR').format(v);
    const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed]">

            {/* KPI Strip */}
            <div className="border-b border-white/[0.08] bg-[#0a0a0a] sticky top-[57px] z-20">
                <div className="px-8 py-4 flex items-center gap-8">
                    <div>
                        <p className="text-white/30 text-[10px] font-mono uppercase">Catálogo Ativo</p>
                        <p className="text-xl font-bold tabular-nums tracking-tighter">{fmt(totalSkus)} <span className="text-white/30 text-sm font-normal">SKUs</span></p>
                    </div>
                    <div>
                        <p className="text-white/30 text-[10px] font-mono uppercase">Volume Físico</p>
                        <p className="text-xl font-bold tabular-nums tracking-tighter">{fmt(totalStockUnits)} <span className="text-white/30 text-sm font-normal">UN</span></p>
                    </div>
                    <div>
                        <p className="text-white/30 text-[10px] font-mono uppercase">Capital Imobilizado</p>
                        <p className="text-xl font-bold tabular-nums tracking-tighter text-[#4ade80]">{fmtBRL(totalStockValue)}</p>
                    </div>
                </div>
            </div>

            {/* Split View */}
            <div className="flex flex-col lg:flex-row min-h-[700px]">

                {/* Left: Product List */}
                <div className="lg:w-[480px] border-r border-white/[0.08] bg-[#000] flex flex-col">
                    {/* Search */}
                    <div className="p-4 border-b border-white/[0.08]">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30" />
                            <input
                                type="text"
                                placeholder="Buscar por nome ou SKU..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm text-[#ededed] placeholder:text-white/30 focus:outline-none focus:border-white/30 transition-colors font-mono"
                            />
                        </div>
                    </div>

                    {/* List Header */}
                    <div className="px-6 py-2 bg-[#050505] border-b border-white/[0.08] flex justify-between">
                        <span className="text-[10px] font-mono text-white/30 uppercase tracking-widest">Portfólio de Produtos</span>
                        <span className="text-[10px] font-mono text-white/30 tabular-nums">{fmt(filtered.length)}</span>
                    </div>

                    {/* List */}
                    <div className="flex-1 overflow-y-auto">
                        {filtered.map((p) => {
                            const pCoverage = p.dailySales > 0 ? p.stock / p.dailySales : 999;
                            const pIsRisk = pCoverage < p.leadTime || p.stock === 0;
                            const pIsOverstock = pCoverage > 180;

                            return (
                                <button
                                    key={p.id}
                                    onClick={() => setSelectedId(p.id)}
                                    className={cn(
                                        "w-full text-left px-6 py-4 border-b border-white/[0.04] transition-colors flex items-center gap-4 hover:bg-white/[0.02] relative",
                                        selectedId === p.id ? "bg-[#0a0a0a]" : ""
                                    )}
                                >
                                    {selectedId === p.id && (
                                        <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#ededed]" />
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <p className={cn("text-sm font-medium truncate", selectedId === p.id ? "text-[#ededed]" : "text-white/70")}>{p.name}</p>
                                        <p className="text-[10px] font-mono text-white/30 mt-0.5">{p.sku}</p>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <span className={cn(
                                            "text-[10px] font-mono font-bold",
                                            p.stock === 0 ? "text-red-400" : pIsRisk ? "text-[#f5a623]" : pIsOverstock ? "text-[#0070f3]" : "text-[#4ade80]"
                                        )}>
                                            {fmt(p.stock)} un
                                        </span>
                                        <ChevronRight className={cn("w-3 h-3", selectedId === p.id ? "text-white/40" : "text-white/10")} />
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Right: Detail Panel */}
                <div className="flex-1 bg-[#050505] relative overflow-hidden">
                    {/* Glow Effect */}
                    <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />

                    {activeProduct && (
                        <div className="p-8 md:p-12 relative z-10">
                            {/* Identity */}
                            <div className="mb-10">
                                <span className="text-white/40 text-[10px] uppercase tracking-widest font-mono block mb-2">{activeProduct.sku}</span>
                                <h2 className="text-3xl font-bold tracking-tighter text-[#ededed] mb-4">{activeProduct.name}</h2>
                                <div className="flex gap-2">
                                    <span className="border border-white/10 bg-[#000] px-3 py-1 rounded text-xs text-white/70 font-mono">Curva {activeProduct.abc}</span>
                                    <span className={cn(
                                        "border border-white/10 px-3 py-1 rounded text-xs font-mono uppercase",
                                        activeProduct.stock === 0 ? "bg-red-500/10 text-red-400" :
                                        isRisk ? "bg-[#f5a623]/10 text-[#f5a623]" :
                                        isOverstock ? "bg-[#0070f3]/10 text-[#0070f3]" :
                                        "bg-emerald-500/10 text-[#4ade80]"
                                    )}>
                                        {activeProduct.stock === 0 ? "Ruptura" : isRisk ? "Alto Risco" : isOverstock ? "Excesso" : "Equilibrado"}
                                    </span>
                                </div>
                            </div>

                            {/* Detail KPIs */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
                                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-6 shadow-xl">
                                    <span className="text-white/40 text-[10px] uppercase tracking-widest font-mono block mb-2">Saldo Físico</span>
                                    <span className={cn("text-3xl font-mono tabular-nums tracking-tighter", activeProduct.stock === 0 ? "text-red-400" : "text-[#ededed]")}>
                                        {fmt(activeProduct.stock)}
                                    </span>
                                    <span className="text-white/30 text-sm font-mono ml-1">un</span>
                                </div>
                                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-6 shadow-xl">
                                    <span className="text-white/40 text-[10px] uppercase tracking-widest font-mono block mb-2">Cobertura</span>
                                    <span className={cn("text-3xl font-mono tabular-nums tracking-tighter", isRisk ? "text-[#f5a623]" : "text-[#4ade80]")}>
                                        {coverage > 365 ? "365+" : Math.floor(coverage)}
                                    </span>
                                    <span className="text-white/30 text-sm font-mono ml-1">dias</span>
                                </div>
                                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-6 shadow-xl">
                                    <span className="text-white/40 text-[10px] uppercase tracking-widest font-mono block mb-2">Custo Unitário</span>
                                    <span className="text-xl font-mono tabular-nums tracking-tighter text-[#ededed]">
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(activeProduct.cost)}
                                    </span>
                                </div>
                                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-6 shadow-xl">
                                    <span className="text-white/40 text-[10px] uppercase tracking-widest font-mono block mb-2">Capital Imobilizado</span>
                                    <span className="text-xl font-mono tabular-nums tracking-tighter text-[#ededed]">
                                        {fmtBRL(activeProduct.stock * activeProduct.cost)}
                                    </span>
                                </div>
                            </div>

                            {/* Risk alert */}
                            {isRisk && activeProduct.stock > 0 && (
                                <div className="bg-[#f5a623]/10 border border-[#f5a623]/20 rounded-xl p-4 flex items-start gap-3">
                                    <AlertTriangle className="w-4 h-4 text-[#f5a623] shrink-0 mt-0.5" />
                                    <p className="text-xs text-[#f5a623]/80 leading-relaxed font-mono">
                                        Cobertura de {Math.floor(coverage)} dias é inferior ao lead time de {activeProduct.leadTime} dias. Risco iminente de ruptura.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
