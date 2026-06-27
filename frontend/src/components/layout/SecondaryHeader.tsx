'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { useState, useEffect } from 'react'
import { useSidebar } from '@/providers/SidebarProvider'
import { cn } from '@/lib/utils'
import { CreateOperationDialog } from '@/components/modules/purchases/CreateOperationDialog'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { RotateCw, Save, Loader2 } from 'lucide-react'
import api from '@/services/api'
import { toast } from 'sonner'

export function SecondaryHeader() {
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const { isCollapsed } = useSidebar()
    const [mounted, setMounted] = useState(false)
    const [isCreateOpOpen, setIsCreateOpOpen] = useState(false)
    const [isSaving, setIsSaving] = useState(false)

    useEffect(() => {
        const handleSavingStatus = (e: any) => {
            setIsSaving(e.detail)
        }
        window.addEventListener('operation-saving-status', handleSavingStatus)
        return () => window.removeEventListener('operation-saving-status', handleSavingStatus)
    }, [])

    useEffect(() => {
        setMounted(true)
    }, [])

    if (!mounted) return null

    const isPurchases = pathname === '/purchases' || pathname === '/purchases/taxes' || pathname === '/purchases/catalog'
    const isPurchasesPlanning = pathname.startsWith('/purchases/planning')
    const isSales = pathname === '/sales'
    const isHome = pathname === '/home'

    // Shared layout wrapper for the secondary header to ensure Vercel-style integration
    const HeaderContainer = ({ children, className }: { children: React.ReactNode, className?: string }) => (
        <div className={cn(
            "fixed top-14 right-0 z-20 h-11 border-b border-slate-100 bg-white/80 backdrop-blur-md px-6 transition-all duration-300 left-4 flex items-center justify-between",
            isCollapsed ? "md:left-20" : "md:left-[228px]",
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

                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        variant="default"
                        disabled={isSaving}
                        onClick={() => window.dispatchEvent(new CustomEvent('operation-trigger-save'))}
                        className="h-8 bg-slate-900 text-white hover:bg-slate-800 rounded-md px-4 text-[11px] font-bold uppercase tracking-widest transition-all"
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="w-3 h-3 animate-spin mr-2" />
                                Salvando...
                            </>
                        ) : (
                            <>
                                <Save className="w-3 h-3 mr-2" />
                                Salvar
                            </>
                        )}
                    </Button>
                </div>
            </HeaderContainer>
        )
    }

    // Purchases list view
    if (isPurchases) {
        const PURCHASES_TABS = [
            { id: 'operacoes', label: 'Operações', href: '/purchases' },
            { id: 'taxes', label: 'Impostos', href: '/purchases/taxes' },
            { id: 'catalog', label: 'Catálogo', href: '/purchases/catalog' },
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
            </HeaderContainer>
        )
    }

    if (isSales || isHome) {
        return (
            <div className={cn(
                "fixed top-14 right-0 z-20 h-px border-b border-slate-100 bg-white/80 backdrop-blur-md transition-all duration-300 left-4",
                isCollapsed ? "md:left-20" : "md:left-[228px]"
            )} />
        )
    }

    return null;
}
