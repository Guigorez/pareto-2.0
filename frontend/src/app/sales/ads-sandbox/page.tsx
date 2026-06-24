'use client'

import { useState } from 'react'
import {
    LayoutGrid,
    Layers,
    ArrowLeft,
    RefreshCcw,
} from 'lucide-react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { LayoutA } from '@/components/modules/sales/ads-sandbox/LayoutA'
import { LayoutB } from '@/components/modules/sales/ads-sandbox/LayoutB'

const tabs = [
    { id: 'a', label: 'Opção A', icon: LayoutGrid, description: 'Vercel Clássico' },
    { id: 'b', label: 'Opção B', icon: Layers, description: 'Vercel Sem Bordas' },
] as const

type TabId = (typeof tabs)[number]['id']

export default function AdsSandboxPage() {
    const [activeTab, setActiveTab] = useState<TabId>('a')

    return (
        <div className="min-h-screen bg-black font-sans text-[#ededed] selection:bg-white/10">
            {/* Header / Nav Switcher */}
            <header className="sticky top-0 z-50 w-full border-b border-white/[0.08] bg-black/90 backdrop-blur-md">
                <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-6">
                    <div className="flex items-center gap-8">
                        <Link
                            href="/sales/ads"
                            className="flex items-center gap-2 text-sm font-medium text-white/50 transition-colors hover:text-white"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            Voltar
                        </Link>
                        <nav className="hidden h-9 items-center gap-1 rounded-lg bg-white/[0.02] border border-white/[0.08] p-1 md:flex">
                            {tabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        'flex items-center gap-2 rounded-md px-4 py-1 text-xs font-bold transition-all duration-200',
                                        activeTab === tab.id
                                            ? 'bg-white/10 text-white'
                                            : 'text-white/50 hover:text-white hover:bg-white/5'
                                    )}
                                >
                                    <tab.icon className="h-3.5 w-3.5" />
                                    {tab.label}
                                </button>
                            ))}
                        </nav>
                    </div>

                    <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/40">
                        Sandbox Visual
                    </div>
                </div>
            </header>

            {/* Content Area */}
            <main className="mx-auto max-w-[1400px] px-6 py-8">
                <div className="animate-in fade-in duration-500">
                    {activeTab === 'a' && <LayoutA />}
                    {activeTab === 'b' && <LayoutB />}
                </div>
            </main>
        </div>
    )
}
