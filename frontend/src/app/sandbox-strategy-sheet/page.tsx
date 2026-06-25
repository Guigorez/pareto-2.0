"use client";

import { useState } from "react"
import { StrategySheetV1 } from "@/components/modules/sandbox/strategy-sheet/StrategySheetV1"
import { StrategySheetV2 } from "@/components/modules/sandbox/strategy-sheet/StrategySheetV2"
import { StrategySheetV3 } from "@/components/modules/sandbox/strategy-sheet/StrategySheetV3"

const MOCK_PRODUCT = {
    id: "prod_1",
    name: "MacBook Pro M3 Max 16\"",
    sku: "APL-MBP-16-M3",
    stock: 45,
    cost: 15000,
    price: 25000,
    dailySales: 1.5,
    leadTime: 30,
    abc: "A" as const,
    trend: [1, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8]
}

export default function SandboxStrategySheetPage() {
    const [openV1, setOpenV1] = useState(false)
    const [openV2, setOpenV2] = useState(false)
    const [openV3, setOpenV3] = useState(false)

    return (
        <div className="min-h-screen bg-[#000000] p-12 text-[#ededed]">
            <div className="max-w-2xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold tracking-tight text-[#ededed]">Sandbox: Menu de Detalhamento</h1>
                    <p className="text-white/50 mt-2 font-sans">
                        Três opções visuais para o painel de estratégia de produto, seguindo estritamente as regras Dark do Vercel Design.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-4">
                    <button 
                        onClick={() => setOpenV1(true)}
                        className="bg-[#0a0a0a] border border-white/[0.08] p-6 rounded-2xl hover:border-white/20 transition-all text-left group relative overflow-hidden"
                    >
                        <h3 className="font-bold text-lg text-[#ededed] group-hover:text-white transition-colors relative z-10">Opção 1: Minimalista (Clean Vercel)</h3>
                        <p className="text-sm text-white/50 mt-1 font-sans relative z-10">Fundo #000, separadores quase invisíveis, sem usar caixas internas. Foco máximo no dado puro.</p>
                    </button>

                    <button 
                        onClick={() => setOpenV2(true)}
                        className="bg-[#0a0a0a] border border-white/[0.08] p-6 rounded-2xl hover:border-white/20 transition-all text-left group relative overflow-hidden"
                    >
                        <h3 className="font-bold text-lg text-[#ededed] group-hover:text-white transition-colors relative z-10">Opção 2: Dashboard Grid</h3>
                        <p className="text-sm text-white/50 mt-1 font-sans relative z-10">O sheet usa fundo preto absoluto, com os KPIs isolados em cartões #0a0a0a. Estrutura rígida de painel com Glows.</p>
                    </button>

                    <button 
                        onClick={() => setOpenV3(true)}
                        className="bg-[#0a0a0a] border border-white/[0.08] p-6 rounded-2xl hover:border-white/20 transition-all text-left group relative overflow-hidden"
                    >
                        <h3 className="font-bold text-lg text-[#ededed] group-hover:text-white transition-colors relative z-10">Opção 3: Contexto Destacado (Split)</h3>
                        <p className="text-sm text-white/50 mt-1 font-sans relative z-10">A parte superior usa fundo #000 com um glow intenso, cortando a aba analítica inferior (#050505) que sobrepõe a borda.</p>
                    </button>
                </div>
            </div>

            {/* Render Sheets */}
            <StrategySheetV1 product={MOCK_PRODUCT} isOpen={openV1} onOpenChange={setOpenV1} />
            <StrategySheetV2 product={MOCK_PRODUCT} isOpen={openV2} onOpenChange={setOpenV2} />
            <StrategySheetV3 product={MOCK_PRODUCT} isOpen={openV3} onOpenChange={setOpenV3} />
        </div>
    )
}
