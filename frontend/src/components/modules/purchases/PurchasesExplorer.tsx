"use client"

import React, { useState, useEffect, useMemo } from 'react';
import { getOrders, getOperations, PurchaseOrder, ImportOperation } from '@/api/purchase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ContainerCard } from './OperationGridItem';
import { PurchasesFilters, FilterState, PHASES } from './PurchasesFilters';
import { Plus, Search, LayoutGrid, List as ListIcon, SlidersHorizontal, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

export default function PurchasesExplorer() {
    const router = useRouter();
    const [containers, setContainers] = useState<PurchaseOrder[]>([]);
    const [operations, setOperations] = useState<ImportOperation[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('date_desc');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
    
    // Filters state
    const [filters, setFilters] = useState<FilterState>({
        priceRange: [0, 1000000],
        phases: [],
        operation: '',
        supplier: '',
        dateFrom: undefined,
        dateTo: undefined,
    });

    useEffect(() => {
        loadData();
    }, []);

    async function loadData() {
        setLoading(true);
        try {
            const [ordersData, opsData] = await Promise.all([
                getOrders(),
                getOperations()
            ]);
            setContainers(ordersData);
            setOperations(opsData);
        } catch (error) {
            console.error('Failed to load data:', error);
            toast.error('Erro ao carregar dados');
        } finally {
            setLoading(false);
        }
    }

    // Apply filters and search
    const filteredContainers = useMemo(() => {
        let result = [...containers];

        // Search filter
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter(c => 
                c.name.toLowerCase().includes(query) ||
                c.id.toString().includes(query) ||
                c.supplier?.toLowerCase().includes(query) ||
                c.operation?.name.toLowerCase().includes(query)
            );
        }

        // Phase filter
        if (filters.phases.length > 0) {
            result = result.filter(c => filters.phases.includes(c.status?.toLowerCase() || ''));
        }

        // Operation filter
        if (filters.operation) {
            result = result.filter(c => c.operation_id?.toString() === filters.operation);
        }

        // Supplier filter
        if (filters.supplier) {
            const supplierQuery = filters.supplier.toLowerCase();
            result = result.filter(c => c.supplier?.toLowerCase().includes(supplierQuery));
        }

        // Price range filter
        result = result.filter(c => {
            const value = c.final_total_cost || c.total_cif || 0;
            return value >= filters.priceRange[0] && value <= filters.priceRange[1];
        });

        // Date filters
        if (filters.dateFrom) {
            result = result.filter(c => new Date(c.created_at) >= filters.dateFrom!);
        }
        if (filters.dateTo) {
            result = result.filter(c => new Date(c.created_at) <= filters.dateTo!);
        }

        // Sorting
        result.sort((a, b) => {
            switch (sortBy) {
                case 'date_desc':
                    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                case 'date_asc':
                    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                case 'price_desc':
                    return (b.final_total_cost || b.total_cif || 0) - (a.final_total_cost || a.total_cif || 0);
                case 'price_asc':
                    return (a.final_total_cost || a.total_cif || 0) - (b.final_total_cost || b.total_cif || 0);
                case 'name':
                    return a.name.localeCompare(b.name);
                default:
                    return 0;
            }
        });

        return result;
    }, [containers, searchQuery, filters, sortBy]);

    // Get operations list for filter dropdown
    const operationsList = useMemo(() => {
        return operations.map(op => ({ id: op.id, name: op.name }));
    }, [operations]);

    return (
        <div className="flex flex-col gap-6 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-in fade-in duration-500">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">Contêineres de Importação</h1>
                    <p className="text-slate-500 mt-1">
                        Acompanhe o status de cada contêiner do processo de importação.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" className="border-slate-200 text-slate-600 hidden sm:flex">
                        Exportar Relatório
                    </Button>
                    <Button 
                        className="bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-200"
                        onClick={() => router.push('/purchases/new')}
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Novo Contêiner
                    </Button>
                </div>
            </div>

            {/* Search & Controls Bar */}
            <div className="sticky top-0 z-30 bg-background/80 backdrop-blur-md py-4 -mx-4 px-4 border-b border-slate-100 flex flex-col sm:flex-row gap-4 items-center justify-between">
                {/* Search */}
                <div className="relative w-full sm:max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <Input
                        placeholder="Buscar por nome, ID, fornecedor..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 bg-white"
                    />
                </div>

                {/* Right Controls */}
                <div className="flex items-center gap-3 w-full sm:w-auto">
                    {/* Mobile Filter Button */}
                    <Sheet>
                        <SheetTrigger asChild>
                            <Button variant="outline" className="lg:hidden w-full sm:w-auto">
                                <SlidersHorizontal className="w-4 h-4 mr-2" />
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
                        <Select value={sortBy} onValueChange={setSortBy}>
                            <SelectTrigger className="w-[160px] border-none bg-transparent shadow-none font-medium text-slate-900 focus:ring-0">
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
                            className={`h-8 w-8 p-0 ${viewMode === 'grid' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
                            onClick={() => setViewMode('grid')}
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className={`h-8 w-8 p-0 ${viewMode === 'list' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
                            onClick={() => setViewMode('list')}
                        >
                            <ListIcon className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Active Filters Summary */}
            {(filters.phases.length > 0 || filters.operation || filters.supplier || filters.dateFrom || filters.dateTo) && (
                <div className="flex flex-wrap items-center gap-2 -mt-2">
                    <span className="text-sm text-slate-500">Filtros ativos:</span>
                    {filters.phases.map(phaseId => {
                        const phase = PHASES.find(p => p.id === phaseId);
                        return phase ? (
                            <span 
                                key={phaseId}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-700 text-sm rounded-full"
                            >
                                <phase.icon className="w-3 h-3" />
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
                <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 sticky top-24">
                    <PurchasesFilters 
                        filters={filters} 
                        onFilterChange={setFilters}
                        operations={operationsList}
                    />
                </aside>

                {/* Results Grid/List */}
                <main className="lg:col-span-9 xl:col-span-10">
                    {/* Results Count */}
                    <div className="mb-4 text-sm text-slate-500">
                        Mostrando <span className="font-semibold text-slate-900">{filteredContainers.length}</span> contêiner{filteredContainers.length !== 1 ? 'es' : ''}
                        {filteredContainers.length !== containers.length && ` de ${containers.length} total`}
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 gap-4">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-48 bg-slate-100 animate-pulse rounded-xl" />
                            ))}
                        </div>
                    ) : filteredContainers.length === 0 ? (
                        <div className="text-center py-20 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                            <div className="mx-auto h-12 w-12 text-slate-300 mb-4">
                                <Search className="w-full h-full" />
                            </div>
                            <h3 className="text-lg font-medium text-slate-900">Nenhum contêiner encontrado</h3>
                            <p className="text-slate-500">Tente ajustar seus filtros ou busca.</p>
                            {containers.length > 0 && (
                                <Button 
                                    variant="outline" 
                                    className="mt-4"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setFilters({
                                            priceRange: [0, 1000000],
                                            phases: [],
                                            operation: '',
                                            supplier: '',
                                            dateFrom: undefined,
                                            dateTo: undefined,
                                        });
                                    }}
                                >
                                    Limpar filtros
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4">
                            {filteredContainers.map((container) => (
                                <ContainerCard key={container.id} container={container} />
                            ))}
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
