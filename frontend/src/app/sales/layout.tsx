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
    const isWidePage = pathname === '/sales/ads' || pathname === '/sales/products'

    return (
        <div
            className={cn(
                'min-h-screen space-y-8',
                isWidePage ? 'w-full px-2 py-4 md:px-4 md:py-6' : 'container mx-auto p-4 md:p-8'
            )}
        >
            <main>{children}</main>
        </div>
    )
}
