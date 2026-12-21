'use client'

import { Suspense, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { MessageSquare, Package, Plus, Scale, Ship, SlidersHorizontal, Warehouse } from 'lucide-react'
import { CatalogExplorer, type CatalogExplorerHandle } from '@/components/modules/purchases/CatalogExplorer'
import TaxesManager from '@/components/modules/purchases/TaxesManager'
import { cn } from '@/lib/utils'
import { useAuroraViewportScale } from '@/features/operacoes/aurora/use-aurora-viewport-scale'
import styles from '@/features/compras/aurora/importacoes-aurora.module.css'

const CATALOG_TABS = [
    { id: 'produtos', label: 'Produtos e SKUs', icon: Package },
    { id: 'tributos', label: 'Tributos e NCMs', icon: Scale },
] as const

type CatalogTabId = (typeof CATALOG_TABS)[number]['id']

type CatalogExplorerHandleCompat = Partial<
    Record<'openCreate' | 'openNewProduct', () => void>
>

function CatalogContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const auroraScale = useAuroraViewportScale()
    const explorerRef = useRef<CatalogExplorerHandle>(null)
    const rawTab = (searchParams.get('tab') || 'produtos').toLowerCase()

    // Redirecionamento de compatibilidade caso alguém acesse URLs legadas de fábricas/moldes no catálogo
    useEffect(() => {
        if (rawTab === 'fabricas' || rawTab === 'fábricas') {
            router.replace('/compras/fabricas?tab=fabricas')
        } else if (rawTab === 'moldes') {
            router.replace('/compras/fabricas?tab=moldes')
        }
    }, [rawTab, router])

    const currentTab: CatalogTabId = rawTab === 'tributos' ? 'tributos' : 'produtos'

    const handleTabChange = (tab: CatalogTabId) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`/compras/catalogo?${params.toString()}`)
    }

    const handleNewProduct = () => {
        const explorer = explorerRef.current as CatalogExplorerHandleCompat | null
        if (typeof explorer?.openNewProduct === 'function') {
            explorer.openNewProduct()
            return
        }
        explorer?.openCreate?.()
    }

    const handleNewNcm = () => {
        window.dispatchEvent(new CustomEvent('pareto:open-new-ncm'))
    }

    return (
        <div
            className={styles.page}
            data-aurora-full-bleed="true"
            data-size={auroraScale.size}
            style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
        >
            <header className={cn(styles.coast, styles.catalogCoast)}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/catalogo-claro.svg)' }} />
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/catalogo-escuro.svg)' }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div className={styles.coastTitle}>
                        <h1>Catálogo</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=importacoes"
                            className={styles.teamButton}
                            title="Conversar em #importacoes"
                        >
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            <span>importacoes</span>
                        </Link>
                    </div>

                    <div className={styles.coastTools}>
                        {currentTab === 'produtos' ? (
                            <>
                                <Link
                                    href="/compras/embarques?vista=frota"
                                    className={styles.coastButton}
                                >
                                    <Ship className="size-[15px]" aria-hidden="true" />
                                    <span>Todos os embarques</span>
                                </Link>
                                <Link href="/operacoes/inventario" className={styles.coastButton}>
                                    <Warehouse className="size-[15px]" aria-hidden="true" />
                                    <span>Inventário</span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleNewProduct}
                                    className={cn(styles.coastButton, styles.coastButtonPrimary)}
                                >
                                    <Plus className="size-[15px]" aria-hidden="true" />
                                    <span>Novo Produto</span>
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={handleNewNcm}
                                    className={cn(styles.coastButton, styles.coastButtonPrimary)}
                                >
                                    <Plus className="size-[15px]" aria-hidden="true" />
                                    <span>Novo NCM</span>
                                </button>
                                <Link href="/compras/planejamento" className={styles.coastButton}>
                                    <SlidersHorizontal className="size-[15px]" aria-hidden="true" />
                                    <span>Premissas</span>
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </header>

            <div className={styles.impBody}>
                <div className={styles.inlineTabs}>
                    <div
                        className={styles.inlineTabsGroup}
                        role="tablist"
                        aria-label="Seções do catálogo"
                    >
                        {CATALOG_TABS.map((tab) => {
                            const Icon = tab.icon
                            const isActive = currentTab === tab.id
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    id={`catalog-tab-${tab.id}`}
                                    aria-selected={isActive}
                                    aria-controls={`catalog-panel-${tab.id}`}
                                    className={cn(styles.inlineTab, isActive && styles.inlineTabActive)}
                                    onClick={() => handleTabChange(tab.id)}
                                >
                                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                                    <span>{tab.label}</span>
                                </button>
                            )
                        })}
                    </div>
                </div>

                {currentTab === 'produtos' ? (
                    <div
                        role="tabpanel"
                        id="catalog-panel-produtos"
                        aria-labelledby="catalog-tab-produtos"
                        className="animate-page-enter min-w-0"
                    >
                        <CatalogExplorer ref={explorerRef} />
                    </div>
                ) : (
                    <div
                        role="tabpanel"
                        id="catalog-panel-tributos"
                        aria-labelledby="catalog-tab-tributos"
                        className="animate-page-enter min-w-0 pt-5"
                    >
                        <TaxesManager />
                    </div>
                )}
            </div>
        </div>
    )
}

export default function CatalogPage() {
    return (
        <Suspense fallback={<div className={styles.page} data-aurora-full-bleed="true" />}>
            <CatalogContent />
        </Suspense>
    )
}
