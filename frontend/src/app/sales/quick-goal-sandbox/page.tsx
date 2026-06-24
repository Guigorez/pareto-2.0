'use client'

import { useState } from "react"
import { Package, History, Store, ChevronDown, Settings2, DollarSign, LayoutPanelLeft, LayoutGrid, Rows3 } from "lucide-react"

export default function SandboxPage() {
    const [activeTab, setActiveTab] = useState(1)

    return (
        <div className="h-screen bg-[#000] text-[#ededed] relative overflow-hidden font-sans selection:bg-[#0070f3]/30 flex flex-col">
            {/* Background Glows */}
            <div className="fixed top-[-10%] right-[-5%] w-[600px] h-[600px] bg-white/[0.02] rounded-full blur-[120px] pointer-events-none" />
            <div className="fixed bottom-0 left-1/4 w-[500px] h-[400px] bg-[#4ade80]/[0.01] rounded-full blur-[100px] pointer-events-none" />

            <div className="w-full max-w-[1400px] mx-auto p-4 md:p-6 flex flex-col h-full z-10 relative">
                
                {/* Header & Tabs */}
                <div className="flex justify-between items-end mb-6 shrink-0 border-b border-white/[0.08] pb-4">
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-[#ededed]">Simulador DRE (Vercel Core)</h1>
                        <p className="text-white/50 text-xs mt-1">Design compacto (No Scroll). 100% área útil.</p>
                    </div>
                    <div className="flex bg-[#050505] border border-white/[0.08] p-1 rounded-lg">
                        {[
                            { id: 1, label: "Clássico 5/12", icon: LayoutPanelLeft },
                            { id: 2, label: "Grade 3 Colunas", icon: LayoutGrid },
                            { id: 3, label: "Divisão Horizontal", icon: Rows3 }
                        ].map(t => (
                            <button 
                                key={t.id} onClick={() => setActiveTab(t.id)}
                                className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-all ${activeTab === t.id ? 'bg-white/10 text-white shadow-sm' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
                            >
                                <t.icon className="w-3.5 h-3.5" /> {t.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Content Area - Designed to fit screen */}
                <div className="flex-1 min-h-0">
                    {activeTab === 1 && <LayoutClassic />}
                    {activeTab === 2 && <LayoutTriColumn />}
                    {activeTab === 3 && <LayoutHorizontal />}
                </div>
            </div>
            
            {/* Add minimal CSS for scrollbar if needed in tiny screens */}
            <style jsx global>{`
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 4px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.2); }
            `}</style>
        </div>
    )
}

// ==========================================
// COMPONENTES MODULARES COMPACTOS
// ==========================================

const Shared = {
    Inputs: () => (
        <div className="space-y-4">
            <div className="space-y-1.5">
                <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">Produto Selecionado</label>
                <button className="w-full flex justify-between items-center bg-[#000] border border-white/[0.08] rounded h-8 px-2.5 text-xs text-[#ededed] hover:border-white/20 transition-colors cursor-pointer">
                    <span className="flex items-center gap-2 truncate"><Package className="w-3.5 h-3.5 text-white/40 shrink-0" /> Teclado Mecânico RGB</span>
                    <ChevronDown className="w-3.5 h-3.5 text-white/40 shrink-0" />
                </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">Volume Alvo</label>
                    <input type="text" defaultValue="150" className="w-full bg-[#000] border border-white/[0.08] rounded h-8 px-2.5 text-xs text-[#ededed] font-mono focus:border-[#0070f3]/50 outline-none transition-colors" />
                </div>
                <div className="space-y-1.5">
                    <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">CMV Un.</label>
                    <div className="relative">
                        <span className="absolute left-2.5 top-2 text-white/30 text-[10px] font-mono">R$</span>
                        <input type="text" defaultValue="30.00" className="w-full bg-[#000] border border-white/[0.08] rounded h-8 pl-7 text-xs text-[#ededed] font-mono focus:border-[#0070f3]/50 outline-none transition-colors" />
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">Budget Ads</label>
                    <div className="relative">
                        <span className="absolute left-2.5 top-2 text-white/30 text-[10px] font-mono">R$</span>
                        <input type="text" defaultValue="500.00" className="w-full bg-[#000] border border-white/[0.08] rounded h-8 pl-7 text-xs text-[#ededed] font-mono focus:border-[#0070f3]/50 outline-none transition-colors" />
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">Outros Custos</label>
                    <div className="relative">
                        <span className="absolute left-2.5 top-2 text-white/30 text-[10px] font-mono">R$</span>
                        <input type="text" defaultValue="100.00" className="w-full bg-[#000] border border-white/[0.08] rounded h-8 pl-7 text-xs text-[#ededed] font-mono focus:border-[#0070f3]/50 outline-none transition-colors" />
                    </div>
                </div>
            </div>
        </div>
    ),
    History: () => (
        <div className="grid grid-cols-2 gap-2 h-full content-start">
            <div className="bg-[#000] p-2.5 rounded border border-white/[0.08]">
                <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Estoque Atual</p>
                <p className="text-[#ededed] font-mono text-xs font-medium">420 un</p>
            </div>
            <div className="bg-[#000] p-2.5 rounded border border-white/[0.08]">
                <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Vendido (7D)</p>
                <p className="text-[#ededed] font-mono text-xs font-medium">84 un</p>
            </div>
            <div className="bg-[#000] p-2.5 rounded border border-white/[0.08]">
                <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Ticket Médio</p>
                <p className="text-[#ededed] font-mono text-xs font-medium">R$ 98.50</p>
            </div>
            <div className="bg-[#000] p-2.5 rounded border border-white/[0.08]">
                <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Receita Bruta (7D)</p>
                <p className="text-[#4ade80]/80 font-mono text-xs font-medium">R$ 8.274</p>
            </div>
        </div>
    ),
    Marketplaces: () => (
        <div className="space-y-2 h-full flex flex-col">
            <div className="flex bg-[#000] p-1 rounded border border-white/[0.08] shrink-0">
                <button className="flex-1 py-1 text-[10px] text-[#ededed] font-medium bg-white/10 rounded-sm shadow-sm">Manter Margem</button>
                <button className="flex-1 py-1 text-[10px] text-white/40 font-medium hover:text-white transition-colors">Comparar</button>
            </div>
            <div className="space-y-1.5 flex-1 overflow-y-auto custom-scrollbar pr-1">
                {[
                    { name: 'Shopee', val: '108,00', color: 'text-[#f5a623]' },
                    { name: 'Mercado Livre', val: '104,50', color: 'text-yellow-400' },
                    { name: 'Magalu', val: '102,00', color: 'text-[#0070f3]' },
                ].map((mkt, idx) => (
                    <div key={idx} className="flex justify-between items-center bg-[#000] p-2 rounded border border-white/[0.05] hover:border-white/[0.1] transition-colors">
                        <span className="text-xs text-white/80 flex items-center gap-2"><span className={`w-1.5 h-1.5 rounded-full ${mkt.color.replace('text-', 'bg-')}`} /> {mkt.name}</span>
                        <span className="font-mono text-[#ededed] text-xs"><span className="text-white/30 mr-1">R$</span>{mkt.val}</span>
                    </div>
                ))}
            </div>
        </div>
    ),
    DREList: () => (
        <div className="space-y-0 relative z-10 flex-1 flex flex-col justify-center">
            <div className="flex justify-between items-center py-2 border-b border-white/[0.08]">
                <span className="text-white/80 font-medium text-xs">Receita Bruta Estimada</span>
                <span className="text-[#ededed] font-mono font-medium text-xs">R$ 15.000,00</span>
            </div>
            {[
                { label: "Comissão Marketplace (16%)", value: "- 2.400,00" },
                { label: "Frete Transportadora", value: "- 3.000,00" },
                { label: "Impostos Incidentes (8%)", value: "- 1.200,00" },
                { label: "CMV Total das Unidades", value: "- 4.500,00" },
                { label: "Investimento em Ads", value: "- 500,00" },
                { label: "Custos Adicionais", value: "- 100,00" },
            ].map((item, idx) => (
                <div key={idx} className="flex justify-between items-center py-2 text-xs border-b border-white/[0.08] hover:bg-white/[0.02] px-1 -mx-1 rounded transition-colors group">
                    <span className="text-white/50 group-hover:text-white/70 transition-colors">{item.label}</span>
                    <span className="text-[#f43f5e]/80 font-mono tabular-nums">{item.value}</span>
                </div>
            ))}
        </div>
    ),
    DREFooter: () => (
        <div className="mt-4 bg-[#000] border border-[#4ade80]/30 rounded-lg p-3 flex justify-between items-center relative z-10 shadow-[0_0_15px_rgba(74,222,128,0.05)] shrink-0">
            <div>
                <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Receita Bruta Total</p>
                <p className="text-white/80 text-sm font-mono">R$ 15.000,00</p>
            </div>
            <div className="text-right">
                <p className="text-[#4ade80]/60 text-[9px] uppercase tracking-widest font-bold mb-0.5 flex items-center justify-end gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse" /> Lucro Líquido
                </p>
                <p className="text-[#4ade80] text-xl font-mono font-bold">R$ 3.900,00</p>
            </div>
        </div>
    )
}

// ==========================================
// OS 3 LAYOUTS COMPACTOS (NO-SCROLL)
// ==========================================

// 1. Clássico Original (Proporção 5:7)
function LayoutClassic() {
    return (
        <div className="grid grid-cols-12 gap-6 h-full animate-in fade-in zoom-in-95 duration-300 pb-4">
            {/* Coluna Esquerda: Configurações */}
            <div className="col-span-5 flex flex-col gap-4 h-full">
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-4 flex flex-col shadow-sm">
                    <h2 className="text-[#ededed] font-medium text-xs mb-4 flex items-center gap-1.5"><Settings2 className="w-3.5 h-3.5 text-white/40" /> Parâmetros Base</h2>
                    <Shared.Inputs />
                </div>
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-4 flex flex-col shadow-sm">
                    <h2 className="text-[#ededed] font-medium text-xs mb-3 flex items-center gap-1.5"><History className="w-3.5 h-3.5 text-white/40" /> Histórico Recente</h2>
                    <Shared.History />
                </div>
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-4 flex flex-col flex-1 min-h-0 shadow-sm">
                    <h2 className="text-[#ededed] font-medium text-xs mb-3 flex items-center gap-1.5"><Store className="w-3.5 h-3.5 text-white/40" /> Presença em Canais</h2>
                    <Shared.Marketplaces />
                </div>
            </div>
            
            {/* Coluna Direita: O Simulador */}
            <div className="col-span-7 h-full">
                <div className="h-full bg-[#0a0a0a] border border-[#4ade80]/20 rounded-xl p-6 shadow-2xl relative flex flex-col">
                    <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-[#4ade80]/5 rounded-full blur-[100px] pointer-events-none" />
                    
                    <h2 className="text-[#ededed] font-medium text-xs mb-6 flex items-center gap-1.5 relative z-10"><DollarSign className="w-3.5 h-3.5 text-white/40" /> DRE Projetado</h2>

                    <div className="flex justify-between items-end mb-4 relative z-10 border-b border-white/[0.08] pb-6">
                        <div>
                            <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold block mb-1.5">Preço a Praticar</label>
                            <div className="relative">
                                <span className="absolute left-3 top-2.5 text-white/30 text-sm font-mono">R$</span>
                                <input type="text" defaultValue="100.00" className="w-40 bg-[#000] border border-white/[0.08] rounded-lg h-10 pl-9 text-lg text-[#0070f3] font-mono font-bold outline-none focus:border-[#0070f3]/50 transition-colors" />
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Margem Operacional</p>
                            <div className="text-4xl text-[#4ade80] font-mono font-black tabular-nums drop-shadow-[0_0_10px_rgba(74,222,128,0.2)]">26.0%</div>
                        </div>
                    </div>

                    <Shared.DREList />
                    <Shared.DREFooter />
                </div>
            </div>
        </div>
    )
}

// 2. Grade Três Colunas (Proporção 4:4:4)
function LayoutTriColumn() {
    return (
        <div className="grid grid-cols-3 gap-6 h-full animate-in fade-in zoom-in-95 duration-300 pb-4">
            {/* Coluna 1 */}
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 flex flex-col h-full gap-6 shadow-sm">
                <div>
                    <h2 className="text-[#ededed] font-medium text-xs mb-4 flex items-center gap-1.5"><Settings2 className="w-3.5 h-3.5 text-white/40" /> Inputs</h2>
                    <Shared.Inputs />
                </div>
                <div className="flex-1 flex flex-col min-h-0 border-t border-white/[0.08] pt-6">
                    <h2 className="text-[#ededed] font-medium text-xs mb-4 flex items-center gap-1.5"><Store className="w-3.5 h-3.5 text-white/40" /> Canais</h2>
                    <Shared.Marketplaces />
                </div>
            </div>
            
            {/* Coluna 2 */}
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 flex flex-col h-full gap-6 shadow-sm">
                <div>
                    <h2 className="text-[#ededed] font-medium text-xs mb-4 flex items-center gap-1.5"><History className="w-3.5 h-3.5 text-white/40" /> Histórico Operacional</h2>
                    <Shared.History />
                </div>
                <div className="flex-1 border border-white/[0.05] rounded-lg bg-[#050505] flex items-center justify-center p-4 relative overflow-hidden group">
                    <div className="absolute inset-0 bg-[linear-gradient(45deg,transparent_25%,rgba(255,255,255,0.02)_50%,transparent_75%,transparent_100%)] bg-[length:20px_20px] pointer-events-none" />
                    <div className="text-center relative z-10 w-full">
                        <p className="text-white/30 text-[10px] uppercase tracking-widest font-bold mb-4">Volume Projetado vs Realizado</p>
                        <div className="flex items-end justify-center gap-2 h-24 opacity-60 px-4">
                            {[40, 60, 45, 80, 50, 75, 100].map((h, i) => <div key={i} className={`w-full rounded-t-sm transition-all duration-1000 ${i === 6 ? 'bg-[#0070f3]' : 'bg-white/10'}`} style={{height: `${h}%`}} />)}
                        </div>
                    </div>
                </div>
            </div>

            {/* Coluna 3 */}
            <div className="bg-[#0a0a0a] border border-[#4ade80]/20 rounded-xl p-5 h-full relative flex flex-col shadow-2xl">
                <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-[#4ade80]/5 rounded-full blur-[80px] pointer-events-none" />
                <h2 className="text-[#ededed] font-medium text-xs mb-6 flex items-center gap-1.5 relative z-10"><DollarSign className="w-3.5 h-3.5 text-white/40" /> Saída (DRE)</h2>
                
                <div className="flex justify-between items-end mb-4 relative z-10 border-b border-white/[0.08] pb-4">
                    <div className="text-left">
                        <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Preço</p>
                        <div className="text-xl text-[#0070f3] font-mono font-bold tabular-nums">R$ 100.00</div>
                    </div>
                    <div className="text-right">
                        <p className="text-white/40 text-[9px] uppercase tracking-widest font-bold mb-0.5">Margem</p>
                        <div className="text-2xl text-[#4ade80] font-mono font-black tabular-nums">26.0%</div>
                    </div>
                </div>
                <Shared.DREList />
                <Shared.DREFooter />
            </div>
        </div>
    )
}

// 3. Divisão Horizontal (Top/Bottom)
function LayoutHorizontal() {
    return (
        <div className="flex flex-col gap-6 h-full animate-in fade-in zoom-in-95 duration-300 pb-4">
            {/* Metade Superior: Entradas e Contexto */}
            <div className="grid grid-cols-3 gap-6 shrink-0" style={{ height: '40%' }}>
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-center shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-[#0070f3]/50" />
                    <h2 className="text-[#ededed] font-medium text-xs mb-4 flex items-center gap-1.5"><Settings2 className="w-3.5 h-3.5 text-[#0070f3]/80" /> Inputs Operacionais</h2>
                    <Shared.Inputs />
                </div>
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-center shadow-sm">
                    <h2 className="text-[#ededed] font-medium text-xs mb-4 flex items-center gap-1.5"><History className="w-3.5 h-3.5 text-white/40" /> Histórico Recente</h2>
                    <Shared.History />
                </div>
                <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-5 flex flex-col shadow-sm">
                    <h2 className="text-[#ededed] font-medium text-xs mb-3 flex items-center gap-1.5"><Store className="w-3.5 h-3.5 text-white/40" /> Estratégia de Canais</h2>
                    <Shared.Marketplaces />
                </div>
            </div>

            {/* Metade Inferior: Output Gigante */}
            <div className="flex-1 bg-[#0a0a0a] border border-[#4ade80]/20 rounded-xl p-6 relative flex flex-col shadow-2xl overflow-hidden">
                <div className="absolute top-1/2 right-1/4 w-[600px] h-[200px] bg-[#4ade80]/5 rounded-full blur-[100px] pointer-events-none -translate-y-1/2" />
                
                <div className="flex justify-between items-center mb-4 relative z-10 border-b border-white/[0.08] pb-4 shrink-0">
                    <h2 className="text-[#ededed] font-medium text-xs flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5 text-white/40" /> DRE Unificado</h2>
                    <div className="flex items-center gap-8">
                        <div className="flex items-center gap-3">
                            <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">Preço Praticado</label>
                            <input type="text" defaultValue="R$ 100.00" className="w-28 bg-[#000] border border-white/[0.08] rounded h-8 px-2 text-sm text-[#0070f3] font-mono font-bold outline-none text-right focus:border-[#0070f3]/50 transition-colors" />
                        </div>
                        <div className="text-right flex items-center gap-3">
                            <label className="text-white/40 text-[9px] uppercase tracking-widest font-bold">Margem</label>
                            <div className="text-3xl text-[#4ade80] font-mono font-black tabular-nums drop-shadow-[0_0_10px_rgba(74,222,128,0.2)]">26.0%</div>
                        </div>
                    </div>
                </div>

                <div className="flex-1 grid grid-cols-2 gap-10 relative z-10 items-center">
                    <div className="flex flex-col h-full justify-center">
                        <Shared.DREList />
                    </div>
                    <div className="flex flex-col justify-center border-l border-white/[0.08] pl-10 h-full">
                        <h3 className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-4">Sumário Financeiro</h3>
                        <div className="space-y-6">
                            <div>
                                <p className="text-white/40 text-xs mb-1">Receita Bruta Esperada</p>
                                <p className="text-[#ededed] text-2xl font-mono">R$ 15.000,00</p>
                            </div>
                            <div className="border-t border-white/[0.08] pt-6">
                                <p className="text-[#4ade80]/60 text-xs mb-1 flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse" /> Lucro Líquido Absorvido
                                </p>
                                <p className="text-[#4ade80] text-5xl font-mono font-bold tracking-tighter drop-shadow-[0_0_15px_rgba(74,222,128,0.15)]">R$ 3.900,00</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
