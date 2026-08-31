'use client'

import React, { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CatalogExplorer } from '@/components/modules/purchases/CatalogExplorer'
import { FactoriesExplorer } from '@/components/modules/purchases/FactoriesExplorer'
import { Package, Factory, Wrench, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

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
        <div className="min-h-dvh bg-[#FDFDFD] p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
            {/* Top Navigation Breadcrumb & Header */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                            <span>Importação</span>
                            <ChevronRight size={12} />
                            <span className="text-foreground">Sourcing & Cadastros</span>
                        </div>
                        <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                            Catálogos & Sourcing
                        </h1>
                        <p className="text-xs text-muted-foreground mt-1">
                            Gestão centralizada de produtos (SKUs), fornecedores de manufatura na China e catálogo de moldes industriais.
                        </p>
                    </div>

                    {/* Unified Tabs Bar */}
                    <div className="flex items-center bg-muted/40 p-1 rounded-xl border border-border/80 gap-1 shrink-0">
                        <button
                            onClick={() => handleTabChange('produtos')}
                            className={cn(
                                "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer",
                                currentTab === 'produtos'
                                    ? "bg-white dark:bg-zinc-900 text-foreground shadow-2xs font-bold"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                            )}
                        >
                            <Package className="w-3.5 h-3.5 text-blue-500" />
                            <span>Produtos & SKUs</span>
                        </button>

                        <button
                            onClick={() => handleTabChange('fabricas')}
                            className={cn(
                                "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer",
                                currentTab === 'fabricas'
                                    ? "bg-white dark:bg-zinc-900 text-foreground shadow-2xs font-bold"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                            )}
                        >
                            <Factory className="w-3.5 h-3.5 text-primary" />
                            <span>Fábricas & Fornecedores</span>
                        </button>

                        <button
                            onClick={() => handleTabChange('moldes')}
                            className={cn(
                                "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer",
                                currentTab === 'moldes'
                                    ? "bg-white dark:bg-zinc-900 text-foreground shadow-2xs font-bold"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                            )}
                        >
                            <Wrench className="w-3.5 h-3.5 text-amber-600" />
                            <span>Moldes Industriais</span>
                        </button>
                    </div>
                </div>
            </div>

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
        </div>
    )
}

export default function CatalogPage() {
    return (
        <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Carregando catálogos...</div>}>
            <CatalogContent />
        </Suspense>
    )
}
