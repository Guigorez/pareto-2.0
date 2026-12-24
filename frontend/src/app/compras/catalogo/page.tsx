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

const BUTTON_MOTION =
    'group motion-safe:transition-[background-color,border-color,color,box-shadow,transform,translate,scale]! motion-safe:duration-200! motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]! motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.97]'

const ICON_MOTION =
    'shrink-0 motion-safe:transition-[transform,translate,scale,rotate] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]'

const TAB_MOTION =
    'group motion-safe:transition-[color,background-color,transform,scale]! motion-safe:duration-200! motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]! motion-safe:active:scale-[0.97]'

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
            <header className={cn(styles.coast, styles.catalogCoast, 'group')}>
                <div
                    className={cn(
                        styles.coastVista,
                        'origin-right motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.02]',
                    )}
                    aria-hidden="true"
                >
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/catalogo-claro.svg)' }} />
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/catalogo-escuro.svg)' }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div
                        className={cn(styles.coastTitle, 'animate-slide-up')}
                        style={{ animationDelay: '20ms' }}
                    >
                        <h1>Catálogo</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=importacoes"
                            className={cn(styles.teamButton, BUTTON_MOTION)}
                            title="Conversar em #importacoes"
                        >
                            <MessageSquare
                                className={cn(ICON_MOTION, 'size-3.5 group-hover:-rotate-6')}
                                aria-hidden="true"
                            />
                            <span>importacoes</span>
                        </Link>
                    </div>

                    <div
                        key={currentTab}
                        className={cn(styles.coastTools, 'animate-enter-smooth')}
                        style={{ animationDelay: '60ms' }}
                    >
                        {currentTab === 'produtos' ? (
                            <>
                                <Link
                                    href="/compras/embarques?vista=frota"
                                    className={cn(styles.coastButton, BUTTON_MOTION)}
                                >
                                    <Ship
                                        className={cn(ICON_MOTION, 'size-[15px] group-hover:-translate-x-0.5')}
                                        aria-hidden="true"
                                    />
                                    <span>Todos os embarques</span>
                                </Link>
                                <Link
                                    href="/operacoes/inventario"
                                    className={cn(styles.coastButton, BUTTON_MOTION)}
                                >
                                    <Warehouse
                                        className={cn(ICON_MOTION, 'size-[15px] group-hover:scale-110')}
                                        aria-hidden="true"
                                    />
                                    <span>Inventário</span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleNewProduct}
                                    className={cn(
                                        styles.coastButton,
                                        styles.coastButtonPrimary,
                                        BUTTON_MOTION,
                                    )}
                                >
                                    <Plus
                                        className={cn(ICON_MOTION, 'size-[15px] group-hover:rotate-90')}
                                        aria-hidden="true"
                                    />
                                    <span>Novo Produto</span>
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={handleNewNcm}
                                    className={cn(
                                        styles.coastButton,
                                        styles.coastButtonPrimary,
                                        BUTTON_MOTION,
                                    )}
                                >
                                    <Plus
                                        className={cn(ICON_MOTION, 'size-[15px] group-hover:rotate-90')}
                                        aria-hidden="true"
                                    />
                                    <span>Novo NCM</span>
                                </button>
                                <Link
                                    href="/compras/planejamento"
                                    className={cn(styles.coastButton, BUTTON_MOTION)}
                                >
                                    <SlidersHorizontal
                                        className={cn(ICON_MOTION, 'size-[15px] group-hover:-rotate-6')}
                                        aria-hidden="true"
                                    />
                                    <span>Premissas</span>
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </header>

            <div className={styles.impBody}>
                <div
                    className={cn(styles.inlineTabs, 'animate-slide-up')}
                    style={{ animationDelay: '100ms' }}
                >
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
                                    className={cn(
                                        styles.inlineTab,
                                        TAB_MOTION,
                                        isActive && styles.inlineTabActive,
                                        isActive && 'motion-safe:after:animate-tab-indicator',
                                    )}
                                    onClick={() => handleTabChange(tab.id)}
                                >
                                    <Icon
                                        className={cn(
                                            ICON_MOTION,
                                            'size-4 group-hover:scale-110 group-active:scale-95',
                                        )}
                                        aria-hidden="true"
                                    />
                                    <span>{tab.label}</span>
                                </button>
                            )
                        })}
                    </div>
                </div>

                {currentTab === 'produtos' ? (
                    <div
                        key="catalog-panel-produtos"
                        role="tabpanel"
                        id="catalog-panel-produtos"
                        aria-labelledby="catalog-tab-produtos"
                        className="animate-enter-smooth min-w-0"
                    >
                        <CatalogExplorer ref={explorerRef} />
                    </div>
                ) : (
                    <div
                        key="catalog-panel-tributos"
                        role="tabpanel"
                        id="catalog-panel-tributos"
                        aria-labelledby="catalog-tab-tributos"
                        className="animate-enter-smooth min-w-0 pt-5"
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
