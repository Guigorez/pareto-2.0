"use client"

import React from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { 
    Handshake, 
    Factory, 
    Truck, 
    Ship, 
    TrainFront,
    ShieldCheck, 
    PackageCheck,
    X,
    Filter,
    CalendarDays
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';

export interface FilterState {
    priceRange: [number, number];
    phases: string[];
    operation: string;
    supplier: string;
    dateFrom: Date | undefined;
    dateTo: Date | undefined;
}

const PHASES = [
    { id: 'negociacao', label: 'Negociação', icon: Handshake, color: 'text-purple-600 bg-purple-50' },
    { id: 'fabricacao', label: 'Fabricação', icon: Factory, color: 'text-amber-600 bg-amber-50' },
    { id: 'estufagem', label: 'Estufagem', icon: Truck, color: 'text-orange-600 bg-orange-50' },
    { id: 'embarcado', label: 'Embarcado', icon: Ship, color: 'text-cyan-600 bg-cyan-50' },
    { id: 'transporte', label: 'Transporte', icon: TrainFront, color: 'text-blue-600 bg-blue-50' },
    { id: 'aduana', label: 'Aduana', icon: ShieldCheck, color: 'text-red-600 bg-red-50' },
    { id: 'entregue', label: 'Entregue', icon: PackageCheck, color: 'text-emerald-600 bg-emerald-50' },
];

interface PurchasesFiltersProps {
    className?: string;
    filters: FilterState;
    onFilterChange: (filters: FilterState) => void;
    operations: { id: number; name: string }[];
}

export function PurchasesFilters({ className, filters, onFilterChange, operations }: PurchasesFiltersProps) {
    const handlePhaseToggle = (phaseId: string) => {
        const newPhases = filters.phases.includes(phaseId)
            ? filters.phases.filter(p => p !== phaseId)
            : [...filters.phases, phaseId];
        onFilterChange({ ...filters, phases: newPhases });
    };

    const clearFilters = () => {
        onFilterChange({
            priceRange: [0, 1000000],
            phases: [],
            operation: '',
            supplier: '',
            dateFrom: undefined,
            dateTo: undefined,
        });
    };

    const hasActiveFilters = 
        filters.phases.length > 0 || 
        filters.operation || 
        filters.supplier ||
        filters.dateFrom ||
        filters.dateTo ||
        filters.priceRange[0] > 0 ||
        filters.priceRange[1] < 1000000;

    return (
        <Card className={`h-fit border-none shadow-none bg-transparent ${className}`}>
            <div className="mb-6 flex items-center justify-between">
                <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                    <Filter className="w-4 h-4" />
                    Filtros
                </h3>
                {hasActiveFilters && (
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        className="text-xs text-slate-500 h-8 hover:text-red-500"
                        onClick={clearFilters}
                    >
                        <X className="w-3 h-3 mr-1" />
                        Limpar
                    </Button>
                )}
            </div>

            <div className="space-y-8 pr-4">
                {/* Price Range Filter */}
                <div className="space-y-4">
                    <div className="flex justify-between items-center">
                        <Label className="text-sm font-semibold text-slate-700">Faixa de Preço</Label>
                    </div>
                    <div className="pt-2 px-1">
                        <Slider
                            value={filters.priceRange}
                            max={1000000}
                            step={10000}
                            onValueChange={(value) => onFilterChange({ ...filters, priceRange: value as [number, number] })}
                            className="py-4"
                        />
                    </div>
                    <div className="flex justify-between text-xs text-slate-500 font-mono">
                        <span className="px-2 py-1 bg-slate-100 rounded">
                            R$ {filters.priceRange[0].toLocaleString()}
                        </span>
                        <span className="px-2 py-1 bg-slate-100 rounded">
                            R$ {filters.priceRange[1].toLocaleString()}
                        </span>
                    </div>
                </div>

                <Separator />

                {/* Phase/Fase Filter */}
                <div className="space-y-4">
                    <Label className="text-sm font-semibold text-slate-700">Fase do Processo</Label>
                    <div className="space-y-2">
                        {PHASES.map((phase) => {
                            const Icon = phase.icon;
                            const isSelected = filters.phases.includes(phase.id);
                            return (
                                <div 
                                    key={phase.id}
                                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                                        isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                                    }`}
                                    onClick={() => handlePhaseToggle(phase.id)}
                                >
                                    <div className={`p-1.5 rounded ${phase.color}`}>
                                        <Icon className="w-4 h-4" />
                                    </div>
                                    <span className={`text-sm font-medium flex-1 ${
                                        isSelected ? 'text-slate-900' : 'text-slate-600'
                                    }`}>
                                        {phase.label}
                                    </span>
                                    <Checkbox 
                                        checked={isSelected}
                                        className="border-slate-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                    />
                                </div>
                            );
                        })}
                    </div>
                </div>

                <Separator />

                {/* Operation Filter */}
                <div className="space-y-3">
                    <Label className="text-sm font-semibold text-slate-700">Operação</Label>
                    <Select 
                        value={filters.operation || "all"} 
                        onValueChange={(value) => onFilterChange({ ...filters, operation: value === "all" ? "" : value })}
                    >
                        <SelectTrigger className="border-slate-200">
                            <SelectValue placeholder="Todas as operações" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Todas as operações</SelectItem>
                            {operations.map((op) => (
                                <SelectItem key={op.id} value={op.id.toString()}>
                                    {op.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <Separator />

                {/* Supplier Filter */}
                <div className="space-y-3">
                    <Label className="text-sm font-semibold text-slate-700">Fornecedor</Label>
                    <Input
                        placeholder="Buscar fornecedor..."
                        value={filters.supplier}
                        onChange={(e) => onFilterChange({ ...filters, supplier: e.target.value })}
                        className="border-slate-200"
                    />
                </div>

                <Separator />

                {/* Date Filter */}
                <div className="space-y-3">
                    <Label className="text-sm font-semibold text-slate-700">Período</Label>
                    <div className="space-y-2">
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    className="w-full justify-start text-left font-normal border-slate-200"
                                >
                                    <CalendarDays className="mr-2 h-4 w-4" />
                                    {filters.dateFrom ? (
                                        format(filters.dateFrom, "dd/MM/yyyy", { locale: ptBR })
                                    ) : (
                                        <span className="text-slate-500">Data inicial</span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    mode="single"
                                    selected={filters.dateFrom}
                                    onSelect={(date) => onFilterChange({ ...filters, dateFrom: date })}
                                    initialFocus
                                />
                            </PopoverContent>
                        </Popover>

                        <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    className="w-full justify-start text-left font-normal border-slate-200"
                                >
                                    <CalendarDays className="mr-2 h-4 w-4" />
                                    {filters.dateTo ? (
                                        format(filters.dateTo, "dd/MM/yyyy", { locale: ptBR })
                                    ) : (
                                        <span className="text-slate-500">Data final</span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    mode="single"
                                    selected={filters.dateTo}
                                    onSelect={(date) => onFilterChange({ ...filters, dateTo: date })}
                                    initialFocus
                                />
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>
            </div>
        </Card>
    );
}

export { PHASES };
