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
import { TabList, Tab, TabMenu } from '@astryxdesign/core/TabList'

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
    const isSales = pathname === '/vendas' || pathname === '/vendas/marketplace'
    const isHome = pathname === '/home'
    const isAds = pathname === '/vendas/ads' || pathname === '/marketing/ads'

    // Shared layout wrapper for the secondary header to ensure Vercel-style integration
    const HeaderContainer = ({ children, className }: { children: React.ReactNode, className?: string }) => (
        <div className={cn(
            "fixed top-14 md:top-0 right-0 z-20 h-11 border-b border-slate-200/40 dark:border-white/[0.04] bg-[#f9f9f9] dark:bg-[#0a0a0a] transition-all duration-300 left-4 flex items-center justify-center",
            isCollapsed ? "md:left-20" : "md:left-[228px]",
            className
        )}>
            <div className="max-w-7xl w-full mx-auto px-4 md:px-6 flex items-center justify-center h-full relative">
                {children}
            </div>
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
        return (
            <HeaderContainer>
                <div className="flex items-center justify-center h-full overflow-x-auto no-scrollbar gap-2">
                    <TabList value={planningTab} onChange={handleTabChange}>
                        <Tab value="overview" label="Visão Geral" />
                        <Tab value="arquivos" label="Arquivos" />
                        <Tab value="notas" label="Notas" />
                        <TabMenu
                            label="Financeiro"
                            options={[
                                { value: 'financeiro', label: 'Modelo de Pagamento' },
                                { value: 'premissas', label: 'Premissas' },
                                { value: 'preco-definitivo', label: 'Preço Definitivo' },
                            ]}
                        />
                    </TabList>
                </div>

                {planningTab !== 'overview' && planningTab !== 'arquivos' && planningTab !== 'notas' && (
                    <div className="absolute right-4 md:right-6 flex items-center gap-2">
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
        const activeTab = pathname === '/compras/impostos' ? 'taxes' : pathname === '/compras/catalogo' ? 'catalog' : 'operacoes';
        const handlePurchasesTabChange = (val: string) => {
            if (val === 'taxes') router.push('/compras/impostos');
            else if (val === 'catalog') router.push('/compras/catalogo');
            else router.push('/compras');
        };
        return (
            <HeaderContainer>
                <div className="flex items-center justify-center h-full overflow-x-auto no-scrollbar gap-2">
                    <TabList value={activeTab} onChange={handlePurchasesTabChange}>
                        <Tab value="operacoes" label="Operações" />
                        <Tab value="taxes" label="Impostos" />
                        <Tab value="catalog" label="Catálogo" />
                    </TabList>
                </div>
            </HeaderContainer>
        )
    }



    // Sales view
    if (isSales) {
        const activeTab = pathname === '/vendas/marketplace' ? 'marketplace' : 'visao-geral';
        const handleSalesTabChange = (val: string) => {
            if (val === 'marketplace') router.push('/vendas/marketplace');
            else router.push('/vendas');
        };
        return (
            <HeaderContainer>
                <div className="flex items-center justify-center h-full overflow-x-auto no-scrollbar gap-2">
                    <TabList value={activeTab} onChange={handleSalesTabChange}>
                        <Tab value="visao-geral" label="Visão Geral" />
                        <Tab value="marketplace" label="Marketplace" />
                    </TabList>
                </div>
            </HeaderContainer>
        )
    }

    // Forecast simulator tabs
    const isForecast = pathname.startsWith('/vendas/previsao');
    if (isForecast) {
        const forecastTab = searchParams.get('tab') || 'cashflow';
        return (
            <HeaderContainer>
                <div className="flex items-center justify-center h-full overflow-x-auto no-scrollbar gap-2">
                    <TabList value={forecastTab} onChange={handleTabChange}>
                        <Tab value="cashflow" label="Fluxo de Caixa" />
                        <Tab value="dre" label="DRE Mensal" />
                        <Tab value="details" label="Detalhamento S&OP" />
                    </TabList>
                </div>
            </HeaderContainer>
        )
    }

    return <HeaderContainer>{null}</HeaderContainer>;
}
