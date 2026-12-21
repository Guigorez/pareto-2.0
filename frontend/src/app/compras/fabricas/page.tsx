'use client'

import React, { Suspense, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Boxes, DraftingCompass, Factory, MessageSquare, Plus } from 'lucide-react'
import {
    FactoriesExplorer,
    type FactoriesExplorerHandle,
} from '@/components/modules/purchases/FactoriesExplorer'
import { cn } from '@/lib/utils'
import { useAuroraViewportScale } from '@/features/operacoes/aurora/use-aurora-viewport-scale'
import styles from '@/features/compras/aurora/importacoes-aurora.module.css'

const FACTORIES_TABS = [
    { id: 'fabricas', label: 'Fábricas e fornecedores', icon: Factory },
    { id: 'moldes', label: 'Moldes industriais', icon: DraftingCompass },
] as const

type FactoriesTabId = (typeof FACTORIES_TABS)[number]['id']
type Currency = 'brl' | 'usd'

function FactoriesContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const auroraScale = useAuroraViewportScale()
    const explorerRef = useRef<FactoriesExplorerHandle>(null)
    const [currency, setCurrency] = useState<Currency>('brl')

    const rawTab = (searchParams.get('tab') || 'fabricas').toLowerCase()
    const currentTab: FactoriesTabId = rawTab === 'moldes' ? 'moldes' : 'fabricas'

    const handleTabChange = (tab: FactoriesTabId) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`/compras/fabricas?${params.toString()}`)
    }

    return (
        <div
            className={styles.page}
            data-aurora-full-bleed="true"
            data-size={auroraScale.size}
            style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
        >
            <header className={cn(styles.coast, styles.factoriesCoast)}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/fabricas-claro.svg)' }} />
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/fabricas-escuro.svg)' }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div className={styles.coastTitle}>
                        <h1>Fábricas</h1>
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
                        <Link href="/compras/catalogo" className={styles.coastButton}>
                            <Boxes className="size-[15px]" aria-hidden="true" />
                            <span>Catálogo</span>
                        </Link>

                        {currentTab === 'fabricas' && (
                            <>
                                <div
                                    className={styles.currencySwitch}
                                    role="group"
                                    aria-label="Moeda de exibição dos custos"
                                >
                                    <button
                                        type="button"
                                        className={cn(
                                            styles.currencyBtn,
                                            currency === 'brl' && styles.currencyBtnActive,
                                        )}
                                        aria-pressed={currency === 'brl'}
                                        onClick={() => setCurrency('brl')}
                                    >
                                        R$
                                    </button>
                                    <button
                                        type="button"
                                        className={cn(
                                            styles.currencyBtn,
                                            currency === 'usd' && styles.currencyBtnActive,
                                        )}
                                        aria-pressed={currency === 'usd'}
                                        onClick={() => setCurrency('usd')}
                                    >
                                        US$
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => explorerRef.current?.openCreate()}
                                    className={cn(styles.coastButton, styles.coastButtonPrimary)}
                                >
                                    <Plus className="size-[15px]" aria-hidden="true" />
                                    <span>Nova Fábrica</span>
                                </button>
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
                        aria-label="Seções de fábricas"
                    >
                        {FACTORIES_TABS.map((tab) => {
                            const Icon = tab.icon
                            const isActive = currentTab === tab.id
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    id={`factories-tab-${tab.id}`}
                                    aria-selected={isActive}
                                    aria-controls={`factories-panel-${tab.id}`}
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

                {currentTab === 'fabricas' ? (
                    <div
                        role="tabpanel"
                        id="factories-panel-fabricas"
                        aria-labelledby="factories-tab-fabricas"
                        className="animate-page-enter min-w-0"
                    >
                        <FactoriesExplorer
                            key="fabricas"
                            ref={explorerRef}
                            initialTab="products"
                            hideHeader
                            currency={currency}
                        />
                    </div>
                ) : (
                    <div
                        role="tabpanel"
                        id="factories-panel-moldes"
                        aria-labelledby="factories-tab-moldes"
                        className="animate-page-enter min-w-0 pt-5"
                    >
                        <FactoriesExplorer
                            key="moldes"
                            ref={explorerRef}
                            initialTab="molds"
                            hideHeader
                            currency={currency}
                        />
                    </div>
                )}
            </div>
        </div>
    )
}

export default function FactoriesPage() {
    return (
        <Suspense fallback={<div className={styles.page} data-aurora-full-bleed="true" />}>
            <FactoriesContent />
        </Suspense>
    )
}
