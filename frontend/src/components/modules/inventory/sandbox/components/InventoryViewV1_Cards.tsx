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
 * V1: Integrated — KPIs + Table in a single vertical flow.
 * Inspired by SalesViewV5E (the "Printable Report" style).
 */
export function InventoryViewV1({ products, totalSkus, totalStockUnits, totalStockValue }: Props) {
    const [searchTerm, setSearchTerm] = useState("");

    const filtered = products.filter(p => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term);
    });

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR').format(v);
    const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] p-4 lg:p-8">
            <div className="max-w-[1400px] mx-auto bg-[#050505] border border-white/[0.08] rounded-2xl overflow-hidden shadow-2xl">
                
                {/* KPIs */}
                <div className="grid grid-cols-1 md:grid-cols-3 border-b border-white/[0.08] bg-[#000]">
                    <div className="p-6 border-r border-b md:border-b-0 border-white/[0.08]">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Catálogo Ativo</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#ededed]">
                            {fmt(totalSkus)} <span className="text-white/30 text-base font-normal">SKUs</span>
                        </p>
                    </div>
                    <div className="p-6 border-r border-b md:border-b-0 border-white/[0.08]">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Volume Físico</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#ededed]">
                            {fmt(totalStockUnits)} <span className="text-white/30 text-base font-normal">UN</span>
                        </p>
                    </div>
                    <div className="p-6">
                        <p className="text-white/40 text-[10px] font-mono uppercase mb-2">Capital Imobilizado</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-[#4ade80]">
                            {fmtBRL(totalStockValue)}
                        </p>
                    </div>
                </div>

                {/* Search + Table Header */}
                <div className="px-6 py-4 border-b border-white/[0.08] bg-[#0a0a0a] flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <h3 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Portfólio de Produtos</h3>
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

                {/* Table */}
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                        <thead>
                            <tr className="border-b border-white/[0.08] text-[10px] text-white/30 bg-[#050505] uppercase font-mono tracking-widest">
                                <th className="px-6 py-3 font-normal">Produto / SKU</th>
                                <th className="px-4 py-3 font-normal text-center">Saúde</th>
                                <th className="px-4 py-3 font-normal text-right">Saldo Físico</th>
                                <th className="px-6 py-3 font-normal text-right">Imobilizado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((p) => {
                                const coverage = p.dailySales > 0 ? p.stock / p.dailySales : 999;
                                const isRisk = coverage < p.leadTime || p.stock === 0;
                                const isOverstock = coverage > 180;

                                return (
                                    <tr key={p.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                                        <td className="px-6 py-3.5">
                                            <p className="text-sm font-bold text-[#ededed] truncate max-w-[200px] md:max-w-[400px]">{p.name}</p>
                                            <p className="text-[10px] font-mono text-white/30 mt-0.5">{p.sku}</p>
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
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
                                        <td className={cn(
                                            "px-4 py-3.5 text-right font-mono tabular-nums text-sm",
                                            p.stock === 0 ? "text-white/30" : "text-[#ededed]"
                                        )}>
                                            {fmt(p.stock)}<span className="text-white/30 text-xs ml-0.5">un</span>
                                        </td>
                                        <td className="px-6 py-3.5 text-right font-mono tabular-nums text-sm font-bold text-[#ededed]">
                                            {fmtBRL(p.stock * p.cost)}
                                        </td>
                                    </tr>
                                );
                            })}
                            {filtered.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12 text-center text-white/30 text-sm font-mono">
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
