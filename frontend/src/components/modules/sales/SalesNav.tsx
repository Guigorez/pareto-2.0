'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { cn } from '@/lib/utils'

const tabs = [
    { name: 'Visao Geral', href: '/vendas' },
    { name: 'Metas', href: '/vendas/luneta' },
    { name: 'Margem Real', href: '/vendas/margem' },
    { name: 'Perfil do Comprador', href: '/vendas/comprador' },
    { name: 'Reembolsos', href: '/vendas/reembolsos' },
    { name: 'Estoque', href: '/vendas/inventario' },
    { name: 'Concorrencia', href: '/vendas/concorrencia' },
]

export function SalesNav() {
    const pathname = usePathname()

    return (
        <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                {tabs.map((tab) => {
                    const isActive = tab.href === '/vendas'
                        ? pathname === '/vendas'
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
