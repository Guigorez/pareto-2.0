'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { useState, useEffect } from 'react'
import { useSidebar } from '@/providers/SidebarProvider'
import { cn } from '@/lib/utils'
import { CreateOperationDialog } from '@/components/modules/purchases/CreateOperationDialog'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { RotateCw, Save, Loader2, ChevronDown } from 'lucide-react'
import api from '@/services/api'
import { toast } from 'sonner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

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



    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`${pathname}?${params.toString()}`)
    }

    // Planning detail view — tabs (Mapeado e removido visualmente)
    if (isPurchasesPlanning) {
        const planningTab = searchParams.get('tab') || 'overview';
        return (
            <HeaderContainer>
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

    // Compras list view (Mapeado e removido visualmente)
    if (isPurchases) {
        return <HeaderContainer>{null}</HeaderContainer>
    }

    // Sales view (Mapeado e removido visualmente)
    if (isSales) {
        return <HeaderContainer>{null}</HeaderContainer>
    }

    // Forecast simulator tabs (Mapeado e removido visualmente)
    const isForecast = pathname.startsWith('/vendas/previsao');
    if (isForecast) {
        return <HeaderContainer>{null}</HeaderContainer>
    }

    return <HeaderContainer>{null}</HeaderContainer>;
}
