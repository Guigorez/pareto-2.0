'use client'

import React, { Suspense, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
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

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

function FactoriesContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const auroraScale = useAuroraViewportScale()
    const explorerRef = useRef<FactoriesExplorerHandle>(null)
    const [currency, setCurrency] = useState<Currency>('brl')
    const reducedMotion = useReducedMotion() ?? false
    const tapMotion = reducedMotion ? undefined : { scale: 0.97 }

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

                <motion.div
                    className={styles.coastCopy}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.45, ease: EASE_OUT }}
                >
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
                                    <motion.button
                                        type="button"
                                        whileTap={tapMotion}
                                        className={cn(
                                            styles.currencyBtn,
                                            currency === 'brl' && styles.currencyBtnActive,
                                        )}
                                        aria-pressed={currency === 'brl'}
                                        onClick={() => setCurrency('brl')}
                                    >
                                        R$
                                    </motion.button>
                                    <motion.button
                                        type="button"
                                        whileTap={tapMotion}
                                        className={cn(
                                            styles.currencyBtn,
                                            currency === 'usd' && styles.currencyBtnActive,
                                        )}
                                        aria-pressed={currency === 'usd'}
                                        onClick={() => setCurrency('usd')}
                                    >
                                        US$
                                    </motion.button>
                                </div>

                                <motion.button
                                    type="button"
                                    whileTap={tapMotion}
                                    onClick={() => explorerRef.current?.openCreate()}
                                    className={cn(styles.coastButton, styles.coastButtonPrimary)}
                                >
                                    <Plus className="size-[15px]" aria-hidden="true" />
                                    <span>Nova Fábrica</span>
                                </motion.button>
                            </>
                        )}
                    </div>
                </motion.div>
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
                                <motion.button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    id={`factories-tab-${tab.id}`}
                                    aria-selected={isActive}
                                    aria-controls={`factories-panel-${tab.id}`}
                                    whileTap={tapMotion}
                                    className={cn(styles.inlineTab, isActive && styles.inlineTabActive)}
                                    onClick={() => handleTabChange(tab.id)}
                                >
                                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                                    <span>{tab.label}</span>
                                </motion.button>
                            )
                        })}
                    </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                        key={currentTab}
                        role="tabpanel"
                        id={`factories-panel-${currentTab}`}
                        aria-labelledby={`factories-tab-${currentTab}`}
                        className={cn('min-w-0', currentTab === 'moldes' && 'pt-5')}
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                            reducedMotion
                                ? { opacity: 0, transition: { duration: 0 } }
                                : {
                                      opacity: 0,
                                      y: -6,
                                      transition: { duration: 0.14, ease: EASE_OUT },
                                  }
                        }
                        transition={{
                            duration: reducedMotion ? 0 : 0.36,
                            ease: EASE_OUT,
                        }}
                    >
                        {currentTab === 'fabricas' ? (
                            <FactoriesExplorer
                                key="fabricas"
                                ref={explorerRef}
                                initialTab="products"
                                hideHeader
                                currency={currency}
                            />
                        ) : (
                            <FactoriesExplorer
                                key="moldes"
                                ref={explorerRef}
                                initialTab="molds"
                                hideHeader
                                currency={currency}
                            />
                        )}
                    </motion.div>
                </AnimatePresence>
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
