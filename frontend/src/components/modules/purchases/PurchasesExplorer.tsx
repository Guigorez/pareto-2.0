"use client"

import { useState, useMemo } from 'react'
import { cn } from "@/lib/utils"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
    Sheet,
    SheetContent,
    SheetTrigger,
} from "@/components/ui/sheet"
import { ImportOperation } from '@/api/purchase'
import { OperationGridCard } from './OperationGridItem'
import { CreateOperationDialog } from './CreateOperationDialog'
import { PurchasesFilters } from './PurchasesFilters'
import { toast } from 'sonner'
import api from '@/services/api'
import { Skeleton } from "@/components/ui/skeleton"
import { Plus } from 'lucide-react'

// Phase definitions for filter logic
const PHASES = [
    { id: 'negociacao', label: 'Negociação' },
    { id: 'fabricacao', label: 'Fabricação' },
    { id: 'embarcado', label: 'Embarcado' },
    { id: 'transporte', label: 'Transporte' },
    { id: 'aduana', label: 'Aduana' },
    { id: 'entregue', label: 'Entregue' }
];

export function PurchasesExplorer({ 
    operations = [], 
    isLoading = false,
    onRefresh = () => {} 
}: { 
    operations?: ImportOperation[], 
    isLoading?: boolean,
    onRefresh?: () => void
}) {
    const [search, setSearch] = useState('');
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
    const [sortBy, setSortBy] = useState<'date_desc' | 'name' | 'date_asc' | 'price_desc' | 'price_asc'>('date_desc');
    const [filters, setFilters] = useState<any>({
        priceRange: [0, 1000000],
        phases: [],
        operation: '',
        supplier: '',
        dateFrom: undefined,
        dateTo: undefined
    });

    // Helper to extract operations from containers for filters
    const operationsList = operations;

    const filteredOperations = useMemo(() => {
        return operations
            .filter(op => {
                const matchesSearch = (op.name?.toLowerCase().includes(search.toLowerCase()) || 
                                     op.description?.toLowerCase().includes(search.toLowerCase()));
                
                const matchesSupplier = !filters.supplier || 
                                       op.containers?.some(c => c.supplier?.toLowerCase().includes(filters.supplier.toLowerCase()));

                const opStatus = op.status?.toLowerCase() || '';
                const matchesPhase = filters.phases.length === 0 || 
                                   filters.phases.some((p: string) => opStatus.includes(p.toLowerCase()));

                const opTotalCost = op.containers?.reduce((acc, c) => acc + (c.final_total_cost || 0), 0) || 0;
                const matchesPrice = opTotalCost >= filters.priceRange[0] && opTotalCost <= filters.priceRange[1];

                const opDate = new Date(op.created_at);
                const matchesDateFrom = !filters.dateFrom || opDate >= new Date(filters.dateFrom);
                const matchesDateTo = !filters.dateTo || opDate <= new Date(filters.dateTo);

                return matchesSearch && matchesPhase && matchesSupplier && matchesPrice && matchesDateFrom && matchesDateTo;
            })
            .sort((a, b) => {
                if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
                if (sortBy === 'date_asc') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                if (sortBy === 'price_desc') {
                    const valA = a.containers?.reduce((acc, c) => acc + (c.final_total_cost || 0), 0) || 0;
                    const valB = b.containers?.reduce((acc, c) => acc + (c.final_total_cost || 0), 0) || 0;
                    return valB - valA;
                }
                // default date_desc
                return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            });
    }, [operations, search, sortBy, filters]);

    const stats = useMemo(() => {
        return {
            total: operations.length,
            active: operations.filter(op => op.status !== 'completed').length,
            completed: operations.filter(op => op.status === 'completed').length
        };
    }, [operations]);

    const renderContent = () => {
        if (isLoading) {
            return (
                <div className="flex h-64 items-center justify-center">
                    <div className="text-sm font-medium text-slate-400 animate-pulse">Carregando dados...</div>
                </div>
            );
        }

        if (filteredOperations.length === 0) {
            return (
                <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-slate-100 rounded-3xl bg-slate-50/30">
                    <div className="w-16 h-16 rounded-full bg-slate-100 mb-4 flex items-center justify-center">
                        <span className="text-2xl font-bold text-slate-300">?</span>
                    </div>
                    <div className="text-lg font-bold text-slate-900 mb-1">Nenhuma operação encontrada</div>
                    <p className="text-sm text-slate-500 text-center max-w-xs px-4">
                        Remova os filtros ou mude sua busca para encontrar o que procura.
                    </p>
                    <Button 
                        variant="link" 
                        onClick={() => {
                            setSearch('');
                            setFilters({
                                priceRange: [0, 1000000],
                                phases: [],
                                operation: '',
                                supplier: '',
                                dateFrom: undefined,
                                dateTo: undefined
                            });
                        }}
                        className="mt-2 text-blue-600 font-semibold"
                    >
                        Limpar todos os filtros
                    </Button>
                </div>
            );
        }

        return (
            <div className={cn(
                "grid gap-6",
                viewMode === 'grid' ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"
            )}>
                {filteredOperations.map(op => (
                    <OperationGridCard 
                        key={op.id} 
                        operation={op} 
                        onEdit={() => {}} 
                        onDelete={() => {}}
                    />
                ))}
            </div>
        );
    };

    return (
        <div className="space-y-8 pb-20">
            {/* Toolbar Row */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:max-w-md">
                    <Input
                        placeholder="Buscar por lote, fornecedor ou descrição..."
                        className="h-11 pl-4 pr-10 rounded-2xl border-slate-200 bg-white shadow-sm focus-visible:ring-blue-500"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-[10px] uppercase">
                        Buscar
                    </span>
                </div>

                {/* Right Controls */}
                <div className="flex items-center gap-3 w-full sm:w-auto">
                    {/* Mobile Filter Button */}
                    <Sheet>
                        <SheetTrigger asChild>
                            <Button variant="outline" className="lg:hidden h-11 px-5 rounded-2xl border-slate-200 bg-white font-bold text-xs uppercase tracking-wider text-slate-600 hover:text-slate-900">
                                Filtros
                            </Button>
                        </SheetTrigger>
                        <SheetContent side="left" className="w-[320px]">
                            <PurchasesFilters
                                filters={filters}
                                onFilterChange={setFilters}
                                operations={operationsList}
                            />
                        </SheetContent>
                    </Sheet>

                    {/* Sort Dropdown */}
                    <div className="hidden sm:flex items-center gap-2 border-r border-slate-200 pr-3 mr-1">
                        <span className="text-sm text-slate-500">Ordenar por:</span>
                        <Select value={sortBy} onValueChange={(val: any) => setSortBy(val)}>
                            <SelectTrigger hideChevron className="w-[160px] border-none bg-transparent shadow-none font-medium text-slate-900 focus:ring-0">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="date_desc">Mais Recentes</SelectItem>
                                <SelectItem value="date_asc">Mais Antigos</SelectItem>
                                <SelectItem value="price_desc">Maior Valor</SelectItem>
                                <SelectItem value="price_asc">Menor Valor</SelectItem>
                                <SelectItem value="name">Nome (A-Z)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* View Mode Toggle */}
                    <div className="bg-slate-100 p-1 rounded-lg flex gap-1">
                        <Button
                            variant="ghost"
                            size="sm"
                            className={`h-8 px-3 ${viewMode === 'grid' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
                            onClick={() => setViewMode('grid')}
                        >
                            Grid
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className={`h-8 px-3 ${viewMode === 'list' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
                            onClick={() => setViewMode('list')}
                        >
                            Lista
                        </Button>
                    </div>
                </div>
            </div>

            {/* Active Filters Summary */}
            {(filters.phases.length > 0 || filters.operation || filters.supplier || filters.dateFrom || filters.dateTo) && (
                <div className="flex flex-wrap items-center gap-2 -mt-2">
                    <span className="text-sm text-slate-500">Filtros ativos:</span>
                    {filters.phases.map((phaseId: string) => {
                        const phase = PHASES.find(p => p.id === phaseId);
                        return phase ? (
                            <span key={phaseId} className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-700 text-sm rounded-full">
                                {phase.label}
                            </span>
                        ) : null;
                    })}
                    {filters.operation && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-700 text-sm rounded-full">
                            {operations.find(o => o.id.toString() === filters.operation)?.name}
                        </span>
                    )}
                    {filters.supplier && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-700 text-sm rounded-full">
                            Fornecedor: {filters.supplier}
                        </span>
                    )}
                    {(filters.dateFrom || filters.dateTo) && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-700 text-sm rounded-full">
                            Período selecionado
                        </span>
                    )}
                </div>
            )}

            {/* Main Content Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Sidebar (Desktop) */}
                <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 sticky top-[136px]">
                    <PurchasesFilters
                        filters={filters}
                        onFilterChange={setFilters}
                        operations={operationsList}
                    />
                </aside>

                {/* Results Grid/List */}
                <main className="lg:col-span-9 xl:col-span-10">
                    {/* Results Count */}
                    <div className="flex items-center justify-between mb-6">
                        <div className="text-sm text-slate-500">
                            Mostrando <span className="font-bold text-slate-900">{filteredOperations.length}</span> operações
                        </div>
                        
                        <Button 
                            onClick={() => setIsCreateOpen(true)}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-11 px-6 rounded-2xl shadow-sm transition-all"
                        >
                            <Plus className="mr-2 h-5 w-5" />
                            Nova Operação
                        </Button>

                        <CreateOperationDialog 
                            open={isCreateOpen} 
                            onOpenChange={setIsCreateOpen} 
                        />
                    </div>

                    {renderContent()}
                </main>
            </div>
        </div>
    );
}
