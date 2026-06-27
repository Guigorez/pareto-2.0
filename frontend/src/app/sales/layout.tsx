'use client'

import React from 'react'
import { usePathname } from 'next/navigation'

import { cn } from '@/lib/utils'

export default function SalesLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const pathname = usePathname()
    const isWidePage = pathname.startsWith('/sales')
    const isFluidPage = pathname === '/sales/product-panel'

    return (
        <div
            className={cn(
                'min-h-screen overflow-x-hidden',
                isFluidPage 
                    ? 'w-full' 
                    : isWidePage 
                        ? 'w-full px-2 py-4 md:px-4 md:py-6 space-y-8' 
                        : 'w-full px-2 py-4 md:px-4 md:py-6 space-y-8'
            )}
        >
            <main>{children}</main>
        </div>
    )
}
