'use client'

import React, { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CatalogExplorer } from '@/components/modules/purchases/CatalogExplorer'
import TaxesManager from '@/components/modules/purchases/TaxesManager'
import { Package, Receipt } from 'lucide-react'
import { PageShell, PageHeader } from '@/components/layout/page'
import { UnderlineTabs, type UnderlineTabItem } from '@/components/ui/tabs'

const CATALOG_TABS: UnderlineTabItem[] = [
    { id: 'produtos', label: 'Produtos & SKUs', icon: Package },
    { id: 'tributos', label: 'Tributos & NCMs', icon: Receipt },
]

function CatalogContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const rawTab = searchParams.get('tab') || 'produtos'

    // Redirecionamento de compatibilidade caso alguém acesse URLs legadas de fábricas/moldes no catálogo
    useEffect(() => {
        if (rawTab === 'fabricas') {
            router.replace('/compras/fabricas?tab=fabricas')
        } else if (rawTab === 'moldes') {
            router.replace('/compras/fabricas?tab=moldes')
        }
    }, [rawTab, router])

    const currentTab = rawTab === 'tributos' ? 'tributos' : 'produtos'

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`/compras/catalogo?${params.toString()}`)
    }

    return (
        <PageShell className="space-y-5 sm:space-y-6">
            <PageHeader 
                title="Produtos & Catálogo" 
                subtitle="Fichas técnicas de SKUs, dimensões logísticas (CBM) e alíquotas fiscais por NCM."
            />

            <UnderlineTabs
                tabs={CATALOG_TABS}
                activeTab={currentTab}
                onTabChange={handleTabChange}
            />

            <div className="w-full">
                {currentTab === 'produtos' && (
                    <div className="animate-page-enter">
                        <CatalogExplorer />
                    </div>
                )}

                {currentTab === 'tributos' && (
                    <div className="animate-page-enter">
                        <TaxesManager />
                    </div>
                )}
            </div>
        </PageShell>
    )
}

export default function CatalogPage() {
    return (
        <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Carregando catálogo de produtos...</div>}>
            <CatalogContent />
        </Suspense>
    )
}
