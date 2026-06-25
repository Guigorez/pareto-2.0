"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Brain, TrendingUp, Activity } from "lucide-react"

interface Props {
    product: any;
    isOpen: boolean;
    onOpenChange: (o: boolean) => void;
}

export function StrategySheetV2({ product, isOpen, onOpenChange }: Props) {
    if (!product) return null;

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-[700px] overflow-y-auto p-0 border-l border-white/[0.08] bg-[#000000] text-[#ededed]">
                
                {/* Header Area */}
                <div className="bg-[#050505] px-8 pt-8 pb-6 border-b border-white/[0.08]">
                    <div className="flex items-center justify-between mb-2">
                        <Badge variant="outline" className="bg-white/5 text-white/50 border-white/10 px-2 py-0.5 text-[10px] uppercase font-bold tracking-widest">
                            Curva {product.abc}
                        </Badge>
                        <Badge variant="secondary" className="bg-[#4ade80]/10 text-[#4ade80] border-none font-bold uppercase tracking-widest text-[10px]">
                            Saudável
                        </Badge>
                    </div>
                    <SheetTitle className="text-2xl font-bold tracking-tight text-[#ededed]">
                        {product.name}
                    </SheetTitle>
                    <SheetDescription className="text-sm mt-1">
                        <span className="font-mono text-white/40 bg-white/5 px-1.5 py-0.5 rounded text-xs mr-2 border border-white/[0.08]">{product.sku}</span>
                    </SheetDescription>
                </div>

                {/* Dashboard Grid Content */}
                <div className="p-8 space-y-6">
                    
                    {/* Insight Box */}
                    <div className="bg-[#0a0a0a] p-5 rounded-2xl border border-white/[0.08] shadow-xl relative overflow-hidden group hover:border-white/20 transition-all">
                        <div className="absolute left-0 top-0 w-1 h-full bg-[#0070f3]" />
                        <h4 className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-2 flex items-center gap-2">
                            <Brain className="w-3.5 h-3.5 text-[#0070f3]" />
                            Diagnóstico da Inteligência
                        </h4>
                        <p className="text-sm text-white/80 font-sans leading-relaxed">
                            Demanda estável com leve viés de alta para os próximos 30 dias. O estoque atual cobre perfeitamente o tempo de ressuprimento.
                        </p>
                    </div>

                    {/* KPI Row */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-[#0a0a0a] p-4 rounded-2xl border border-white/[0.08] shadow-xl flex flex-col items-center justify-center text-center hover:border-white/20 transition-all relative overflow-hidden">
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[150px] h-[150px] bg-[#4ade80]/5 rounded-full blur-[50px] pointer-events-none" />
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1 z-10">Cobertura</p>
                            <p className="text-3xl font-black text-[#ededed] tracking-tighter tabular-nums font-mono z-10">
                                30 <span className="text-sm font-normal text-white/40 font-sans">dias</span>
                            </p>
                        </div>
                        <div className="bg-[#0a0a0a] p-4 rounded-2xl border border-white/[0.08] shadow-xl flex flex-col items-center justify-center text-center hover:border-white/20 transition-all">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Decisão Sugerida</p>
                            <p className="text-sm font-bold text-[#ededed] mt-1 flex items-center gap-1.5 font-sans">
                                <TrendingUp className="w-4 h-4 text-[#4ade80]" />
                                Importar Normal
                            </p>
                            <p className="text-[10px] font-bold text-white/40 mt-1 uppercase tracking-widest">Aguardar (15d)</p>
                        </div>
                    </div>

                    {/* Chart Box */}
                    <div className="bg-[#0a0a0a] p-5 rounded-2xl border border-white/[0.08] shadow-xl hover:border-white/20 transition-all">
                        <div className="flex items-center justify-between mb-4">
                            <h4 className="text-[10px] uppercase font-bold tracking-widest text-white/40 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" />
                                Projeção de Demanda
                            </h4>
                        </div>
                        <div className="h-48 bg-[#050505] rounded-xl border border-white/5 flex items-center justify-center relative overflow-hidden">
                            <span className="text-xs text-white/30 font-mono relative z-10">[Gráfico Recharts Aqui]</span>
                        </div>
                    </div>

                </div>
            </SheetContent>
        </Sheet>
    )
}
