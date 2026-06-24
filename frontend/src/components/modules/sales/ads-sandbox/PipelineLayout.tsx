'use client'

import { TableVisual } from './tables/TableVisual'
import { ChevronDown } from 'lucide-react'

export function PipelineLayout() {
    return (
        <div className="relative min-h-screen py-8">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-1/4 -z-10 h-[600px] w-[600px] rounded-full bg-[#0070f3]/10 blur-[120px]" />
            <div className="absolute bottom-0 right-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-[#f43f5e]/10 blur-[120px]" />

            {/* Fullscreen Table Wrapper */}
            <div className="rounded-[32px] border border-white/[0.08] bg-[#0a0a0a]/60 backdrop-blur-2xl p-4 shadow-2xl mb-32">
                <TableVisual />
            </div>

            {/* Floating Island Command Bar */}
            <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50">
                <div className="flex items-center gap-2 p-2 rounded-full bg-white/5 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
                    {/* Date Selector */}
                    <button className="flex items-center gap-2 pl-4 pr-3 py-2 rounded-full hover:bg-white/5 transition-colors">
                        <span className="text-white/40 text-xs">📅</span>
                        <span className="text-xs font-mono font-bold text-[#ededed]">18 Jun - 24 Jun</span>
                        <ChevronDown className="h-3 w-3 text-white/40" />
                    </button>

                    <div className="h-6 w-px bg-white/10 mx-2" />

                    {/* Actions */}
                    <button className="px-5 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest text-[#f43f5e] hover:bg-[#f43f5e]/10 transition-colors">
                        Excluir
                    </button>
                    <button className="px-5 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest text-white/70 hover:text-white hover:bg-white/10 transition-colors">
                        Exportar
                    </button>
                    <button className="px-6 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest bg-white text-black hover:bg-white/90 shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all">
                        Novo Planejamento
                    </button>
                </div>
            </div>
        </div>
    )
}
