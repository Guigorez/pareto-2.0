'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { Package, Plus, SlidersHorizontal } from 'lucide-react'
import TaxesManager from '@/components/modules/purchases/TaxesManager'
import { cn } from '@/lib/utils'
import { useAuroraViewportScale } from '@/features/operacoes/aurora/use-aurora-viewport-scale'
import styles from '@/features/compras/aurora/importacoes-aurora.module.css'

/**
 * ImportTaxesPage
 *
 * Tributos e NCMs — alíquotas de importação por NCM e referência da Taxa SISCOMEX.
 */
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

export default function ImportTaxesPage() {
    const auroraScale = useAuroraViewportScale()
    const reducedMotion = useReducedMotion() ?? false
    const tapMotion = reducedMotion ? undefined : { scale: 0.97 }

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

                <motion.div
                    className={styles.coastCopy}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.45, ease: EASE_OUT }}
                >
                    <div className={styles.coastTitle}>
                        <h1>Tributos e NCMs</h1>
                    </div>

                    <div className={styles.coastTools}>
                        <motion.button
                            type="button"
                            whileTap={tapMotion}
                            onClick={handleNewNcm}
                            className={cn(styles.coastButton, styles.coastButtonPrimary)}
                        >
                            <Plus className="size-[15px]" aria-hidden="true" />
                            <span>Novo NCM</span>
                        </motion.button>
                        <Link href="/compras/planejamento" className={styles.coastButton}>
                            <SlidersHorizontal className="size-[15px]" aria-hidden="true" />
                            <span>Premissas</span>
                        </Link>
                        <Link
                            href="/compras/catalogo"
                            className={styles.coastButton}
                            title="Voltar ao catálogo de produtos"
                        >
                            <Package className="size-[15px]" aria-hidden="true" />
                            <span>Catálogo</span>
                        </Link>
                    </div>
                </motion.div>
            </header>

            <div className={styles.impBody}>
                <motion.div
                    className="min-w-0 pt-5"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                        duration: reducedMotion ? 0 : 0.42,
                        ease: EASE_OUT,
                        delay: reducedMotion ? 0 : 0.08,
                    }}
                >
                    <TaxesManager />
                </motion.div>
            </div>
        </div>
    )
}
