"use client";

import { cn } from "@/lib/utils";
import { useState } from "react";
import { Search, AlertTriangle } from "lucide-react";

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
 * V2: Wide Table — KPIs inline in a sticky sub-bar, full-width dense table below.
 * Inspired by SalesViewV5 (the "Wide Table" style).
 */
export function InventoryViewV2({ products, totalSkus, totalStockUnits, totalStockValue }: Props) {
    const [searchTerm, setSearchTerm] = useState("");

    const filtered = products.filter(p => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term);
    });

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR').format(v);
    const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed]">

            {/* Sticky KPI Bar */}
            <div className="border-b border-white/[0.08] bg-[#0a0a0a] sticky top-[57px] z-20">
                <div className="px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-8">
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
                    <div className="relative w-full md:w-80">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30" />
                        <input
                            type="text"
                            placeholder="Buscar por nome ou SKU..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-[#000] border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm text-[#ededed] placeholder:text-white/30 focus:outline-none focus:border-white/30 transition-colors font-mono"
                        />
                    </div>
                </div>
            </div>

            {/* Full-Width Table */}
            <div className="bg-[#050505]">
                <div className="px-8 py-3 border-b border-white/[0.08] flex items-center justify-between">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Portfólio de Produtos</h3>
                    <span className="text-[10px] font-mono text-white/30 tabular-nums">{fmt(filtered.length)} resultados</span>
                </div>

                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                        <thead>
                            <tr className="border-b border-white/[0.08] text-[10px] text-white/30 bg-[#0a0a0a] uppercase font-mono tracking-widest">
                                <th className="px-8 py-3 font-normal w-12">#</th>
                                <th className="px-4 py-3 font-normal">Produto / SKU</th>
                                <th className="px-4 py-3 font-normal text-center">Saúde</th>
                                <th className="px-4 py-3 font-normal text-center">Curva</th>
                                <th className="px-4 py-3 font-normal text-right">Saldo Físico</th>
                                <th className="px-8 py-3 font-normal text-right">Imobilizado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((p, i) => {
                                const coverage = p.dailySales > 0 ? p.stock / p.dailySales : 999;
                                const isRisk = coverage < p.leadTime || p.stock === 0;
                                const isOverstock = coverage > 180;

                                return (
                                    <tr key={p.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                                        <td className="px-8 py-4 text-[10px] font-mono text-white/20">{String(i + 1).padStart(2, '0')}</td>
                                        <td className="px-4 py-4">
                                            <p className="text-sm font-bold text-[#ededed] truncate max-w-[200px] md:max-w-[400px]">{p.name}</p>
                                            <p className="text-[10px] font-mono text-white/30 mt-0.5">{p.sku}</p>
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            {p.stock === 0 ? (
                                                <span className="text-red-400 text-xs font-mono font-bold flex items-center justify-center gap-1">
                                                    Ruptura <AlertTriangle className="w-3 h-3" />
                                                </span>
                                            ) : isRisk ? (
                                                <span className="text-[#f5a623] text-xs font-mono font-bold">Alto Risco</span>
                                            ) : isOverstock ? (
                                                <span className="text-[#0070f3] text-xs font-mono font-bold">Excesso</span>
                                            ) : (
                                                <span className="text-[#4ade80] text-xs font-mono font-bold">Equilibrado</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            <span className={cn(
                                                "inline-flex items-center justify-center w-6 h-6 rounded-md text-[10px] font-mono font-bold",
                                                p.abc === 'A' ? "bg-emerald-500/10 text-[#4ade80]" :
                                                p.abc === 'B' ? "bg-[#f5a623]/10 text-[#f5a623]" :
                                                "bg-white/5 text-white/40"
                                            )}>
                                                {p.abc}
                                            </span>
                                        </td>
                                        <td className={cn(
                                            "px-4 py-4 text-right font-mono tabular-nums text-sm",
                                            p.stock === 0 ? "text-white/30" : "text-[#ededed]"
                                        )}>
                                            {fmt(p.stock)}<span className="text-white/30 text-xs ml-0.5">un</span>
                                        </td>
                                        <td className="px-8 py-4 text-right font-mono tabular-nums text-sm font-bold text-[#ededed]">
                                            {fmtBRL(p.stock * p.cost)}
                                        </td>
                                    </tr>
                                );
                            })}
                            {filtered.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-white/30 text-sm font-mono">
                                        Nenhum produto encontrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
