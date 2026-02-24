"use client"

import React, { useState, useEffect, useMemo } from 'react';
import { getOrders, getOperations, PurchaseOrder, ImportOperation, updateOperation, deleteOperation } from '@/api/purchase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { OperationGridCard } from './OperationGridItem';
import { PurchasesFilters, FilterState, PHASES } from './PurchasesFilters';
import { Plus, Search, LayoutGrid, List as ListIcon, SlidersHorizontal, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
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

    // Modals state
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [editingOperation, setEditingOperation] = useState<ImportOperation | null>(null);
    const [editName, setEditName] = useState('');

    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [operationToDelete, setOperationToDelete] = useState<ImportOperation | null>(null);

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

    async function handleUpdateOperation() {
        if (!editingOperation || !editName.trim()) return;
        try {
            await updateOperation(editingOperation.id, { name: editName });
            toast.success('Operação atualizada com sucesso!');
            setIsEditOpen(false);
            setEditingOperation(null);
            loadData();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar operação');
        }
    }

    async function handleDeleteOperation() {
        if (!operationToDelete) return;
        try {
            await deleteOperation(operationToDelete.id);
            toast.success('Operação excluída com sucesso!');
            setIsDeleteOpen(false);
            setOperationToDelete(null);
            loadData();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao excluir operação');
        }
    }

    // Apply filters and search
    const filteredOperations = useMemo(() => {
        let result = [...operations];

        // Search filter
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter(o => {
                const supplierText = o.containers?.map(c => c.supplier).join(' ') || '';
                return o.name.toLowerCase().includes(query) ||
                    o.id.toString().includes(query) ||
                    supplierText.toLowerCase().includes(query) ||
                    (o.description && o.description.toLowerCase().includes(query));
            });
        }

        // Phase filter
        if (filters.phases.length > 0) {
            result = result.filter(o => filters.phases.includes(o.status?.toLowerCase() || 'planning'));
        }

        // Operation filter
        if (filters.operation) {
            result = result.filter(o => o.id.toString() === filters.operation);
        }

        // Supplier filter
        if (filters.supplier) {
            const supplierQuery = filters.supplier.toLowerCase();
            result = result.filter(o => {
                const uniqueSuppliers = Array.from(new Set(o.containers?.map(c => c.supplier).filter(Boolean)));
                return uniqueSuppliers.some(s => String(s).toLowerCase().includes(supplierQuery));
            });
        }

        // Price range filter
        result = result.filter(o => {
            let totalValue = 0;
            o.containers?.forEach(c => {
                totalValue += c.final_total_cost || c.total_cif || 0;
            });
            return totalValue >= filters.priceRange[0] && totalValue <= filters.priceRange[1];
        });

        // Date filters
        if (filters.dateFrom) {
            result = result.filter(o => new Date(o.created_at) >= filters.dateFrom!);
        }
        if (filters.dateTo) {
            result = result.filter(o => new Date(o.created_at) <= filters.dateTo!);
        }

        // Sorting
        result.sort((a, b) => {
            switch (sortBy) {
                case 'date_desc':
                    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                case 'date_asc':
                    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                case 'price_desc': {
                    let aVal = 0; let bVal = 0;
                    a.containers?.forEach(c => aVal += c.final_total_cost || c.total_cif || 0);
                    b.containers?.forEach(c => bVal += c.final_total_cost || c.total_cif || 0);
                    return bVal - aVal;
                }
                case 'price_asc': {
                    let aVal = 0; let bVal = 0;
                    a.containers?.forEach(c => aVal += c.final_total_cost || c.total_cif || 0);
                    b.containers?.forEach(c => bVal += c.final_total_cost || c.total_cif || 0);
                    return aVal - bVal;
                }
                case 'name':
                    return a.name.localeCompare(b.name);
                default:
                    return 0;
            }
        });

        return result;
    }, [operations, searchQuery, filters, sortBy]);

    // Get operations list for filter dropdown
    const operationsList = useMemo(() => {
        return operations.map(op => ({ id: op.id, name: op.name }));
    }, [operations]);

    return (
        <div className="flex flex-col gap-6 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-in fade-in duration-500">
            {/* Header Section removed (moved to SecondaryHeader) */}

            {/* Search & Controls Bar */}
            <div className="sticky top-[120px] z-10 bg-white py-4 -mx-4 px-4 border-b border-slate-200 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
                {/* Left side: View Title or secondary info */}
                <div className="flex items-center gap-4">
                    <span className="text-sm font-semibold text-slate-500">
                        Visualização em {viewMode === 'grid' ? 'Grid' : 'Lista'}
                    </span>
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
                    <div className="mb-4 text-sm text-slate-500">
                        Mostrando <span className="font-semibold text-slate-900">{filteredOperations.length}</span> operaç{filteredOperations.length !== 1 ? 'ões' : 'ão'}
                        {filteredOperations.length !== operations.length && ` de ${operations.length} total`}
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                            {[1, 2, 3, 4, 5, 6].map((i) => (
                                <div key={i} className="bg-white rounded-2xl border border-slate-100 p-5 space-y-4 shadow-sm">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-2">
                                            <Skeleton className="h-6 w-32" />
                                            <Skeleton className="h-4 w-48" />
                                        </div>
                                        <Skeleton className="h-6 w-20 rounded-full" />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <Skeleton className="h-8 w-full" />
                                        <Skeleton className="h-8 w-full" />
                                    </div>
                                    <Skeleton className="h-[60px] w-full mt-4" />
                                </div>
                            ))}
                        </div>
                    ) : filteredOperations.length === 0 ? (
                        <div className="text-center py-20 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                            <div className="mx-auto h-12 w-12 text-slate-300 mb-4">
                                <Search className="w-full h-full" />
                            </div>
                            <h3 className="text-lg font-medium text-slate-900">Nenhuma operação encontrada</h3>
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
                            {filteredOperations.map((op) => (
                                <OperationGridCard
                                    key={op.id}
                                    operation={op}
                                    onEdit={(c) => {
                                        setEditingOperation(c);
                                        setEditName(c.name);
                                        setIsEditOpen(true);
                                    }}
                                    onDelete={(c) => {
                                        setOperationToDelete(c);
                                        setIsDeleteOpen(true);
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </main>
            </div>

            {/* Edit Operation Modal */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Editar Operação</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="edit-name">Nome da Operação</Label>
                            <Input
                                id="edit-name"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                placeholder="Ex: OP-01"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditOpen(false)}>Cancelar</Button>
                        <Button onClick={handleUpdateOperation}>Salvar Alterações</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Operation Alert */}
            <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir Operação?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tem certeza que deseja excluir a operação <strong className="text-slate-900">{operationToDelete?.name}</strong>? Esta ação não pode ser desfeita e todos os itens vinculados serão afetados.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setOperationToDelete(null)}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteOperation} className="bg-red-600 hover:bg-red-700">
                            Sim, excluir
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
