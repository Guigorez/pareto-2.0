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

    const isPurchases = pathname === '/compras' || pathname === '/compras/impostos' || pathname === '/compras/catalogo' || pathname === '/compras/fabricas'
    const isPurchasesPlanning = pathname.startsWith('/compras/planejamento')
    const isSales = pathname === '/vendas'
    const isHome = pathname === '/home'
    const isAds = pathname === '/vendas/ads' || pathname === '/marketing/ads'

    // Shared layout wrapper for the secondary header to ensure Vercel-style integration
    const HeaderContainer = ({ children, className }: { children: React.ReactNode, className?: string }) => (
        <div className={cn(
            "fixed top-14 md:top-0 right-0 z-20 h-11 border-b border-slate-100 dark:border-white/[0.04] bg-white/80 dark:bg-[#000000]/80 backdrop-blur-md px-6 transition-all duration-300 left-4 flex items-center justify-between",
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
                "relative h-11 px-3 text-sm font-medium transition-colors hover:text-slate-900 dark:hover:text-[#ededed] whitespace-nowrap",
                active ? "text-slate-900 dark:text-[#ededed]" : "text-slate-500 dark:text-white/50"
            )}
        >
            {label}
            {active && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 dark:bg-[#ededed] animate-in fade-in slide-in-from-bottom-1 duration-200" />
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

                {planningTab !== 'overview' && planningTab !== 'arquivos' && planningTab !== 'notas' && (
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
                )}
            </HeaderContainer>
        )
    }

    // Purchases list view
    if (isPurchases) {
        const PURCHASES_TABS = [
            { id: 'operacoes', label: 'Operações', href: '/compras' },
            { id: 'taxes', label: 'Impostos', href: '/compras/impostos' },
            { id: 'catalog', label: 'Catálogo', href: '/compras/catalogo' },
            { id: 'factories', label: 'Fábricas', href: '/compras/fabricas' },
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

    // Ads tabs
    if (isAds) {
        return (
            <HeaderContainer>
                <div className="flex items-center h-full gap-2">
                    <TabButton
                        label="Planejamento Diário"
                        active={searchParams.get('tab') === 'planejamento' || !searchParams.get('tab')}
                        onClick={() => handleTabChange('planejamento')}
                    />
                    <TabButton
                        label="Guilhermina AI"
                        active={searchParams.get('tab') === 'guilhermina'}
                        onClick={() => handleTabChange('guilhermina')}
                    />
                </div>
            </HeaderContainer>
        )
    }

    // Forecast simulator tabs
    const isForecast = pathname.startsWith('/vendas/previsao');
    if (isForecast) {
        // Helper specifically for Forecast's dark theme tabs
        const ForecastTabButton = ({ active, label, onClick }: { active: boolean, label: string, onClick: () => void }) => (
            <button
                onClick={onClick}
                className={cn(
                    "relative h-11 px-1 text-sm transition-colors whitespace-nowrap bg-transparent outline-none",
                    active ? "text-slate-900 dark:text-white font-medium" : "text-slate-500 dark:text-white/40 font-normal hover:text-slate-900 dark:hover:text-white/60"
                )}
            >
                {label}
                {active && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-900 dark:bg-white animate-in fade-in slide-in-from-bottom-1 duration-200" />
                )}
            </button>
        );

        return (
            <HeaderContainer className="bg-white/80 dark:bg-[#000000]/80 border-slate-200/60 dark:border-white/[0.08] text-slate-900 dark:text-white">
                <div className="flex items-center h-full gap-8 overflow-x-auto no-scrollbar">
                    <ForecastTabButton
                        label="Fluxo de Caixa"
                        active={searchParams.get('tab') === 'cashflow' || !searchParams.get('tab')}
                        onClick={() => handleTabChange('cashflow')}
                    />
                    <ForecastTabButton
                        label="DRE Mensal"
                        active={searchParams.get('tab') === 'dre'}
                        onClick={() => handleTabChange('dre')}
                    />
                    <ForecastTabButton
                        label="Detalhamento S&OP"
                        active={searchParams.get('tab') === 'details'}
                        onClick={() => handleTabChange('details')}
                    />
                </div>
            </HeaderContainer>
        )
    }

    if (isSales || isHome) {
        return (
            <div className={cn(
                "fixed top-14 md:top-0 right-0 z-20 h-px border-b border-slate-100 dark:border-white/[0.04] bg-white/80 dark:bg-[#000000]/80 backdrop-blur-md transition-all duration-300 left-4",
                isCollapsed ? "md:left-20" : "md:left-[228px]"
            )} />
        )
    }

    return null;
}
