'use client'

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

const tabs = [
    { name: "Visão Geral", href: "/sales" },
    { name: "Metas", href: "/sales/goals" },
    { name: "Margem Real", href: "/sales/margin" },
    { name: "Reembolsos", href: "/sales/refunds" },
    { name: "Estoque", href: "/sales/inventory" },
    { name: "Concorrência", href: "/sales/competition" },
    { name: "Perfil do Comprador", href: "/sales/buyer-profile" },
]

export function SalesNav() {
    const pathname = usePathname()

    return (
        <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                {tabs.map((tab) => {
                    const isActive = tab.href === "/sales"
                        ? pathname === "/sales"
                        : pathname.startsWith(tab.href)
                    return (
                        <Link
                            key={tab.name}
                            href={tab.href}
                            className={cn(
                                isActive
                                    ? "border-emerald-500 text-emerald-600"
                                    : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700",
                                "whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium"
                            )}
                            aria-current={isActive ? "page" : undefined}
                        >
                            {tab.name}
                        </Link>
                    )
                })}
            </nav>
        </div>
    )
}
