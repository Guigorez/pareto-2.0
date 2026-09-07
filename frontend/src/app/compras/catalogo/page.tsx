'use client'

import React, { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CatalogExplorer } from '@/components/modules/purchases/CatalogExplorer'
import { FactoriesExplorer } from '@/components/modules/purchases/FactoriesExplorer'
import { Package, Factory, Wrench } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PageShell, PageHeader } from '@/components/layout/page'

function CatalogContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const currentTab = searchParams.get('tab') || 'produtos'

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`/compras/catalogo?${params.toString()}`)
    }

    return (
        <PageShell className="space-y-5 sm:space-y-6">
            {/* Top Navigation Header */}
            <PageHeader
                title="Catálogos"
                actions={
                    <div className="flex w-full items-center gap-0.5 rounded-lg border border-border bg-muted/40 p-0.5 shrink-0 lg:w-auto">
                        <button
                            onClick={() => handleTabChange('produtos')}
                            aria-pressed={currentTab === 'produtos'}
                            className={cn(
                                "flex min-h-11 flex-1 items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer lg:flex-none",
                                currentTab === 'produtos'
                                    ? "bg-card text-foreground shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Package className="w-3.5 h-3.5 text-blue-500" />
                            <span>Produtos & SKUs</span>
                        </button>

                        <button
                            onClick={() => handleTabChange('fabricas')}
                            aria-pressed={currentTab === 'fabricas'}
                            className={cn(
                                "flex min-h-11 flex-1 items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer lg:flex-none",
                                currentTab === 'fabricas'
                                    ? "bg-card text-foreground shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Factory className="w-3.5 h-3.5 text-primary" />
                            <span>Fábricas & Fornecedores</span>
                        </button>

                        <button
                            onClick={() => handleTabChange('moldes')}
                            aria-pressed={currentTab === 'moldes'}
                            className={cn(
                                "flex min-h-11 flex-1 items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer lg:flex-none",
                                currentTab === 'moldes'
                                    ? "bg-card text-foreground shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Wrench className="w-3.5 h-3.5 text-amber-600" />
                            <span>Moldes Industriais</span>
                        </button>
                    </div>
                }
            />

            {/* Tab Contents */}
            <div className="w-full">
                {currentTab === 'produtos' && (
                    <div className="animate-in fade-in duration-200">
                        <CatalogExplorer />
                    </div>
                )}

                {currentTab === 'fabricas' && (
                    <div className="animate-in fade-in duration-200">
                        <FactoriesExplorer initialTab="products" hideHeader={true} />
                    </div>
                )}

                {currentTab === 'moldes' && (
                    <div className="animate-in fade-in duration-200">
                        <FactoriesExplorer initialTab="molds" hideHeader={true} />
                    </div>
                )}
            </div>
        </PageShell>
    )
}

export default function CatalogPage() {
    return (
        <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Carregando catálogos...</div>}>
            <CatalogContent />
        </Suspense>
    )
}
