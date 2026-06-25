"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Brain, TrendingUp, Activity } from "lucide-react"

interface Props {
    product: any;
    isOpen: boolean;
    onOpenChange: (o: boolean) => void;
}

export function StrategySheetV1({ product, isOpen, onOpenChange }: Props) {
    if (!product) return null;

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-[600px] overflow-y-auto px-8 py-8 border-l border-white/[0.08] bg-[#000000] text-[#ededed]">
                <SheetHeader className="pb-6 border-b border-white/[0.08]">
                    <div className="flex items-center justify-between mb-2">
                        <Badge variant="outline" className="bg-transparent text-white/50 border-white/10 px-2 py-0.5 text-[10px] uppercase font-bold tracking-widest">
                            Curva {product.abc}
                        </Badge>
                        <Badge variant="secondary" className="bg-[#0070f3]/10 text-[#0070f3] border-none font-bold uppercase tracking-widest text-[10px]">
                            Monitorado
                        </Badge>
                    </div>
                    <SheetTitle className="text-2xl font-bold tracking-tight text-[#ededed]">
                        {product.name}
                    </SheetTitle>
                    <SheetDescription className="text-sm mt-1">
                        <span className="font-mono text-white/40 bg-white/5 px-1.5 py-0.5 rounded text-xs mr-2 border border-white/[0.08]">{product.sku}</span>
                    </SheetDescription>
                </SheetHeader>

                <div className="space-y-8 mt-8">
                    {/* AI Insight - Minimal */}
                    <div>
                        <h4 className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-3 flex items-center gap-2">
                            <Brain className="w-3.5 h-3.5 text-[#0070f3]" />
                            Diagnóstico da Inteligência
                        </h4>
                        <p className="text-sm text-white/80 leading-relaxed font-sans">
                            Demanda estável com leve viés de alta para os próximos 30 dias. O estoque atual cobre perfeitamente o tempo de ressuprimento. Nenhuma ação imediata necessária.
                        </p>
                    </div>

                    {/* KPIs - Minimal List */}
                    <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Estoque Atual</p>
                            <p className="text-2xl font-bold text-[#ededed] tabular-nums font-mono">
                                {product.stock} <span className="text-sm font-normal text-white/40 font-sans">un</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Cobertura</p>
                            <p className="text-2xl font-bold text-[#4ade80] tabular-nums font-mono">
                                30 <span className="text-sm font-normal text-white/40 font-sans">dias</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Decisão Sugerida</p>
                            <p className="text-sm font-bold text-[#ededed] mt-1 flex items-center gap-1.5 font-sans">
                                <TrendingUp className="w-4 h-4 text-[#4ade80]" />
                                Importar Normal
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Timing do Pedido</p>
                            <p className="text-sm font-bold text-[#0070f3] mt-1 font-sans">
                                Aguardar (15d)
                            </p>
                        </div>
                    </div>

                    {/* Chart Area */}
                    <div className="pt-6 border-t border-white/[0.08]">
                        <div className="flex items-center justify-between mb-4">
                            <h4 className="text-[10px] uppercase font-bold tracking-widest text-white/40 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" />
                                Projeção de Demanda
                            </h4>
                            <span className="text-[10px] bg-[#0a0a0a] border border-white/[0.08] text-white/50 px-2 py-0.5 rounded font-bold">30D</span>
                        </div>
                        <div className="h-48 bg-[#0a0a0a] rounded-xl border border-white/[0.08] flex items-center justify-center relative overflow-hidden">
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200px] h-[200px] bg-white/5 rounded-full blur-[70px] pointer-events-none" />
                            <span className="text-xs text-white/30 font-mono relative z-10">[Gráfico Recharts Aqui]</span>
                        </div>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    )
}
