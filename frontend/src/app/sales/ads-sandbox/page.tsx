'use client'

import { useState } from 'react'
import {
    LayoutGrid,
    Terminal,
    GitMerge,
    ArrowLeft,
    RefreshCcw,
} from 'lucide-react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
    useAdsDailySnapshots,
    useAdsSafetyProfiles,
} from '@/hooks/use-ads'

// Sub-components (we will create these next)
import { GalleryLayout } from '@/components/modules/sales/ads-sandbox/GalleryLayout'
import { TerminalLayout } from '@/components/modules/sales/ads-sandbox/TerminalLayout'
import { PipelineLayout } from '@/components/modules/sales/ads-sandbox/PipelineLayout'

const tabs = [
    { id: 'gallery', label: 'Master Grid', icon: LayoutGrid, description: 'The Protagonist Focus' },
    { id: 'terminal', label: 'Execution Terminal', icon: Terminal, description: 'Technical Command' },
    { id: 'pipeline', label: 'Flow Engine', icon: GitMerge, description: 'Modular Narrative' },
] as const

type TabId = (typeof tabs)[number]['id']

export default function AdsSandboxPage() {
    const [activeTab, setActiveTab] = useState<TabId>('gallery')

    const today = new Date()
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const filters = {
        start_date: monthStart.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
    }

    const {
        data: snapshots = [],
        isLoading: loadingSnapshots,
        refetch: refetchSnapshots,
    } = useAdsDailySnapshots(filters)

    const {
        data: safetyProfiles = [],
        isLoading: loadingSafety,
        refetch: refetchSafety,
    } = useAdsSafetyProfiles({ window_days: 90 })

    const isLoading = loadingSnapshots || loadingSafety

    const handleRefresh = () => {
        void refetchSnapshots()
        void refetchSafety()
    }

    return (
        <div className="min-h-screen bg-white font-sans text-[#171717] selection:bg-[#f2f2f2]">
            {/* Header / Nav Switcher */}
            <header className="sticky top-0 z-50 w-full border-b border-[#ebebeb] bg-white/80 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6">
                    <div className="flex items-center gap-8">
                        <Link
                            href="/sales/ads"
                            className="flex items-center gap-2 text-sm font-medium text-[#666666] transition-colors hover:text-[#171717]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            Back to Production
                        </Link>
                        <nav className="hidden h-10 items-center gap-1 rounded-full bg-[#fafafa] p-1 shadow-[0_0_0_1px_rgba(0,0,0,0.08)] md:flex">
                            {tabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        'flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-all duration-200',
                                        activeTab === tab.id
                                            ? 'bg-white text-[#171717] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_0_0_1px_rgba(0,0,0,0.08)]'
                                            : 'text-[#666666] hover:text-[#171717]'
                                    )}
                                >
                                    <tab.icon className="h-3.5 w-3.5" />
                                    {tab.label}
                                </button>
                            ))}
                        </nav>
                    </div>

                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 rounded-md text-[#666666] hover:bg-[#fafafa]"
                            onClick={handleRefresh}
                        >
                            <RefreshCcw className="mr-2 h-3.5 w-3.5" />
                            Sync Data
                        </Button>
                        <div className="h-4 w-px bg-[#ebebeb]" />
                        <div className="text-xs font-medium uppercase tracking-[0.1em] text-[#666666]">
                            Sandbox Mode
                        </div>
                    </div>
                </div>
            </header>

            {/* Content Area */}
            <main className="mx-auto max-w-[1200px] px-6 py-12">
                {isLoading ? (
                    <div className="flex h-[40vh] items-center justify-center">
                        <div className="flex flex-col items-center gap-4">
                            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#171717] border-t-transparent" />
                            <p className="text-sm font-medium text-[#666666]">Building the experience...</p>
                        </div>
                    </div>
                ) : (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 fill-mode-both">
                        {activeTab === 'gallery' && (
                            <GalleryLayout snapshots={snapshots} safetyProfiles={safetyProfiles} />
                        )}
                        {activeTab === 'terminal' && (
                            <TerminalLayout snapshots={snapshots} safetyProfiles={safetyProfiles} />
                        )}
                        {activeTab === 'pipeline' && (
                            <PipelineLayout snapshots={snapshots} safetyProfiles={safetyProfiles} />
                        )}
                    </div>
                )}
            </main>
        </div>
    )
}
