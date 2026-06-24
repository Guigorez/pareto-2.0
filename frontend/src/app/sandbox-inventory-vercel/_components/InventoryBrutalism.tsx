'use client'

import { AlertTriangle } from 'lucide-react'

// Dummy data for rendering
const dummyProducts = [
    { sku: 'PN-001', name: 'Premium Espresso Machine', stock: 120, cost: 450, abc: 'A', status: 'Healthy' },
    { sku: 'PN-002', name: 'Ceramic Coffee Grinder', stock: 45, cost: 85, abc: 'B', status: 'Healthy' },
    { sku: 'PN-003', name: 'Digital Scale (0.1g)', stock: 0, cost: 25, abc: 'C', status: 'Stockout' },
    { sku: 'PN-004', name: 'Gooseneck Kettle', stock: 8, cost: 40, abc: 'B', status: 'Critical' },
    { sku: 'PN-005', name: 'Paper Filters (100x)', stock: 340, cost: 4, abc: 'C', status: 'Healthy' },
]

export function InventoryBrutalism() {
    return (
        <div className="animate-in fade-in duration-700 space-y-12 max-w-6xl mx-auto px-4 py-8">
            <div className="flex flex-col md:flex-row gap-12 items-baseline border-b border-white/10 pb-8">
                <div>
                    <h2 className="text-[10px] uppercase tracking-[0.3em] text-white/40 mb-2">Total System Assets</h2>
                    <div className="text-6xl font-mono tracking-tighter text-[#ededed] tabular-nums">
                        $2,405,100
                    </div>
                </div>
                
                <div className="flex gap-12">
                    <div>
                        <h2 className="text-[10px] uppercase tracking-[0.3em] text-white/40 mb-2">Active SKUs</h2>
                        <div className="text-3xl font-mono text-[#ededed] tabular-nums">8,401</div>
                    </div>
                    <div>
                        <h2 className="text-[10px] uppercase tracking-[0.3em] text-white/40 mb-2">Global GMROI</h2>
                        <div className="text-3xl font-mono text-[#4ade80] tabular-nums">2.4x</div>
                    </div>
                    <div>
                        <h2 className="text-[10px] uppercase tracking-[0.3em] text-white/40 mb-2 text-[#f43f5e]">System Alerts</h2>
                        <div className="text-3xl font-mono text-[#f43f5e] tabular-nums flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5" /> 14
                        </div>
                    </div>
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-4">
                    <h3 className="text-[10px] uppercase tracking-[0.2em] text-white/50">Inventory Stream</h3>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-white/30">Live Data (Synced 2s ago)</span>
                </div>

                <div className="w-full">
                    {/* Header */}
                    <div className="grid grid-cols-12 gap-4 text-[10px] uppercase tracking-widest text-white/40 pb-4">
                        <div className="col-span-2">SKU / ID</div>
                        <div className="col-span-4">Asset Designation</div>
                        <div className="col-span-2 text-right">Physical Vol.</div>
                        <div className="col-span-2 text-center">Class</div>
                        <div className="col-span-2 text-right">Capital Allocated</div>
                    </div>

                    {/* Rows */}
                    <div className="flex flex-col group">
                        {dummyProducts.map((p, i) => (
                            <div 
                                key={p.sku} 
                                className={`grid grid-cols-12 gap-4 items-center py-4 border-t border-white/[0.03] hover:bg-white/[0.02] transition-colors cursor-crosshair ${
                                    p.status === 'Stockout' ? 'opacity-50 hover:opacity-100' : ''
                                }`}
                            >
                                <div className="col-span-2 font-mono text-sm tracking-wider text-white/60">{p.sku}</div>
                                <div className="col-span-4 font-sans text-sm text-[#ededed] flex items-center gap-3">
                                    {p.name}
                                    {p.status === 'Stockout' && (
                                        <span className="text-[9px] uppercase tracking-wider text-[#f43f5e] bg-[#f43f5e]/10 px-1.5 py-0.5 border border-[#f43f5e]/20">Ruptura</span>
                                    )}
                                    {p.status === 'Critical' && (
                                        <span className="text-[9px] uppercase tracking-wider text-[#f5a623] bg-[#f5a623]/10 px-1.5 py-0.5 border border-[#f5a623]/20">Risk</span>
                                    )}
                                </div>
                                <div className="col-span-2 text-right font-mono text-sm tabular-nums text-white/80">
                                    {p.stock.toLocaleString()}
                                </div>
                                <div className="col-span-2 text-center">
                                    <span className="font-mono text-xs text-white/40">[{p.abc}]</span>
                                </div>
                                <div className="col-span-2 text-right font-mono text-sm tabular-nums text-[#ededed]">
                                    ${(p.stock * p.cost).toLocaleString()}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}
