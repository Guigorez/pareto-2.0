'use client'

import { useState } from 'react'
import { InventoryBrutalism } from './_components/InventoryBrutalism'
import { InventoryFloatingHUD } from './_components/InventoryFloatingHUD'
import { InventoryAsymmetry } from './_components/InventoryAsymmetry'

export default function SandboxInventoryPage() {
    const [activeTab, setActiveTab] = useState<'brutalism' | 'hud' | 'asymmetry'>('hud')

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/20">
            {/* Vercel-style Sandbox Header */}
            <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#000000]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between">
                <div>
                    <h1 className="text-sm font-semibold tracking-tight text-[#ededed]">Design Sandbox</h1>
                    <p className="text-xs text-white/40">Inventory Topologies (Anti-Safe Harbor)</p>
                </div>
                <div className="flex bg-[#0a0a0a] border border-white/[0.08] p-1 rounded-lg">
                    {(['brutalism', 'hud', 'asymmetry'] as const).map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-all ${
                                activeTab === tab 
                                ? 'bg-white/10 text-white shadow-sm' 
                                : 'text-white/40 hover:text-white/80 hover:bg-white/5'
                            }`}
                        >
                            {tab === 'brutalism' && 'Data Brutalism'}
                            {tab === 'hud' && 'Floating HUD'}
                            {tab === 'asymmetry' && '90/10 Asymmetry'}
                        </button>
                    ))}
                </div>
            </header>

            <main>
                {activeTab === 'brutalism' && <InventoryBrutalism />}
                {activeTab === 'hud' && <InventoryFloatingHUD />}
                {activeTab === 'asymmetry' && <InventoryAsymmetry />}
            </main>
        </div>
    )
}
