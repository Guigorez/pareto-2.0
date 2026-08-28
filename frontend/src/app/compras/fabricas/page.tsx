'use client'

import { FactoriesExplorer } from '@/components/modules/purchases/FactoriesExplorer'

export default function FactoriesPage() {
    return (
        <div className='min-h-screen bg-white p-4 sm:p-6 lg:p-8'>
            <FactoriesExplorer initialTab='products' />
        </div>
    )
}
