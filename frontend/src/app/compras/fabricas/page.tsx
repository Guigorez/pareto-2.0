'use client'

import { FactoriesExplorer } from '@/components/modules/purchases/FactoriesExplorer'

export default function FactoriesPage() {
    return (
        <div className='min-h-dvh bg-white p-3 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:p-6 lg:p-8'>
            <FactoriesExplorer initialTab='products' />
        </div>
    )
}
