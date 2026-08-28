'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ImportOperation } from '@/api/purchase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { 
    Plus, 
    Trash2, 
    RotateCcw, 
    BookmarkPlus, 
    FolderKanban, 
    Check, 
    HelpCircle,
    DollarSign,
    Anchor,
    Building2,
    Truck,
    Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export interface DynamicCostItem {
    id: string;
    name: string;
    category: 'origem' | 'nacionalizacao' | 'outros';
    currency: 'BRL' | 'USD' | '%';
    value: number;
    isAuto?: boolean;
    isRemovable?: boolean;
}

export interface CostTemplate {
    id: string;
    name: string;
    description?: string;
    items: DynamicCostItem[];
}

export const DEFAULT_PREMISSAS_ITEMS: DynamicCostItem[] = [
    // 1. Câmbio e Origem
    { id: 'exchange_rate', name: 'Dólar Compras', category: 'origem', currency: 'BRL', value: 5.40, isRemovable: false },
    { id: 'freight_value', name: 'Frete Marítimo Global', category: 'origem', currency: 'USD', value: 0.0, isRemovable: true },
    { id: 'insurance_value', name: 'Seguro Internacional Global', category: 'origem', currency: 'USD', value: 0.0, isRemovable: true },
    { id: 'thc_value', name: 'Acréscimo / Capatazia', category: 'origem', currency: 'BRL', value: 0.0, isRemovable: true },

    // 2. Nacionalização
    { id: 'freight_agent_fee', name: 'Agente de Carga', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'merchant_marine_tax', name: 'Marinha Mercante (AFRMM)', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'storage_fee', name: 'Armazenagem', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'siscomex_value', name: 'Taxa Siscomex', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isAuto: true, isRemovable: true },
    { id: 'customs_broker_fee', name: 'Desembaraço', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'li_licensing_fee', name: 'Anuência L.I.', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'other_customs_expenses', name: 'Outras Despesas Aduaneiras', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },

    // 3. Outros Custos
    { id: 'lisa_reception_fee', name: 'Recebimento Lisa', category: 'outros', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'icms_fixed_cost', name: 'ICMS', category: 'outros', currency: '%', value: 0.0, isRemovable: true },
    { id: 'inspection_fee', name: 'Inspeção', category: 'outros', currency: 'USD', value: 0.0, isRemovable: true },
    { id: 'advisory_fee', name: 'Assessoria', category: 'outros', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'national_transport_cost', name: 'Transporte Nacional', category: 'outros', currency: 'BRL', value: 0.0, isRemovable: true },
];

const PRESET_TEMPLATES: CostTemplate[] = [
    {
        id: 'default_maritimo',
        name: 'Padrão Importação Marítima (40HQ)',
        description: 'Modelo completo com AFRMM, armazenagem, Siscomex e transporte.',
        items: DEFAULT_PREMISSAS_ITEMS
    },
    {
        id: 'aereo_express',
        name: 'Importação Aérea / Courier (LCL)',
        description: 'Sem Marinha Mercante e armazenagem reduzida.',
        items: DEFAULT_PREMISSAS_ITEMS.filter(i => i.id !== 'merchant_marine_tax')
    },
    {
        id: 'navegantes_simplificado',
        name: 'Porto Navegantes / Itajaí',
        description: 'Com taxa de desova e demurrage configurados.',
        items: [
            ...DEFAULT_PREMISSAS_ITEMS,
            { id: 'custom_desova', name: 'Taxa de Desova / Terminal', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true }
        ]
    }
];

const STORAGE_TEMPLATES_KEY = 'pareto_cost_templates_v2';

interface Props {
    operation: ImportOperation;
    onChange: (updated: ImportOperation) => void;
}

export function OperationDynamicPremissas({ operation, onChange }: Props) {
    const [items, setItems] = useState<DynamicCostItem[]>([]);
    const [savedTemplates, setSavedTemplates] = useState<CostTemplate[]>([]);
    const [activeTemplateName, setActiveTemplateName] = useState<string>('Padrão Marítimo');

    // Add Custom Cost Dialog State
    const [isAddCostOpen, setIsAddCostOpen] = useState(false);
    const [targetCategory, setTargetCategory] = useState<'origem' | 'nacionalizacao' | 'outros'>('nacionalizacao');
    const [newCostName, setNewCostName] = useState('');
    const [newCostCurrency, setNewCostCurrency] = useState<'BRL' | 'USD' | '%'>('BRL');
    const [newCostValue, setNewCostValue] = useState<number>(0);

    // Save Template Dialog State
    const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false);
    const [newTemplateName, setNewTemplateName] = useState('');

    // Load templates from localStorage
    useEffect(() => {
        try {
            const raw = localStorage.getItem(STORAGE_TEMPLATES_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    setSavedTemplates(parsed);
                }
            }
        } catch (err) {
            console.error('Erro ao ler templates salvos:', err);
        }
    }, []);

    // Initialize items from operation.custom_costs or fallback to DEFAULT_PREMISSAS_ITEMS mapped with operation values
    useEffect(() => {
        if (operation.custom_costs && Array.isArray(operation.custom_costs) && operation.custom_costs.length > 0) {
            setItems(operation.custom_costs);
            return;
        }

        // Initialize from operation legacy fields
        const initial = DEFAULT_PREMISSAS_ITEMS.map(item => {
            const opVal = (operation as any)[item.id];
            return {
                ...item,
                value: typeof opVal === 'number' ? opVal : item.value
            };
        });
        setItems(initial);
    }, [operation.id]); // Only re-init when operation ID changes

    // Sync items back to operation object (both legacy fields and custom_costs)
    const syncToOperation = useCallback((newItems: DynamicCostItem[]) => {
        setItems(newItems);

        const updatedOp = { ...operation, custom_costs: newItems } as any;
        newItems.forEach(item => {
            // If the item id matches a known legacy field, update it
            if (item.id in operation || [
                'exchange_rate', 'freight_value', 'insurance_value', 'thc_value',
                'freight_agent_fee', 'merchant_marine_tax', 'storage_fee', 'siscomex_value',
                'customs_broker_fee', 'li_licensing_fee', 'other_customs_expenses',
                'lisa_reception_fee', 'icms_fixed_cost', 'inspection_fee', 'advisory_fee',
                'national_transport_cost'
            ].includes(item.id)) {
                updatedOp[item.id] = item.value;
            }
        });

        onChange(updatedOp);
    }, [operation, onChange]);

    // Update single item value
    const handleValueChange = (id: string, value: number) => {
        const next = items.map(item => item.id === id ? { ...item, value } : item);
        syncToOperation(next);
    };

    // Remove cost item
    const handleRemoveItem = (id: string, name: string) => {
        if (id === 'exchange_rate') {
            toast.error('O Dólar Compras é obrigatório e não pode ser removido.');
            return;
        }
        const next = items.filter(item => item.id !== id);
        syncToOperation(next);
        toast.info(`Custo "${name}" removido da operação.`);
    };

    // Add new custom cost item
    const handleAddCost = () => {
        if (!newCostName.trim()) {
            toast.error('Informe o nome do custo.');
            return;
        }

        const id = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const newItem: DynamicCostItem = {
            id,
            name: newCostName.trim(),
            category: targetCategory,
            currency: newCostCurrency,
            value: newCostValue || 0,
            isRemovable: true
        };

        const next = [...items, newItem];
        syncToOperation(next);
        toast.success(`Custo "${newItem.name}" adicionado!`);

        setIsAddCostOpen(false);
        setNewCostName('');
        setNewCostValue(0);
        setNewCostCurrency('BRL');
    };

    // Apply template
    const handleApplyTemplate = (template: CostTemplate) => {
        // Retain current exchange_rate if set
        const currentUsd = items.find(i => i.id === 'exchange_rate')?.value || operation.exchange_rate || 5.40;
        const mapped = template.items.map(tItem => {
            if (tItem.id === 'exchange_rate') {
                return { ...tItem, value: currentUsd };
            }
            // If operation already has a value for this id, keep it, else template default
            const existing = items.find(i => i.id === tItem.id);
            return {
                ...tItem,
                value: existing ? existing.value : tItem.value
            };
        });

        syncToOperation(mapped);
        setActiveTemplateName(template.name);
        toast.success(`Modelo "${template.name}" aplicado!`);
    };

    // Save current layout as a custom template
    const handleSaveTemplate = () => {
        if (!newTemplateName.trim()) {
            toast.error('Informe o nome do modelo.');
            return;
        }

        const newTpl: CostTemplate = {
            id: `tpl_${Date.now()}`,
            name: newTemplateName.trim(),
            items: items.map(i => ({ ...i, value: 0 })) // Save layout template with 0 base values
        };

        const updatedTemplates = [...savedTemplates, newTpl];
        setSavedTemplates(updatedTemplates);
        try {
            localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updatedTemplates));
            toast.success(`Modelo "${newTpl.name}" salvo com sucesso!`);
        } catch (err) {
            console.error(err);
            toast.error('Erro ao salvar modelo localmente');
        }

        setIsSaveTemplateOpen(false);
        setNewTemplateName('');
    };

    // Delete custom saved template
    const handleDeleteSavedTemplate = (id: string, name: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const updated = savedTemplates.filter(t => t.id !== id);
        setSavedTemplates(updated);
        try {
            localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updated));
            toast.info(`Modelo "${name}" excluído.`);
        } catch (err) {
            console.error(err);
        }
    };

    // Group items by category
    const itemsOrigem = useMemo(() => items.filter(i => i.category === 'origem'), [items]);
    const itemsNacionalizacao = useMemo(() => items.filter(i => i.category === 'nacionalizacao'), [items]);
    const itemsOutros = useMemo(() => items.filter(i => i.category === 'outros'), [items]);

    // Sum estimated expenses in BRL for quick executive summary
    const summary = useMemo(() => {
        const usdRate = items.find(i => i.id === 'exchange_rate')?.value || operation.exchange_rate || 5.40;
        let totalNacBrl = 0;
        let totalOutrosBrl = 0;
        let totalFreteUsd = 0;

        items.forEach(i => {
            const val = i.value || 0;
            if (i.category === 'origem') {
                if (i.currency === 'USD') totalFreteUsd += val;
            } else if (i.category === 'nacionalizacao') {
                totalNacBrl += i.currency === 'USD' ? val * usdRate : val;
            } else if (i.category === 'outros') {
                if (i.currency !== '%') {
                    totalOutrosBrl += i.currency === 'USD' ? val * usdRate : val;
                }
            }
        });

        return {
            usdRate,
            totalFreteUsd,
            totalNacBrl,
            totalOutrosBrl,
            totalExpensesBrl: totalNacBrl + totalOutrosBrl + (totalFreteUsd * usdRate)
        };
    }, [items, operation.exchange_rate]);

    const openAddCostDialog = (category: 'origem' | 'nacionalizacao' | 'outros') => {
        setTargetCategory(category);
        setNewCostCurrency(category === 'origem' ? 'USD' : 'BRL');
        setIsAddCostOpen(true);
    };

    return (
        <div className="space-y-5">

            {/* ── Top Dynamic Control Bar (Template Manager & Quick Actions) ── */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-muted/20 border border-border p-3.5 rounded-lg shadow-2xs">
                
                {/* Left: Template Selector & Info */}
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <FolderKanban className="w-4 h-4 text-primary" />
                        <span>Layout de Custos:</span>
                    </div>

                    {/* Template Dropdown */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-white dark:bg-zinc-900 border border-border shadow-2xs text-foreground hover:bg-muted/50 rounded-lg cursor-pointer"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                <span>{activeTemplateName}</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-64">
                            <DropdownMenuLabel className="text-[11px] font-mono text-muted-foreground uppercase">
                                Modelos Nativos do Sistema
                            </DropdownMenuLabel>
                            {PRESET_TEMPLATES.map(tpl => (
                                <DropdownMenuItem
                                    key={tpl.id}
                                    onClick={() => handleApplyTemplate(tpl)}
                                    className="cursor-pointer text-xs flex items-center justify-between"
                                >
                                    <div>
                                        <div className="font-semibold text-foreground">{tpl.name}</div>
                                        {tpl.description && (
                                            <div className="text-[10px] text-muted-foreground">{tpl.description}</div>
                                        )}
                                    </div>
                                    {activeTemplateName === tpl.name && <Check className="w-3.5 h-3.5 text-primary ml-2" />}
                                </DropdownMenuItem>
                            ))}

                            {savedTemplates.length > 0 && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="text-[11px] font-mono text-muted-foreground uppercase">
                                        Seus Modelos Salvos
                                    </DropdownMenuLabel>
                                    {savedTemplates.map(tpl => (
                                        <DropdownMenuItem
                                            key={tpl.id}
                                            onClick={() => handleApplyTemplate(tpl)}
                                            className="cursor-pointer text-xs flex items-center justify-between group"
                                        >
                                            <span className="font-semibold text-foreground truncate">{tpl.name}</span>
                                            <div className="flex items-center gap-1.5">
                                                {activeTemplateName === tpl.name && <Check className="w-3.5 h-3.5 text-primary" />}
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteSavedTemplate(tpl.id, tpl.name, e)}
                                                    className="p-1 text-muted-foreground hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                                    title="Excluir este modelo salvo"
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </DropdownMenuItem>
                                    ))}
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsSaveTemplateOpen(true)}
                        className="h-8 gap-1.5 px-3 text-xs font-medium bg-white dark:bg-zinc-900 border border-border shadow-2xs hover:bg-muted/50 rounded-lg cursor-pointer"
                        title="Salvar a lista atual de itens como um novo modelo padrão"
                    >
                        <BookmarkPlus className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="hidden sm:inline">Salvar como Modelo</span>
                    </Button>

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleApplyTemplate(PRESET_TEMPLATES[0])}
                        className="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                        title="Restaurar lista padrão de despesas"
                    >
                        <RotateCcw className="w-3 h-3" />
                        <span className="hidden md:inline">Restaurar Padrão</span>
                    </Button>
                </div>

                {/* Right: Total Summary Pill */}
                <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-muted-foreground text-[11px]">Total Despesas Fixas:</span>
                    <span className="font-bold text-foreground font-display bg-white dark:bg-zinc-900 px-2 py-0.5 rounded border border-border">
                        R$ {(summary.totalNacBrl + summary.totalOutrosBrl).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                </div>

            </div>

            {/* ── 3 Dynamic Cost Cards Grid ── */}
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                
                {/* ── Card 1: Câmbio e Frete Global ── */}
                <Card className="border-border bg-card shadow-2xs rounded-lg overflow-hidden flex flex-col justify-between">
                    <div>
                        <CardHeader className="px-4 py-2.5 bg-muted/20 border-b border-border flex flex-row items-center justify-between space-y-0">
                            <div className="flex items-center gap-1.5">
                                <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <CardTitle className="text-xs font-semibold text-foreground font-display">
                                    1. Câmbio e Origem
                                </CardTitle>
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground">
                                {itemsOrigem.length} {itemsOrigem.length === 1 ? 'item' : 'itens'}
                            </span>
                        </CardHeader>
                        <CardContent className="p-4 space-y-3.5">
                            {itemsOrigem.map(item => (
                                <CostItemRow
                                    key={item.id}
                                    item={item}
                                    onChange={(val) => handleValueChange(item.id, val)}
                                    onRemove={() => handleRemoveItem(item.id, item.name)}
                                />
                            ))}
                        </CardContent>
                    </div>

                    <div className="p-3 border-t border-border/50 bg-muted/5">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openAddCostDialog('origem')}
                            className="w-full h-8 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-dashed border-border rounded-lg gap-1.5 cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Custo de Origem</span>
                        </Button>
                    </div>
                </Card>

                {/* ── Card 2: Nacionalização ── */}
                <Card className="border-border bg-card shadow-2xs rounded-lg overflow-hidden flex flex-col justify-between">
                    <div>
                        <CardHeader className="px-4 py-2.5 bg-muted/20 border-b border-border flex flex-row items-center justify-between space-y-0">
                            <div className="flex items-center gap-1.5">
                                <Anchor className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                                <CardTitle className="text-xs font-semibold text-foreground font-display">
                                    2. Nacionalização & Porto
                                </CardTitle>
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground">
                                {itemsNacionalizacao.length} {itemsNacionalizacao.length === 1 ? 'item' : 'itens'}
                            </span>
                        </CardHeader>
                        <CardContent className="p-4 space-y-3.5">
                            {itemsNacionalizacao.map(item => (
                                <CostItemRow
                                    key={item.id}
                                    item={item}
                                    onChange={(val) => handleValueChange(item.id, val)}
                                    onRemove={() => handleRemoveItem(item.id, item.name)}
                                />
                            ))}
                        </CardContent>
                    </div>

                    <div className="p-3 border-t border-border/50 bg-muted/5">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openAddCostDialog('nacionalizacao')}
                            className="w-full h-8 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-dashed border-border rounded-lg gap-1.5 cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Custo de Nacionalização</span>
                        </Button>
                    </div>
                </Card>

                {/* ── Card 3: Outros Custos ── */}
                <Card className="border-border bg-card shadow-2xs rounded-lg overflow-hidden flex flex-col justify-between">
                    <div>
                        <CardHeader className="px-4 py-2.5 bg-muted/20 border-b border-border flex flex-row items-center justify-between space-y-0">
                            <div className="flex items-center gap-1.5">
                                <Building2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                                <CardTitle className="text-xs font-semibold text-foreground font-display">
                                    3. Outros Custos & CD
                                </CardTitle>
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground">
                                {itemsOutros.length} {itemsOutros.length === 1 ? 'item' : 'itens'}
                            </span>
                        </CardHeader>
                        <CardContent className="p-4 space-y-3.5">
                            {itemsOutros.map(item => (
                                <CostItemRow
                                    key={item.id}
                                    item={item}
                                    onChange={(val) => handleValueChange(item.id, val)}
                                    onRemove={() => handleRemoveItem(item.id, item.name)}
                                />
                            ))}
                        </CardContent>
                    </div>

                    <div className="p-3 border-t border-border/50 bg-muted/5">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openAddCostDialog('outros')}
                            className="w-full h-8 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-dashed border-border rounded-lg gap-1.5 cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Outro Custo</span>
                        </Button>
                    </div>
                </Card>

            </div>

            {/* ── Add Cost Dialog ── */}
            <Dialog open={isAddCostOpen} onOpenChange={setIsAddCostOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display">
                            Adicionar Novo Custo Dinâmico
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2 text-xs">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium">Nome do Custo / Despesa</Label>
                            <Input
                                placeholder="ex: Demurrage, Inspeção SGS, Capatazia Extra..."
                                value={newCostName}
                                onChange={(e) => setNewCostName(e.target.value)}
                                className="h-9 text-xs"
                                autoFocus
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium">Categoria</Label>
                                <select
                                    value={targetCategory}
                                    onChange={(e) => setTargetCategory(e.target.value as any)}
                                    className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-2xs"
                                >
                                    <option value="origem">1. Câmbio e Origem</option>
                                    <option value="nacionalizacao">2. Nacionalização & Porto</option>
                                    <option value="outros">3. Outros Custos & CD</option>
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium">Moeda / Tipo</Label>
                                <select
                                    value={newCostCurrency}
                                    onChange={(e) => setNewCostCurrency(e.target.value as any)}
                                    className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-2xs"
                                >
                                    <option value="BRL">R$ (Reais)</option>
                                    <option value="USD">US$ (Dólar)</option>
                                    <option value="%">% (Percentual)</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium">Valor Inicial</Label>
                            <Input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                value={newCostValue || ''}
                                onChange={(e) => setNewCostValue(parseFloat(e.target.value) || 0)}
                                className="h-9 text-xs font-mono"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setIsAddCostOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" onClick={handleAddCost} className="bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold">
                            Adicionar ao Layout
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Save Template Dialog ── */}
            <Dialog open={isSaveTemplateOpen} onOpenChange={setIsSaveTemplateOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display">
                            Salvar Layout Atual como Modelo
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2 text-xs">
                        <p className="text-muted-foreground leading-relaxed">
                            Este modelo guardará a estrutura e os nomes dos custos configurados para serem reutilizados em novas operações com 1 clique.
                        </p>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium">Nome do Modelo</Label>
                            <Input
                                placeholder="ex: Padrão Santos 40HQ, Importação Aérea Express..."
                                value={newTemplateName}
                                onChange={(e) => setNewTemplateName(e.target.value)}
                                className="h-9 text-xs"
                                autoFocus
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setIsSaveTemplateOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" onClick={handleSaveTemplate} className="bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold">
                            Salvar Modelo
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}

// ── Individual Dynamic Cost Row Component ──
interface CostItemRowProps {
    item: DynamicCostItem;
    onChange: (value: number) => void;
    onRemove: () => void;
}

function CostItemRow({ item, onChange, onRemove }: CostItemRowProps) {
    const [isFocused, setIsFocused] = useState(false);
    const [localStr, setLocalStr] = useState(item.value === 0 || item.value == null ? '' : item.value.toString());

    useEffect(() => {
        if (!isFocused) {
            setLocalStr(item.value === 0 || item.value == null ? '' : item.value.toString());
        }
    }, [item.value, isFocused]);

    const prefix = item.currency === 'USD' ? 'US$' : item.currency === '%' ? '%' : 'R$';

    return (
        <div className="space-y-1 group/item relative">
            <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                    <span>{item.name} ({prefix})</span>
                    {item.isAuto && (
                        <span className="text-[9px] border border-border bg-muted/60 text-muted-foreground px-1.5 py-0.2 rounded font-mono uppercase tracking-wider">
                            AUTOMÁTICO
                        </span>
                    )}
                </Label>

                {item.isRemovable !== false && (
                    <button
                        type="button"
                        onClick={onRemove}
                        className="opacity-0 group-hover/item:opacity-100 p-1 text-muted-foreground hover:text-rose-500 rounded transition-all cursor-pointer"
                        title={`Remover ${item.name}`}
                    >
                        <Trash2 className="w-3 h-3" />
                    </button>
                )}
            </div>

            <div className="relative">
                <Input
                    type="number"
                    step="0.01"
                    value={item.isAuto ? (item.value || 0) : localStr}
                    readOnly={item.isAuto}
                    onChange={(e) => {
                        setLocalStr(e.target.value);
                        const num = parseFloat(e.target.value);
                        onChange(isNaN(num) ? 0 : num);
                    }}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => {
                        setIsFocused(false);
                        const num = parseFloat(localStr);
                        onChange(isNaN(num) ? 0 : num);
                    }}
                    placeholder="0,00"
                    className={cn(
                        "font-mono tabular-nums text-xs h-8 bg-background border-border",
                        item.isAuto && "bg-muted/30 text-muted-foreground cursor-not-allowed"
                    )}
                />
            </div>
        </div>
    );
}
