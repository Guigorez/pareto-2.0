'use client'

import { useState } from 'react'
import { Search, Users, Calendar, Tag, Activity, CheckSquare, X } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"

interface FilterState {
    keyword: string;
    members: string[];
    status: string[];
    dueDate: string;
    labels: string[];
    activity: string;
}

const MOCK_MEMBERS = [
    { id: '1', name: 'Clara', avatar: 'https://github.com/shadcn.png' },
    { id: '2', name: 'João', avatar: 'https://i.pravatar.cc/150?u=2' },
    { id: '3', name: 'Maria', avatar: 'https://i.pravatar.cc/150?u=3' },
]

const STATUS_OPTIONS = [
    { id: 'todo', label: 'A Fazer', color: 'bg-slate-100' },
    { id: 'in_progress', label: 'Em Progresso', color: 'bg-blue-100' },
    { id: 'review', label: 'Em Revisão', color: 'bg-orange-100' },
    { id: 'done', label: 'Concluído', color: 'bg-green-100' },
]

const MOCK_LABELS = [
    { id: 'design', name: 'Design', color: 'bg-purple-500' },
    { id: 'dev', name: 'Desenvolvimento', color: 'bg-blue-500' },
    { id: 'bug', name: 'Bug', color: 'bg-red-500' },
    { id: 'feature', name: 'Feature', color: 'bg-green-500' },
    { id: 'urgent', name: 'Urgente', color: 'bg-orange-500' },
]

interface FilterPopoverProps {
    onFilterChange?: (filters: FilterState) => void;
}

export function FilterPopover({ onFilterChange }: FilterPopoverProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [filters, setFilters] = useState<FilterState>({
        keyword: '',
        members: [],
        status: [],
        dueDate: '',
        labels: [],
        activity: '',
    })

    const activeFilterCount = [
        filters.keyword,
        filters.members.length > 0,
        filters.status.length > 0,
        filters.dueDate,
        filters.labels.length > 0,
        filters.activity,
    ].filter(Boolean).length

    const handleFilterChange = (key: keyof FilterState, value: any) => {
        const newFilters = { ...filters, [key]: value }
        setFilters(newFilters)
        onFilterChange?.(newFilters)
    }

    const toggleArrayFilter = (key: 'members' | 'status' | 'labels', id: string) => {
        const current = filters[key]
        const newValue = current.includes(id)
            ? current.filter(v => v !== id)
            : [...current, id]
        handleFilterChange(key, newValue)
    }

    const clearFilters = () => {
        const emptyFilters: FilterState = {
            keyword: '',
            members: [],
            status: [],
            dueDate: '',
            labels: [],
            activity: '',
        }
        setFilters(emptyFilters)
        onFilterChange?.(emptyFilters)
    }

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-2">
                    <Search className="h-4 w-4" />
                    Filtrar
                    {activeFilterCount > 0 && (
                        <Badge variant="secondary" className="h-5 w-5 p-0 flex items-center justify-center text-[10px]">
                            {activeFilterCount}
                        </Badge>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="start">
                <div className="p-4 border-b">
                    <div className="flex items-center justify-between mb-3">
                        <h4 className="font-semibold text-sm">Filtros</h4>
                        {activeFilterCount > 0 && (
                            <button onClick={clearFilters} className="text-xs text-blue-600 hover:underline">
                                Limpar tudo
                            </button>
                        )}
                    </div>

                    {/* Palavra-chave */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                            placeholder="Pesquise cartões, membros, etiquetas..."
                            value={filters.keyword}
                            onChange={(e) => handleFilterChange('keyword', e.target.value)}
                            className="pl-9 h-9 text-sm"
                        />
                    </div>
                </div>

                <div className="max-h-[400px] overflow-y-auto">
                    {/* Membros */}
                    <div className="p-4 border-b">
                        <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-3">
                            <Users className="h-3.5 w-3.5" />
                            Membros
                        </Label>
                        <div className="space-y-2">
                            {MOCK_MEMBERS.map(member => (
                                <label key={member.id} className="flex items-center gap-3 cursor-pointer hover:bg-gray-50 p-1.5 rounded-lg -mx-1.5">
                                    <Checkbox
                                        checked={filters.members.includes(member.id)}
                                        onCheckedChange={() => toggleArrayFilter('members', member.id)}
                                    />
                                    <img src={member.avatar} alt={member.name} className="h-6 w-6 rounded-full" />
                                    <span className="text-sm">{member.name}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Status */}
                    <div className="p-4 border-b">
                        <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-3">
                            <CheckSquare className="h-3.5 w-3.5" />
                            Status do Card
                        </Label>
                        <div className="space-y-2">
                            {STATUS_OPTIONS.map(status => (
                                <label key={status.id} className="flex items-center gap-3 cursor-pointer hover:bg-gray-50 p-1.5 rounded-lg -mx-1.5">
                                    <Checkbox
                                        checked={filters.status.includes(status.id)}
                                        onCheckedChange={() => toggleArrayFilter('status', status.id)}
                                    />
                                    <span className={`h-2 w-2 rounded-full ${status.color}`} />
                                    <span className="text-sm">{status.label}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Data de Entrega */}
                    <div className="p-4 border-b">
                        <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-3">
                            <Calendar className="h-3.5 w-3.5" />
                            Data de Entrega
                        </Label>
                        <div className="space-y-2">
                            {['overdue', 'today', 'week', 'month', 'none'].map(option => (
                                <label key={option} className="flex items-center gap-3 cursor-pointer hover:bg-gray-50 p-1.5 rounded-lg -mx-1.5">
                                    <input
                                        type="radio"
                                        name="dueDate"
                                        checked={filters.dueDate === option}
                                        onChange={() => handleFilterChange('dueDate', option)}
                                        className="h-4 w-4 text-blue-600"
                                    />
                                    <span className="text-sm">
                                        {option === 'overdue' && 'Atrasado'}
                                        {option === 'today' && 'Hoje'}
                                        {option === 'week' && 'Esta semana'}
                                        {option === 'month' && 'Este mês'}
                                        {option === 'none' && 'Sem data'}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Etiquetas */}
                    <div className="p-4 border-b">
                        <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-3">
                            <Tag className="h-3.5 w-3.5" />
                            Etiquetas
                        </Label>
                        <div className="flex flex-wrap gap-2">
                            {MOCK_LABELS.map(label => (
                                <button
                                    key={label.id}
                                    onClick={() => toggleArrayFilter('labels', label.id)}
                                    className={`px-2 py-1 rounded text-xs font-medium transition-all ${filters.labels.includes(label.id)
                                            ? `${label.color} text-white`
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                        }`}
                                >
                                    {label.name}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Atividade */}
                    <div className="p-4">
                        <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-3">
                            <Activity className="h-3.5 w-3.5" />
                            Atividade
                        </Label>
                        <div className="space-y-2">
                            {['active', 'inactive', 'any'].map(option => (
                                <label key={option} className="flex items-center gap-3 cursor-pointer hover:bg-gray-50 p-1.5 rounded-lg -mx-1.5">
                                    <input
                                        type="radio"
                                        name="activity"
                                        checked={filters.activity === option}
                                        onChange={() => handleFilterChange('activity', option)}
                                        className="h-4 w-4 text-blue-600"
                                    />
                                    <span className="text-sm">
                                        {option === 'active' && 'Com atividade recente'}
                                        {option === 'inactive' && 'Sem atividade recente'}
                                        {option === 'any' && 'Qualquer atividade'}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    )
}
