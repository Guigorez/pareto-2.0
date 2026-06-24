'use client'

import { AlertTriangle, TrendingUp, Package, Wallet } from 'lucide-react'

const dummyProducts = [
    { sku: 'PN-001', name: 'Premium Espresso Machine', stock: 120, cost: 450, abc: 'A', status: 'Healthy' },
    { sku: 'PN-002', name: 'Ceramic Coffee Grinder', stock: 45, cost: 85, abc: 'B', status: 'Healthy' },
    { sku: 'PN-003', name: 'Digital Scale (0.1g)', stock: 0, cost: 25, abc: 'C', status: 'Stockout' },
    { sku: 'PN-004', name: 'Gooseneck Kettle', stock: 8, cost: 40, abc: 'B', status: 'Critical' },
]

export function InventoryFloatingHUD() {
    return (
        <div className="animate-in fade-in duration-700 max-w-6xl mx-auto py-8 relative">
            {/* Global Ambient Glows */}
            <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />
            <div className="absolute top-40 left-10 w-[400px] h-[400px] bg-[#0070f3]/5 rounded-full blur-[120px] pointer-events-none" />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8 relative z-10">
                {/* Card 1 */}
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 shadow-2xl relative overflow-hidden group hover:border-white/20 transition-all">
                    <div className="flex justify-between items-start mb-6">
                        <div className="p-2 rounded-xl bg-white/5 text-white/60">
                            <Package className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-mono text-white/40 uppercase tracking-widest">Active Units</span>
                    </div>
                    <div className="text-4xl font-sans font-bold text-[#ededed] tracking-tight tabular-nums">
                        8,401
                    </div>
                    <div className="mt-2 text-sm text-[#4ade80] flex items-center gap-1 font-medium">
                        <TrendingUp className="w-4 h-4" /> +12% vs last month
                    </div>
                </div>

                {/* Card 2 */}
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 shadow-2xl relative overflow-hidden group hover:border-white/20 transition-all">
                    <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#4ade80]/10 rounded-full blur-[50px] pointer-events-none" />
                    <div className="flex justify-between items-start mb-6 relative z-10">
                        <div className="p-2 rounded-xl bg-white/5 text-white/60">
                            <Wallet className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-mono text-white/40 uppercase tracking-widest">Capital</span>
                    </div>
                    <div className="text-4xl font-sans font-bold text-[#ededed] tracking-tight tabular-nums relative z-10">
                        $2.4M
                    </div>
                    <div className="mt-2 text-sm text-white/50 font-medium relative z-10">
                        Total value immobilized
                    </div>
                </div>

                {/* Card 3 (Critical Alert) */}
                <div className="bg-[#0a0a0a] border border-[#f43f5e]/20 rounded-2xl p-6 shadow-2xl relative overflow-hidden group hover:border-[#f43f5e]/40 transition-all">
                    <div className="absolute top-0 right-0 w-40 h-40 bg-[#f43f5e]/10 rounded-full blur-[60px] pointer-events-none" />
                    <div className="flex justify-between items-start mb-6 relative z-10">
                        <div className="p-2 rounded-xl bg-[#f43f5e]/10 text-[#f43f5e]">
                            <AlertTriangle className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-mono text-[#f43f5e]/80 uppercase tracking-widest">Ruptura</span>
                    </div>
                    <div className="text-4xl font-sans font-bold text-[#ededed] tracking-tight tabular-nums relative z-10">
                        14
                    </div>
                    <div className="mt-2 text-sm text-[#f43f5e]/80 font-medium relative z-10">
                        Items requiring immediate action
                    </div>
                </div>
            </div>

            {/* Floating Data Panel */}
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-2xl shadow-2xl relative z-10 overflow-hidden">
                <div className="px-6 py-5 border-b border-white/[0.08] bg-[#000000]">
                    <h3 className="text-sm font-semibold text-[#ededed]">Critical Inventory Stream</h3>
                </div>
                <div className="p-0">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/[0.08] bg-[#050505]">
                                <th className="py-4 px-6 text-xs font-mono text-white/40 uppercase tracking-widest font-normal">Asset</th>
                                <th className="py-4 px-6 text-xs font-mono text-white/40 uppercase tracking-widest font-normal text-right">Physical Vol</th>
                                <th className="py-4 px-6 text-xs font-mono text-white/40 uppercase tracking-widest font-normal text-center">Health</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {dummyProducts.map((p) => (
                                <tr key={p.sku} className="group hover:bg-white/[0.02] transition-colors cursor-pointer">
                                    <td className="py-4 px-6">
                                        <div className="font-sans text-sm text-[#ededed] mb-1">{p.name}</div>
                                        <div className="font-mono text-xs text-white/40">{p.sku}</div>
                                    </td>
                                    <td className="py-4 px-6 text-right">
                                        <div className="font-mono tabular-nums text-sm text-white/80">{p.stock.toLocaleString()}</div>
                                        <div className="font-sans text-xs text-white/40 mt-1">${(p.stock * p.cost).toLocaleString()}</div>
                                    </td>
                                    <td className="py-4 px-6 text-center">
                                        {p.status === 'Stockout' ? (
                                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-[#f43f5e]/10 border border-[#f43f5e]/20 text-[#f43f5e] text-[10px] font-mono uppercase tracking-wider">
                                                Stockout
                                            </span>
                                        ) : p.status === 'Critical' ? (
                                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-[#f5a623]/10 border border-[#f5a623]/20 text-[#f5a623] text-[10px] font-mono uppercase tracking-wider">
                                                Risk
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-[#4ade80]/10 border border-[#4ade80]/20 text-[#4ade80] text-[10px] font-mono uppercase tracking-wider">
                                                Healthy
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}
