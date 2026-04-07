'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { cn } from '@/lib/utils'

const tabs = [
    { name: 'Visao Geral', href: '/sales' },
    { name: 'Metas', href: '/sales/goals' },
    { name: 'Margem Real', href: '/sales/margin' },
    { name: 'Perfil do Produto', href: '/sales/products' },
    { name: 'Perfil do Comprador', href: '/sales/buyer' },
    { name: 'Reembolsos', href: '/sales/refunds' },
    { name: 'Estoque', href: '/sales/inventory' },
    { name: 'Concorrencia', href: '/sales/competition' },
]

export function SalesNav() {
    const pathname = usePathname()

    return (
        <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                {tabs.map((tab) => {
                    const isActive = tab.href === '/sales'
                        ? pathname === '/sales'
                        : pathname.startsWith(tab.href)

                    return (
                        <Link
                            key={tab.name}
                            href={tab.href}
                            className={cn(
                                isActive
                                    ? 'border-emerald-500 text-emerald-600'
                                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700',
                                'whitespace-nowrap border-b-2 px-1 py-4 text-sm font-medium'
                            )}
                            aria-current={isActive ? 'page' : undefined}
                        >
                            {tab.name}
                        </Link>
                    )
                })}
            </nav>
        </div>
    )
}
