'use client'

const dummyProducts = Array.from({ length: 15 }).map((_, i) => ({
    sku: `PN-00${i + 1}`,
    name: `Inventory Item 00${i + 1}`,
    stock: Math.floor(Math.random() * 500),
    cost: Math.floor(Math.random() * 100) + 10,
    abc: ['A', 'B', 'C'][Math.floor(Math.random() * 3)],
    status: Math.random() > 0.8 ? 'Stockout' : 'Healthy'
}))

export function InventoryAsymmetry() {
    return (
        <div className="animate-in fade-in duration-700 flex flex-col md:flex-row h-[calc(100vh-80px)] overflow-hidden">
            
            {/* 10% Left Column - Hyper compressed KPI / Navigation */}
            <div className="w-full md:w-[250px] border-b md:border-b-0 md:border-r border-white/10 p-6 flex flex-col justify-between shrink-0 bg-[#000000]">
                <div>
                    <div className="mb-12">
                        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/40 mb-1">Total Vol.</h2>
                        <div className="text-2xl font-sans font-bold text-[#ededed]">8,401</div>
                    </div>
                    
                    <div className="mb-12">
                        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#f43f5e] mb-1">Critical</h2>
                        <div className="text-2xl font-sans font-bold text-[#f43f5e]">14 items</div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/40 border-b border-white/10 pb-2">Filters</h2>
                        <button className="block text-left w-full text-xs font-mono text-[#ededed] hover:text-[#4ade80] transition-colors">/ All Data</button>
                        <button className="block text-left w-full text-xs font-mono text-white/40 hover:text-white transition-colors">/ Class A Only</button>
                        <button className="block text-left w-full text-xs font-mono text-[#f43f5e]/60 hover:text-[#f43f5e] transition-colors">/ Stockouts</button>
                    </div>
                </div>

                <div className="text-[9px] font-mono text-white/30 uppercase tracking-widest mt-12 md:mt-0">
                    System OK<br/>v2.4.1
                </div>
            </div>

            {/* 90% Right Column - Continuous Data Stream */}
            <div className="flex-1 overflow-y-auto bg-[#000000] p-6 md:p-12">
                <div className="max-w-5xl">
                    <h2 className="text-4xl font-sans font-bold text-[#ededed] tracking-tighter mb-12">Continuous Asset Stream</h2>
                    
                    <div className="space-y-1">
                        {dummyProducts.map((p, i) => (
                            <div 
                                key={p.sku} 
                                className="group flex items-center justify-between py-3 px-4 border border-transparent hover:border-white/[0.08] hover:bg-[#0a0a0a] rounded-lg transition-all cursor-pointer"
                            >
                                <div className="flex items-center gap-6 w-1/2">
                                    <span className="text-xs font-mono text-white/20 w-6">{i + 1}</span>
                                    <span className="text-xs font-mono text-white/60 w-16">{p.sku}</span>
                                    <span className={`text-sm font-sans truncate ${p.status === 'Stockout' ? 'text-white/40 line-through' : 'text-[#ededed]'}`}>
                                        {p.name}
                                    </span>
                                </div>
                                
                                <div className="flex items-center justify-end gap-8 w-1/2">
                                    <span className="text-xs font-mono text-white/40 w-8 text-center">{p.abc}</span>
                                    <div className="w-24 text-right">
                                        <div className="text-sm font-mono tabular-nums text-white/80">{p.stock}</div>
                                        <div className="text-[10px] font-mono text-white/30 uppercase">Units</div>
                                    </div>
                                    <div className="w-24 text-right">
                                        <div className="text-sm font-mono tabular-nums text-[#ededed]">${(p.stock * p.cost).toLocaleString()}</div>
                                        <div className="text-[10px] font-mono text-white/30 uppercase">Value</div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

        </div>
    )
}
