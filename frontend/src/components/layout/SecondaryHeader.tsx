'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Plus, Edit2, Trash2, Tag, ChevronDown, Check, ArrowUpDown, Filter, Layers, LayoutList, Calendar as CalendarIcon, Settings2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useState, useEffect } from 'react'
import { CategoryManagementModal } from '@/components/modules/finance/CategoryManagementModal'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { useSidebar } from '@/providers/SidebarProvider'
import { cn } from '@/lib/utils'

// Icones SVG customizados mantidos da implementação original
const KanbanIcon = ({ className }: { className?: string }) => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <rect x="3" y="5" width="4" height="14" rx="1" fill="currentColor" fillOpacity="0.4" />
        <rect x="10" y="5" width="4" height="10" rx="1" fill="currentColor" fillOpacity="0.8" />
        <rect x="17" y="5" width="4" height="6" rx="1" fill="currentColor" />
    </svg>
)

const TimelineIcon = ({ className }: { className?: string }) => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <path d="M4 12H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="8" cy="12" r="3" fill="currentColor" />
        <circle cx="16" cy="12" r="3" fill="currentColor" />
    </svg>
)

export function SecondaryHeader() {
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const { isCollapsed } = useSidebar()
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
    const [categoryModalMode, setCategoryModalMode] = useState<'create' | 'list'>('create')
    const [mounted, setMounted] = useState(false)

    useEffect(() => {
        setMounted(true)
    }, [])

    if (!mounted) return null

    const isFinance = pathname.startsWith('/finance')
    const isDashboard = pathname === '/home' || pathname === '/'

    if (isFinance) {
        return (
            <div className="flex h-[52px] items-center justify-between px-6 bg-background w-full">
                <div className="flex items-center gap-4">
                    <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => router.push('/finance/postings')}
                            className={cn(
                                "h-7 px-4 rounded-md text-sm font-medium transition-all",
                                pathname === '/finance/postings'
                                    ? "bg-background text-slate-900 shadow-sm"
                                    : "text-slate-500 hover:text-slate-800"
                            )}
                        >
                            Operação
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => router.push('/finance/dre')}
                            className={cn(
                                "h-7 px-4 rounded-md text-sm font-medium transition-all",
                                pathname === '/finance/dre'
                                    ? "bg-background text-slate-900 shadow-sm"
                                    : "text-slate-500 hover:text-slate-800"
                            )}
                        >
                            DRE
                        </Button>
                    </div>

                    {!pathname.includes('/dre') && (
                        <>
                            <div className="h-4 w-px bg-slate-200 shrink-0" />
                            <DateRangeFilter />
                        </>
                    )}
                </div>

                <div className="flex items-center gap-3">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 border-slate-200 text-slate-600 gap-2 bg-background"
                            >
                                <Tag className="h-3.5 w-3.5" />
                                Categorias
                                <ChevronDown className="h-3 w-3 opacity-50" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                                onClick={() => {
                                    setCategoryModalMode("create");
                                    setIsCategoryModalOpen(true);
                                }}
                                className="gap-2 cursor-pointer"
                            >
                                <Plus className="h-4 w-4 text-blue-500" />
                                Adicionar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => {
                                    setCategoryModalMode("list");
                                    setIsCategoryModalOpen(true);
                                }}
                                className="gap-2 cursor-pointer"
                            >
                                <Edit2 className="h-4 w-4 text-amber-500" />
                                Editar
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <CategoryManagementModal
                        isOpen={isCategoryModalOpen}
                        onOpenChange={setIsCategoryModalOpen}
                        initialMode={categoryModalMode}
                    />

                    <Button
                        size="sm"
                        onClick={() => {
                            if (pathname.startsWith('/finance/postings')) {
                                const params = new URLSearchParams(searchParams.toString())
                                params.set('create', 'true')
                                router.push(`${pathname}?${params.toString()}`)
                            } else {
                                router.push('/finance/postings?create=true')
                            }
                        }}
                        className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white gap-2 shadow-sm rounded-md px-4"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Novo Lançamento</span>
                        <span className="sm:hidden">Novo</span>
                    </Button>
                </div>
            </div>
        )
    }

    return (
        <div className="flex h-[52px] items-center justify-between px-6 bg-background w-full">
            {/* Left Actions */}
            <div className="flex items-center gap-2">
                {isDashboard ? (
                    <Button variant="outline" className="h-8 border-slate-200 rounded-md gap-2 text-slate-600 bg-background text-xs font-medium shadow-sm">
                        <Settings2 className="h-3.5 w-3.5" />
                        Personalizar Widget
                    </Button>
                ) : (
                    <>
                        <Button variant="outline" className="h-8 border-slate-200 rounded-md gap-2 text-slate-600 bg-background text-xs font-medium shadow-sm">
                            <Filter className="h-3.5 w-3.5" />
                            Filtrar
                        </Button>
                        <Button variant="outline" className="h-8 border-slate-200 rounded-md gap-2 text-slate-600 bg-background text-xs font-medium shadow-sm">
                            <ArrowUpDown className="h-3.5 w-3.5" />
                            Ordenar
                        </Button>
                        <Button variant="outline" className="h-8 border-slate-200 rounded-md gap-2 text-slate-600 bg-background text-xs font-medium shadow-sm">
                            <Layers className="h-3.5 w-3.5" />
                            Agrupar
                            <ChevronDown className="h-3 w-3 opacity-50" />
                        </Button>
                    </>
                )}
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-3">
                {isDashboard ? (
                    <>
                        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1.5 rounded-md border border-emerald-100">
                            <Check className="h-3.5 w-3.5" />
                            Atualizado agora
                        </div>
                        <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-background shadow-sm h-8">
                            <button className="flex items-center gap-2 px-3 h-full text-xs font-medium text-slate-600 hover:bg-slate-50 border-r border-slate-200">
                                Importações
                            </button>
                            <button className="px-1.5 h-full hover:bg-slate-50 text-slate-400">
                                <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                        </div>
                        <div className="flex items-center border border-indigo-600 rounded-md overflow-hidden bg-indigo-600 text-white shadow-sm h-8">
                            <button className="flex items-center gap-2 px-3 h-full text-xs font-medium hover:bg-indigo-700 border-r border-indigo-700">
                                Exportações
                            </button>
                            <button className="px-1.5 h-full hover:bg-indigo-700">
                                <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-background shadow-sm h-8">
                            <button className="flex items-center gap-1.5 px-3 h-full text-xs font-medium text-slate-500 hover:text-slate-800 border-r border-slate-200">
                                <LayoutList className="h-3.5 w-3.5" />
                                Lista
                            </button>
                            <button className="flex items-center gap-1.5 px-3 h-full text-xs font-medium bg-slate-50 text-indigo-700 border-r border-slate-200">
                                <KanbanIcon className="h-3.5 w-3.5" />
                                Kanban
                            </button>
                            <button className="flex items-center gap-1.5 px-3 h-full text-xs font-medium text-slate-500 hover:text-slate-800">
                                <TimelineIcon className="h-3.5 w-3.5" />
                                Cronograma
                            </button>
                        </div>

                        <div className="flex items-center border border-indigo-600 rounded-md overflow-hidden bg-indigo-600 text-white shadow-sm h-8">
                            <button className="flex items-center gap-1.5 px-3 h-full text-xs font-medium hover:bg-indigo-700 border-r border-indigo-700">
                                <Plus className="h-3.5 w-3.5" />
                                Adicionar
                            </button>
                            <button className="px-1.5 h-full hover:bg-indigo-700">
                                <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
