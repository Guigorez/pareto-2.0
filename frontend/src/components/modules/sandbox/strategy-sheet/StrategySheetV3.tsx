"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Brain, TrendingUp, Activity, Box } from "lucide-react"

interface Props {
    product: any;
    isOpen: boolean;
    onOpenChange: (o: boolean) => void;
}

export function StrategySheetV3({ product, isOpen, onOpenChange }: Props) {
    if (!product) return null;

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-[650px] overflow-y-auto p-0 border-l border-white/[0.08] bg-[#050505] shadow-2xl">
                
                {/* Darker Header Context with Glow */}
                <div className="bg-[#000000] px-8 pt-10 pb-12 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-white/5 rounded-full blur-[100px] pointer-events-none" />
                    
                    <div className="flex items-center justify-between mb-4 relative z-10">
                        <Badge variant="outline" className="bg-transparent text-white/50 border-white/10 px-2 py-0.5 text-[10px] uppercase font-bold tracking-widest">
                            Curva {product.abc}
                        </Badge>
                        <Badge variant="secondary" className="bg-[#4ade80]/10 text-[#4ade80] border-none font-bold uppercase tracking-widest text-[10px]">
                            Estoque Saudável
                        </Badge>
                    </div>
                    <SheetTitle className="text-3xl font-bold tracking-tight text-[#ededed] mb-2 relative z-10 font-sans">
                        {product.name}
                    </SheetTitle>
                    <SheetDescription className="text-white/50 flex items-center gap-3 relative z-10">
                        <span className="font-mono text-white/60 bg-white/5 border border-white/[0.08] px-2 py-1 rounded text-xs">{product.sku}</span>
                        <span className="flex items-center gap-1.5 text-sm font-sans">
                            <Box className="w-4 h-4 text-white/30" />
                            {product.stock} un físicas
                        </span>
                    </SheetDescription>
                </div>

                {/* Main Content Area */}
                <div className="px-8 pb-8 space-y-8">
                    
                    {/* Floating Insight Box pulling up over the header line slightly */}
                    <div className="bg-[#0a0a0a] p-5 rounded-2xl border border-white/[0.08] shadow-2xl -mt-6 relative z-20 hover:border-white/20 transition-all">
                        <h4 className="text-[10px] uppercase font-bold tracking-widest text-[#0070f3] mb-2 flex items-center gap-2">
                            <Brain className="w-3.5 h-3.5" />
                            Diagnóstico da Inteligência
                        </h4>
                        <p className="text-sm text-white/80 font-sans leading-relaxed">
                            A demanda segue estável e perfeitamente balanceada com o estoque atual. O capital imobilizado está otimizado para os próximos 30 dias de operação.
                        </p>
                    </div>

                    {/* KPI Flex Row */}
                    <div className="flex flex-col md:flex-row gap-6 border-b border-white/[0.08] pb-6">
                        <div className="flex-1">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Cobertura</p>
                            <p className="text-4xl font-black text-[#ededed] tracking-tighter tabular-nums font-mono">
                                30 <span className="text-sm font-normal text-white/40 font-sans">dias</span>
                            </p>
                        </div>
                        <div className="flex-1">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-white/40 mb-1">Decisão Sugerida</p>
                            <p className="text-lg font-bold text-[#ededed] mt-1 flex items-center gap-1.5 font-sans">
                                <TrendingUp className="w-5 h-5 text-[#4ade80]" />
                                Importar Normal
                            </p>
                            <p className="text-[10px] font-bold text-white/40 mt-1 uppercase tracking-widest">Aguardar (15d)</p>
                        </div>
                    </div>

                    {/* Chart Box */}
                    <div className="pt-2">
                        <div className="flex items-center justify-between mb-4">
                            <h4 className="text-[10px] uppercase font-bold tracking-widest text-white/40 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" />
                                Projeção de Demanda
                            </h4>
                        </div>
                        <div className="h-56 bg-[#000000] rounded-2xl border border-white/[0.08] shadow-inner flex items-center justify-center relative overflow-hidden">
                            <span className="text-xs text-white/30 font-mono relative z-10">[Gráfico Recharts Aqui]</span>
                        </div>
                    </div>

                </div>
            </SheetContent>
        </Sheet>
    )
}
