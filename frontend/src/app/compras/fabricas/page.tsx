'use client'

import { FactoriesExplorer } from '@/components/modules/purchases/FactoriesExplorer'
import { PageShell } from '@/components/layout/page'

export default function FactoriesPage() {
    return (
        <PageShell className="space-y-5 sm:space-y-6">
            <FactoriesExplorer initialTab='products' />
        </PageShell>
    )
}
