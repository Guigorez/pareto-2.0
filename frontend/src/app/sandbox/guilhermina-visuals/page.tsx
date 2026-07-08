"use client"

import { useState } from 'react'
import { AlertTriangle, Info, ArrowRight, Activity, TrendingDown, Target, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'

const ITEM = {
    produto: "Air Fryer 12 litros (SHOPEE)",
    status: 'Atencao',
    metricas: { 
        investimento: "R$ 450", 
        total_pedidos: "120", 
        ads_pedidos: "45", 
        acos: "6.1", 
        tacos: "1.7", 
        ctr: "3.59", 
        margem: "13.5" 
    },
    leitura: "ACOS hoje acima do limite, mas a margem segurou. CTR melhorou, indicando que o anúncio está atraindo, mas a conversão precisa de ajuste.",
    comparacao_dia_anterior: "Melhorou em pedidos e margem, mas o ACOS subiu. TACOS caiu, o que é bom.",
    acao_sugerida: "Ajustar lances para reduzir ACOS sem perder tração. Testar variações de preço ou oferta."
}

const TABS = [
    { id: 'v1', label: 'V1: Stripe Minimal (Aprovado)' },
    { id: 'v2', label: 'V2: Data Cards Top' },
    { id: 'v3', label: 'V3: Horizontal Flow' },
    { id: 'v4', label: 'V4: Soft Glassmorphism' },
    { id: 'v5', label: 'V5: Left Border Accent (Aprovado)' }
]

const MetricPill = ({ label, value }: { label: string, value: string }) => (
    <div className="flex flex-col">
        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-0.5">{label}</span>
        <span className="text-sm font-mono font-medium text-slate-900">{value}</span>
    </div>
)

// --- VARIAÇÃO 1: STRIPE MINIMAL (MANTIDA) ---
const Var1 = () => (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
        <div className="p-6 md:p-8 flex flex-col xl:flex-row gap-8">
            <div className="xl:w-1/3 flex flex-col justify-between border-b xl:border-b-0 xl:border-r border-slate-100 pb-8 xl:pb-0 xl:pr-8">
                <div>
                    <div className="flex items-center gap-2 text-amber-500 mb-3">
                        <AlertTriangle className="w-4 h-4" />
                        <span className="text-xs font-semibold uppercase tracking-wider">Atenção</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mb-6 leading-snug">{ITEM.produto}</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest mb-1">ACOS</div>
                        <div className="text-2xl font-mono text-slate-900">{ITEM.metricas.acos}%</div>
                    </div>
                    <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest mb-1">Real MRG</div>
                        <div className="text-2xl font-mono text-slate-900">{ITEM.metricas.margem}%</div>
                    </div>
                </div>
            </div>
            
            <div className="xl:w-2/3 flex flex-col justify-center">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div>
                        <div className="text-xs font-bold text-slate-900 mb-2">Panorama de Hoje</div>
                        <p className="text-sm text-slate-600 leading-relaxed">{ITEM.leitura}</p>
                    </div>
                    <div>
                        <div className="text-xs font-bold text-slate-900 mb-2">Evolução Diária</div>
                        <p className="text-sm text-slate-600 leading-relaxed">{ITEM.comparacao_dia_anterior}</p>
                    </div>
                </div>
                
                <div className="bg-slate-50 rounded-xl p-4 flex items-center justify-between gap-6 border border-slate-100">
                    <p className="text-sm font-medium text-slate-800 leading-relaxed flex-1">
                        <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider mr-3">Decisão</span>
                        {ITEM.acao_sugerida}
                    </p>
                </div>
            </div>
        </div>
    </div>
)

// --- NOVO V2: DATA CARDS TOP ---
// Dá total ênfase às métricas no topo como "Data Cards", e a análise da IA aparece numa faixa contínua abaixo.
const Var2 = () => (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 bg-slate-50/50 border-b border-slate-100">
            <h3 className="text-xl font-bold text-slate-900 mb-6">{ITEM.produto}</h3>
            <div className="grid grid-cols-4 gap-4">
                {[{l: 'ACOS', v: ITEM.metricas.acos}, {l: 'TACOS', v: ITEM.metricas.tacos}, {l: 'CTR', v: ITEM.metricas.ctr}, {l: 'MRG', v: ITEM.metricas.margem}].map(m => (
                    <div key={m.l} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-1">{m.l}</div>
                        <div className="text-xl font-mono text-slate-800">{m.v}%</div>
                    </div>
                ))}
            </div>
        </div>
        <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-6 border-r border-slate-100 pr-8">
                <div>
                    <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                        <Activity className="w-4 h-4" /> Leitura
                    </h4>
                    <p className="text-[15px] text-slate-700 leading-relaxed">{ITEM.leitura}</p>
                </div>
                <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Comparação</h4>
                    <p className="text-[15px] text-slate-600 leading-relaxed">{ITEM.comparacao_dia_anterior}</p>
                </div>
            </div>
            <div>
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-500 mb-3">
                    <Target className="w-4 h-4" /> Ação Proposta
                </h4>
                <p className="text-[15px] text-amber-900 font-medium leading-relaxed bg-amber-50/50 border border-amber-100 p-4 rounded-xl">
                    {ITEM.acao_sugerida}
                </p>
            </div>
        </div>
    </div>
)

// --- NOVO V3: HORIZONTAL FLOW ---
// Guiando o olhar estritamente da esquerda para a direita (Produto -> Métricas -> Análise -> Ação).
const Var3 = () => (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex flex-col lg:flex-row gap-6">
        <div className="lg:w-[250px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-100 pb-6 lg:pb-0 pr-6 flex flex-col justify-center">
            <h3 className="text-lg font-bold text-slate-900 mb-4">{ITEM.produto}</h3>
            <div className="space-y-2">
                <div className="flex justify-between text-sm"><span className="text-slate-400 font-mono">ACOS</span><span className="font-medium">{ITEM.metricas.acos}%</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-400 font-mono">TACOS</span><span className="font-medium">{ITEM.metricas.tacos}%</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-400 font-mono">MRG</span><span className="font-medium">{ITEM.metricas.margem}%</span></div>
            </div>
        </div>
        
        <div className="flex-1 flex flex-col justify-center gap-4 lg:px-4">
            <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-slate-400 mt-0.5">1</div>
                <div>
                    <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Cenário</div>
                    <p className="text-sm text-slate-700 leading-relaxed">{ITEM.leitura} {ITEM.comparacao_dia_anterior}</p>
                </div>
            </div>
            
            <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0 text-amber-600 mt-0.5">2</div>
                <div>
                    <div className="text-[10px] uppercase tracking-widest text-amber-500 font-bold mb-1">Resolução</div>
                    <p className="text-sm text-amber-900 font-medium leading-relaxed">{ITEM.acao_sugerida}</p>
                </div>
            </div>
        </div>
    </div>
)

// --- NOVO V4: SOFT GLASSMORPHISM ---
// Design mais fluido, sem bordas internas duras, fundo levemente colorido que une os elementos.
const Var4 = () => (
    <div className="relative rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm">
        <div className="absolute inset-0 bg-gradient-to-br from-amber-50/50 via-white to-white pointer-events-none" />
        
        <div className="relative z-10 p-6 md:p-8">
            <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold text-slate-900">{ITEM.produto}</h3>
                <div className="flex gap-2">
                    <MetricPill label="ACOS" value={ITEM.metricas.acos} />
                    <MetricPill label="MRG" value={ITEM.metricas.margem} />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                <div className="space-y-6">
                    <div>
                        <h4 className="text-xs font-semibold text-slate-500 mb-2">Análise Inteligente</h4>
                        <p className="text-base text-slate-700 leading-relaxed">{ITEM.leitura}</p>
                    </div>
                    <div>
                        <h4 className="text-xs font-semibold text-slate-500 mb-2">Comportamento (D-1)</h4>
                        <p className="text-base text-slate-600 leading-relaxed">{ITEM.comparacao_dia_anterior}</p>
                    </div>
                </div>

                <div className="bg-white/60 backdrop-blur-sm border border-slate-200/50 rounded-2xl p-6 shadow-sm flex flex-col justify-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/10 rounded-full blur-3xl" />
                    <div className="relative z-10">
                        <div className="flex items-center gap-2 text-amber-600 mb-4">
                            <Zap className="w-5 h-5" />
                            <span className="font-bold text-sm tracking-wide">Plano de Ação</span>
                        </div>
                        <p className="text-lg text-slate-800 leading-relaxed">{ITEM.acao_sugerida}</p>
                    </div>
                </div>
            </div>
        </div>
    </div>
)

// --- VARIAÇÃO 5: LEFT BORDER ACCENT (MANTIDA) ---
const Var5 = () => (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 flex flex-col lg:flex-row gap-8 lg:items-start">
            
            <div className="lg:w-1/3">
                <h3 className="text-lg font-bold text-slate-900 mb-4">{ITEM.produto}</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-y-4 gap-x-2">
                    <MetricPill label="Invest" value={ITEM.metricas.investimento} />
                    <MetricPill label="Total Peds" value={ITEM.metricas.total_pedidos} />
                    <MetricPill label="Ads (Peds)" value={ITEM.metricas.ads_pedidos} />
                    <MetricPill label="Margem" value={ITEM.metricas.margem + "%"} />
                    <MetricPill label="ACOS" value={ITEM.metricas.acos + "%"} />
                    <MetricPill label="TACOS" value={ITEM.metricas.tacos + "%"} />
                    <MetricPill label="CTR" value={ITEM.metricas.ctr + "%"} />
                </div>
            </div>

            <div className="lg:w-1/3 space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed border-l-2 border-slate-100 pl-4">
                    <span className="font-semibold text-slate-800">Hoje:</span> {ITEM.leitura}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed border-l-2 border-slate-100 pl-4">
                    <span className="font-semibold text-slate-800">Ontem:</span> {ITEM.comparacao_dia_anterior}
                </p>
            </div>

            <div className="lg:w-1/3 relative border-l-2 border-slate-100 pl-4">
                <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-2">Ação Sugerida</div>
                <p className="text-sm text-slate-800 font-medium leading-relaxed">
                    {ITEM.acao_sugerida}
                </p>
            </div>

        </div>
    </div>
)

export default function ContainerVisuals() {
    const [activeTab, setActiveTab] = useState('v1')

    return (
        <div className="min-h-screen bg-slate-50 p-8 pb-20 font-sans">
            <div className="max-w-6xl mx-auto space-y-8">
                
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-slate-900">Container Explorations</h1>
                    <p className="text-slate-500 mt-2">Mantemos V1 e V5. Trouxe 3 opções fresquinhas e completamente diferentes!</p>
                </div>

                {/* Navigation */}
                <div className="flex flex-wrap gap-2">
                    {TABS.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                                "px-4 py-2 rounded-full text-sm font-medium transition-all",
                                activeTab === tab.id 
                                    ? "bg-slate-900 text-white shadow-md" 
                                    : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200",
                                (tab.id === 'v1' || tab.id === 'v5') && activeTab !== tab.id && "border-amber-400 text-amber-700 bg-amber-50"
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content Showcase */}
                <div className="pt-6">
                    {activeTab === 'v1' && <Var1 />}
                    {activeTab === 'v2' && <Var2 />}
                    {activeTab === 'v3' && <Var3 />}
                    {activeTab === 'v4' && <Var4 />}
                    {activeTab === 'v5' && <Var5 />}
                </div>

            </div>
        </div>
    )
}
