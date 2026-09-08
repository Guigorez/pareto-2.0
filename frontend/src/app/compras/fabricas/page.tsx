'use client'

import React, { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FactoriesExplorer } from '@/components/modules/purchases/FactoriesExplorer'
import { Factory, Wrench } from 'lucide-react'
import { PageShell, PageHeader } from '@/components/layout/page'
import { UnderlineTabs, type UnderlineTabItem } from '@/components/ui/tabs'

const FACTORIES_TABS: UnderlineTabItem[] = [
    { id: 'fabricas', label: 'Fábricas & Fornecedores', icon: Factory },
    { id: 'moldes', label: 'Moldes Industriais', icon: Wrench },
]

function FactoriesContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const currentTab = searchParams.get('tab') || 'fabricas'

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`/compras/fabricas?${params.toString()}`)
    }

    return (
        <PageShell className="space-y-5 sm:space-y-6">
            <PageHeader 
                title="Fábricas & Sourcing" 
                subtitle="Gestão de fornecedores industriais, portos de embarque e moldes sob custódia."
            />

            <UnderlineTabs
                tabs={FACTORIES_TABS}
                activeTab={currentTab}
                onTabChange={handleTabChange}
            />

            <div className="w-full">
                {currentTab === 'fabricas' && (
                    <div className="animate-page-enter">
                        <FactoriesExplorer initialTab="products" hideHeader={true} />
                    </div>
                )}

                {currentTab === 'moldes' && (
                    <div className="animate-page-enter">
                        <FactoriesExplorer initialTab="molds" hideHeader={true} />
                    </div>
                )}
            </div>
        </PageShell>
    )
}

export default function FactoriesPage() {
    return (
        <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Carregando parceiros e moldes...</div>}>
            <FactoriesContent />
        </Suspense>
    )
}
