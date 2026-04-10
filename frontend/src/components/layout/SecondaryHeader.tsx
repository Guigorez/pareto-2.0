'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { useState, useEffect } from 'react'
import { useSidebar } from '@/providers/SidebarProvider'
import { cn } from '@/lib/utils'
import { CreateOperationDialog } from '@/components/modules/purchases/CreateOperationDialog'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { RotateCw } from 'lucide-react'
import api from '@/services/api'
import { toast } from 'sonner'

export function SecondaryHeader() {
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const { isCollapsed } = useSidebar()
    const [mounted, setMounted] = useState(false)
    const [isCreateOpOpen, setIsCreateOpOpen] = useState(false)

    useEffect(() => {
        setMounted(true)
    }, [])

    if (!mounted) return null

    const isPurchases = pathname === '/purchases' || pathname === '/purchases/taxes'
    const isPurchasesPlanning = pathname.startsWith('/purchases/planning')
    const isSales = pathname === '/sales'
    const isHome = pathname === '/home'

    // Shared layout wrapper for the secondary header to ensure Vercel-style integration
    const HeaderContainer = ({ children, className }: { children: React.ReactNode, className?: string }) => (
        <div className={cn(
            "fixed top-14 right-0 z-20 h-11 border-b border-slate-100 bg-white/80 backdrop-blur-md px-6 transition-all duration-300 left-4 flex items-center justify-between",
            isCollapsed ? "md:left-20" : "md:left-[264px]",
            className
        )}>
            {children}
        </div>
    );

    const TabButton = ({ active, label, onClick }: { active: boolean, label: string, onClick: () => void }) => (
        <button
            onClick={onClick}
            className={cn(
                "relative h-11 px-3 text-sm font-medium transition-colors hover:text-slate-900 whitespace-nowrap",
                active ? "text-slate-900" : "text-slate-500"
            )}
        >
            {label}
            {active && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 animate-in fade-in slide-in-from-bottom-1 duration-200" />
            )}
        </button>
    );

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`${pathname}?${params.toString()}`)
    }

    // Planning detail view — tabs
    if (isPurchasesPlanning) {
        const planningTab = searchParams.get('tab') || 'overview';
        const OPERATION_TABS = [
            { id: 'overview', label: 'Visão Geral' },
            { id: 'premissas', label: 'Premissas' },
            { id: 'financeiro', label: 'Financeiro' },
            { id: 'arquivos', label: 'Arquivos' },
            { id: 'preco-definitivo', label: 'Preço Definitivo' },
            { id: 'notas', label: 'Notas' },
        ];
        return (
            <HeaderContainer>
                <div className="flex items-center h-full overflow-x-auto no-scrollbar gap-2">
                    {OPERATION_TABS.map((tab) => (
                        <TabButton 
                            key={tab.id}
                            label={tab.label}
                            active={planningTab === tab.id}
                            onClick={() => handleTabChange(tab.id)}
                        />
                    ))}
                </div>
            </HeaderContainer>
        )
    }

    // Purchases list view
    if (isPurchases) {
        const PURCHASES_TABS = [
            { id: 'operacoes', label: 'Operações', href: '/purchases' },
            { id: 'taxes', label: 'Impostos', href: '/purchases/taxes' },
        ];
        return (
            <HeaderContainer>
                <div className="flex items-center h-full gap-2">
                    {PURCHASES_TABS.map((tab) => (
                        <TabButton
                            key={tab.id}
                            label={tab.label}
                            active={tab.href === pathname}
                            onClick={() => router.push(tab.href)}
                        />
                    ))}
                </div>

                <div className="flex items-center gap-3">
                    <Button 
                        size="sm"
                        onClick={() => setIsCreateOpOpen(true)}
                        className="bg-[#171717] hover:bg-black text-white rounded-lg h-8 px-4 shadow-sm transition-all active:scale-95 text-xs font-bold uppercase tracking-wider"
                    >
                        Nova Operação
                    </Button>
                </div>

                <CreateOperationDialog 
                    open={isCreateOpOpen} 
                    onOpenChange={setIsCreateOpOpen} 
                />
            </HeaderContainer>
        )
    }

    if (isSales) {
        const activeTab = searchParams.get('tab') || 'operacao';
        const SALES_TABS = [
            { id: 'operacao', label: 'Operacional' },
            { id: 'estrategia', label: 'Estratégico' },
            { id: 'buyer', label: 'Perfil do Comprador' },
        ];

        return (
            <HeaderContainer>
                <div className="flex items-center h-full gap-2">
                    {SALES_TABS.map((tab) => (
                        <TabButton
                            key={tab.id}
                            label={tab.label}
                            active={activeTab === tab.id}
                            onClick={() => handleTabChange(tab.id)}
                        />
                    ))}
                </div>
            </HeaderContainer>
        )
    }

    if (isHome) {
        return (
            <div className={cn(
                "fixed top-14 right-0 z-20 h-px border-b border-slate-100 bg-white/80 backdrop-blur-md transition-all duration-300 left-4",
                isCollapsed ? "md:left-20" : "md:left-[264px]"
            )} />
        )
    }

    return null;
}
