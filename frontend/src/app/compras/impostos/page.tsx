'use client'

import Link from 'next/link'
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
export default function ImportTaxesPage() {
    const auroraScale = useAuroraViewportScale()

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
                        <h1>Tributos e NCMs</h1>
                    </div>

                    <div className={styles.coastTools}>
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
                        <Link
                            href="/compras/catalogo"
                            className={styles.coastButton}
                            title="Voltar ao catálogo de produtos"
                        >
                            <Package className="size-[15px]" aria-hidden="true" />
                            <span>Catálogo</span>
                        </Link>
                    </div>
                </div>
            </header>

            <div className={styles.impBody}>
                <div className="animate-page-enter min-w-0 pt-5">
                    <TaxesManager />
                </div>
            </div>
        </div>
    )
}
