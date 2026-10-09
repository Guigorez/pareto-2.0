'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { ImportOperation, PurchaseCustomCost } from '@/api/purchase';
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
    Save,
    DollarSign,
    Anchor,
    Building2,
    Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export type DynamicCostItem = PurchaseCustomCost;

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
    { id: 'siscomex_value', name: 'Taxa Siscomex', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isAuto: false, isRemovable: true },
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

export const BENCHMARK_MARITIMO_40HQ: DynamicCostItem[] = [
    { id: 'exchange_rate', name: 'Dólar Compras', category: 'origem', currency: 'BRL', value: 5.40, isRemovable: false },
    { id: 'freight_value', name: 'Frete Marítimo Global', category: 'origem', currency: 'USD', value: 2800.0, isRemovable: true },
    { id: 'insurance_value', name: 'Seguro Internacional Global', category: 'origem', currency: 'USD', value: 150.0, isRemovable: true },
    { id: 'thc_value', name: 'Acréscimo / Capatazia', category: 'origem', currency: 'BRL', value: 1500.0, isRemovable: true },

    { id: 'freight_agent_fee', name: 'Agente de Carga', category: 'nacionalizacao', currency: 'BRL', value: 850.0, isRemovable: true },
    { id: 'merchant_marine_tax', name: 'Marinha Mercante (AFRMM)', category: 'nacionalizacao', currency: 'BRL', value: 1200.0, isRemovable: true },
    { id: 'storage_fee', name: 'Armazenagem', category: 'nacionalizacao', currency: 'BRL', value: 3200.0, isRemovable: true },
    { id: 'siscomex_value', name: 'Taxa Siscomex', category: 'nacionalizacao', currency: 'BRL', value: 214.50, isAuto: false, isRemovable: true },
    { id: 'customs_broker_fee', name: 'Desembaraço Aduaneiro', category: 'nacionalizacao', currency: 'BRL', value: 1800.0, isRemovable: true },
    { id: 'li_licensing_fee', name: 'Anuência L.I.', category: 'nacionalizacao', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'other_customs_expenses', name: 'Outras Despesas Aduaneiras', category: 'nacionalizacao', currency: 'BRL', value: 500.0, isRemovable: true },

    { id: 'lisa_reception_fee', name: 'Recebimento Lisa', category: 'outros', currency: 'BRL', value: 450.0, isRemovable: true },
    { id: 'icms_fixed_cost', name: 'ICMS', category: 'outros', currency: '%', value: 0.0, isRemovable: true },
    { id: 'inspection_fee', name: 'Inspeção', category: 'outros', currency: 'USD', value: 0.0, isRemovable: true },
    { id: 'advisory_fee', name: 'Assessoria', category: 'outros', currency: 'BRL', value: 0.0, isRemovable: true },
    { id: 'national_transport_cost', name: 'Transporte Nacional', category: 'outros', currency: 'BRL', value: 2200.0, isRemovable: true },
];

export const BENCHMARK_NAVEGANTES: DynamicCostItem[] = [
    { id: 'exchange_rate', name: 'Dólar Compras', category: 'origem', currency: 'BRL', value: 5.40, isRemovable: false },
    { id: 'freight_value', name: 'Frete Marítimo Global', category: 'origem', currency: 'USD', value: 2900.0, isRemovable: true },
    { id: 'insurance_value', name: 'Seguro Internacional Global', category: 'origem', currency: 'USD', value: 160.0, isRemovable: true },
    { id: 'thc_value', name: 'Acréscimo / Capatazia', category: 'origem', currency: 'BRL', value: 1600.0, isRemovable: true },

    { id: 'freight_agent_fee', name: 'Agente de Carga', category: 'nacionalizacao', currency: 'BRL', value: 900.0, isRemovable: true },
    { id: 'merchant_marine_tax', name: 'Marinha Mercante (AFRMM)', category: 'nacionalizacao', currency: 'BRL', value: 1250.0, isRemovable: true },
    { id: 'storage_fee', name: 'Armazenagem', category: 'nacionalizacao', currency: 'BRL', value: 3100.0, isRemovable: true },
    { id: 'siscomex_value', name: 'Taxa Siscomex', category: 'nacionalizacao', currency: 'BRL', value: 214.50, isAuto: false, isRemovable: true },
    { id: 'customs_broker_fee', name: 'Desembaraço Aduaneiro', category: 'nacionalizacao', currency: 'BRL', value: 1800.0, isRemovable: true },
    { id: 'custom_desova', name: 'Taxa de Desova / Terminal', category: 'nacionalizacao', currency: 'BRL', value: 850.0, isRemovable: true },
    { id: 'other_customs_expenses', name: 'Outras Despesas Aduaneiras', category: 'nacionalizacao', currency: 'BRL', value: 400.0, isRemovable: true },

    { id: 'lisa_reception_fee', name: 'Recebimento Lisa', category: 'outros', currency: 'BRL', value: 450.0, isRemovable: true },
    { id: 'icms_fixed_cost', name: 'ICMS', category: 'outros', currency: '%', value: 0.0, isRemovable: true },
    { id: 'national_transport_cost', name: 'Transporte Nacional', category: 'outros', currency: 'BRL', value: 1900.0, isRemovable: true },
];

export const BENCHMARK_AEREO: DynamicCostItem[] = [
    { id: 'exchange_rate', name: 'Dólar Compras', category: 'origem', currency: 'BRL', value: 5.40, isRemovable: false },
    { id: 'freight_value', name: 'Frete Aéreo Global', category: 'origem', currency: 'USD', value: 950.0, isRemovable: true },
    { id: 'insurance_value', name: 'Seguro Internacional', category: 'origem', currency: 'USD', value: 80.0, isRemovable: true },
    { id: 'thc_value', name: 'Capatazia Aeroportuária', category: 'origem', currency: 'BRL', value: 600.0, isRemovable: true },

    { id: 'freight_agent_fee', name: 'Agente de Carga', category: 'nacionalizacao', currency: 'BRL', value: 450.0, isRemovable: true },
    { id: 'storage_fee', name: 'Armazenagem TECA', category: 'nacionalizacao', currency: 'BRL', value: 1200.0, isRemovable: true },
    { id: 'siscomex_value', name: 'Taxa Siscomex', category: 'nacionalizacao', currency: 'BRL', value: 214.50, isAuto: false, isRemovable: true },
    { id: 'customs_broker_fee', name: 'Desembaraço Aéreo', category: 'nacionalizacao', currency: 'BRL', value: 1500.0, isRemovable: true },

    { id: 'national_transport_cost', name: 'Transporte Rodoviário', category: 'outros', currency: 'BRL', value: 800.0, isRemovable: true },
];

export const PRESET_TEMPLATES: CostTemplate[] = [
    {
        id: 'maritimo_40hq_ref',
        name: 'Padrão Marítimo 40HQ (Referência)',
        description: 'Modelo completo com AFRMM, armazenagem, Siscomex e frete marítimo.',
        items: BENCHMARK_MARITIMO_40HQ
    },
    {
        id: 'navegantes_40hq_ref',
        name: 'Porto Navegantes / Itajaí (40HQ)',
        description: 'Com taxa de desova, AFRMM e transporte regional.',
        items: BENCHMARK_NAVEGANTES
    },
    {
        id: 'aereo_courier_ref',
        name: 'Importação Aérea / Courier (LCL)',
        description: 'Sem Marinha Mercante e armazenagem aeroportuária.',
        items: BENCHMARK_AEREO
    },
    {
        id: 'base_zerado',
        name: 'Estrutura Base (Valores Zerados)',
        description: 'Lista completa de 16 despesas com valores em branco (R$ 0,00).',
        items: DEFAULT_PREMISSAS_ITEMS.map(i => ({ ...i, value: 0 }))
    }
];

const STORAGE_TEMPLATES_KEY = 'pareto_cost_templates_v2';

function readSavedTemplates(): CostTemplate[] {
    if (typeof window === 'undefined') return [];

    try {
        const raw = window.localStorage.getItem(STORAGE_TEMPLATES_KEY);
        if (!raw) return [];

        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as CostTemplate[]) : [];
    } catch (err) {
        console.error('Erro ao ler templates salvos:', err);
        return [];
    }
}

function getTemplateSummary(template: CostTemplate, usdRate: number = 5.40): { count: number; totalBrl: number; hasValues: boolean } {
    let totalBrl = 0;
    let hasValues = false;
    (template.items || []).forEach(item => {
        const val = item.value || 0;
        if (val > 0) hasValues = true;
        if (item.category !== 'origem') {
            totalBrl += item.currency === 'USD' ? val * usdRate : (item.currency === '%' ? 0 : val);
        } else if (item.id !== 'exchange_rate') {
            totalBrl += item.currency === 'USD' ? val * usdRate : val;
        }
    });
    return { count: (template.items || []).length, totalBrl, hasValues };
}

function getInitialItems(operation: ImportOperation): DynamicCostItem[] {
    if (operation.custom_costs && operation.custom_costs.length > 0) {
        return operation.custom_costs;
    }

    const operationFields = operation as unknown as Record<string, unknown>;
    return DEFAULT_PREMISSAS_ITEMS.map(item => {
        const opVal = operationFields[item.id];
        return {
            ...item,
            value: typeof opVal === 'number' 
                ? opVal 
                : (item.id === 'exchange_rate' ? (operation.exchange_rate || 5.40) : item.value)
        };
    });
}

function parseBrazilianNumber(strVal: string): number {
    if (!strVal || !strVal.trim()) return 0;
    const clean = strVal.trim();
    if (clean.includes(',') && clean.includes('.')) {
        return parseFloat(clean.replace(/\./g, '').replace(',', '.')) || 0;
    }
    if (clean.includes(',')) {
        return parseFloat(clean.replace(',', '.')) || 0;
    }
    return parseFloat(clean) || 0;
}

interface Props {
    operation: ImportOperation;
    onChange: (updated: ImportOperation) => void;
}

export function OperationDynamicPremissas({ operation, onChange }: Props) {
    const [items, setItems] = useState<DynamicCostItem[]>(() => getInitialItems(operation));
    const [savedTemplates, setSavedTemplates] = useState<CostTemplate[]>(readSavedTemplates);
    const [activeTemplateName, setActiveTemplateName] = useState<string>('Padrão Marítimo 40HQ (Referência)');

    // Add Custom Cost Dialog State
    const [isAddCostOpen, setIsAddCostOpen] = useState(false);
    const [targetCategory, setTargetCategory] = useState<'origem' | 'nacionalizacao' | 'outros'>('nacionalizacao');
    const [newCostName, setNewCostName] = useState('');
    const [newCostCurrency, setNewCostCurrency] = useState<'BRL' | 'USD' | '%'>('BRL');
    const [newCostValue, setNewCostValue] = useState<number>(0);

    // Save Template Dialog State
    const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false);
    const [newTemplateName, setNewTemplateName] = useState('');
    const [saveWithValues, setSaveWithValues] = useState<boolean>(true);

    // Check if current active template is a user-saved custom template
    const activeSavedTemplate = useMemo(() => {
        return savedTemplates.find(t => t.name.toLowerCase() === activeTemplateName.toLowerCase());
    }, [savedTemplates, activeTemplateName]);

    // Sync items back to operation object (both legacy fields and custom_costs)
    const syncToOperation = useCallback((newItems: DynamicCostItem[]) => {
        setItems(newItems);

        const updatedOp = { ...operation, custom_costs: newItems } as ImportOperation & Record<string, unknown>;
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

    // Apply template (applies both structure and template values!)
    const handleApplyTemplate = (template: CostTemplate) => {
        // Retain current exchange_rate if already set (> 0) in the operation, otherwise use template's
        const currentUsd = items.find(i => i.id === 'exchange_rate')?.value || operation.exchange_rate || 5.40;
        const hasNonZeroValues = template.items.some(i => i.id !== 'exchange_rate' && (i.value || 0) > 0);

        const mapped: DynamicCostItem[] = template.items.map(tItem => {
            if (tItem.id === 'exchange_rate') {
                return { 
                    ...tItem, 
                    value: (currentUsd && currentUsd > 0) ? currentUsd : (tItem.value || 5.40) 
                };
            }
            return {
                ...tItem,
                value: typeof tItem.value === 'number' ? tItem.value : 0
            };
        });

        syncToOperation(mapped);
        setActiveTemplateName(template.name);

        if (hasNonZeroValues) {
            toast.success(`Modelo "${template.name}" aplicado! Valores de referência carregados.`);
        } else {
            toast.info(`Layout "${template.name}" aplicado (estrutura sem valores salvos). Preencha os campos e salve para memorizar.`);
        }
    };

    // Save current layout and values as a custom template
    const handleSaveTemplate = () => {
        if (!newTemplateName.trim()) {
            toast.error('Informe o nome do modelo.');
            return;
        }

        const trimmedName = newTemplateName.trim();
        const newItems = saveWithValues
            ? items.map(i => ({ ...i }))
            : items.map(i => ({ ...i, value: 0 }));

        const existingIndex = savedTemplates.findIndex(
            t => t.name.toLowerCase() === trimmedName.toLowerCase()
        );

        const newTpl: CostTemplate = {
            id: existingIndex >= 0 ? savedTemplates[existingIndex].id : `tpl_${Date.now()}`,
            name: trimmedName,
            description: `${newItems.length} itens ${saveWithValues ? 'com valores salvos' : '(valores zerados)'}`,
            items: newItems
        };

        let updatedTemplates: CostTemplate[];
        if (existingIndex >= 0) {
            updatedTemplates = [...savedTemplates];
            updatedTemplates[existingIndex] = newTpl;
            toast.success(`Modelo "${trimmedName}" atualizado com os valores da tela!`);
        } else {
            updatedTemplates = [...savedTemplates, newTpl];
            toast.success(`Modelo "${trimmedName}" salvo com sucesso!`);
        }

        setSavedTemplates(updatedTemplates);
        setActiveTemplateName(trimmedName);

        try {
            localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updatedTemplates));
        } catch (err) {
            console.error(err);
            toast.error('Erro ao salvar modelo localmente');
        }

        setIsSaveTemplateOpen(false);
        setNewTemplateName('');
    };

    // Quick Update active custom template with current screen values
    const handleQuickUpdateActiveTemplate = () => {
        if (!activeSavedTemplate) return;

        const updatedTpl: CostTemplate = {
            ...activeSavedTemplate,
            description: `${items.length} itens com valores salvos`,
            items: items.map(i => ({ ...i }))
        };

        const updated = savedTemplates.map(t => t.id === activeSavedTemplate.id ? updatedTpl : t);
        setSavedTemplates(updated);

        try {
            localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updated));
            toast.success(`Modelo "${activeSavedTemplate.name}" atualizado com os valores atuais da tela!`);
        } catch (err) {
            console.error(err);
            toast.error('Erro ao atualizar modelo localmente');
        }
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
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-muted/20 border border-border p-3.5 rounded-lg">
                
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
                                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-white dark:bg-zinc-900 border border-border text-foreground hover:bg-muted/50 rounded-lg cursor-pointer"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                <span>{activeTemplateName}</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-72">
                            <DropdownMenuLabel className="text-[11px] font-mono text-muted-foreground uppercase">
                                Modelos Nativos do Sistema
                            </DropdownMenuLabel>
                            {PRESET_TEMPLATES.map(tpl => {
                                const tplSum = getTemplateSummary(tpl, summary.usdRate);
                                return (
                                    <DropdownMenuItem
                                        key={tpl.id}
                                        onClick={() => handleApplyTemplate(tpl)}
                                        className="cursor-pointer text-xs flex items-center justify-between py-2"
                                    >
                                        <div className="min-w-0 pr-2">
                                            <div className="font-semibold text-foreground truncate">{tpl.name}</div>
                                            <div className="text-[10px] text-muted-foreground truncate">
                                                {tplSum.hasValues 
                                                    ? `${tplSum.count} itens • R$ ${tplSum.totalBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                    : `${tplSum.count} itens • Valores em branco`}
                                            </div>
                                        </div>
                                        {activeTemplateName === tpl.name && <Check className="w-3.5 h-3.5 text-primary shrink-0 ml-2" />}
                                    </DropdownMenuItem>
                                );
                            })}

                            {savedTemplates.length > 0 && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="text-[11px] font-mono text-muted-foreground uppercase">
                                        Seus Modelos Salvos
                                    </DropdownMenuLabel>
                                    {savedTemplates.map(tpl => {
                                        const tplSum = getTemplateSummary(tpl, summary.usdRate);
                                        return (
                                            <DropdownMenuItem
                                                key={tpl.id}
                                                onClick={() => handleApplyTemplate(tpl)}
                                                className="cursor-pointer text-xs flex items-center justify-between group py-2"
                                            >
                                                <div className="min-w-0 pr-2">
                                                    <span className="font-semibold text-foreground truncate block">{tpl.name}</span>
                                                    <span className="text-[10px] text-muted-foreground truncate block">
                                                        {tplSum.hasValues
                                                            ? `${tplSum.count} itens • R$ ${tplSum.totalBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                            : `${tplSum.count} itens • Valores em branco`}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    {activeTemplateName === tpl.name && <Check className="w-3.5 h-3.5 text-primary" />}
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const updatedTpl: CostTemplate = { ...tpl, items: items.map(i => ({ ...i })) };
                                                            const updated = savedTemplates.map(t => t.id === tpl.id ? updatedTpl : t);
                                                            setSavedTemplates(updated);
                                                            try {
                                                                localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updated));
                                                                toast.success(`Modelo "${tpl.name}" atualizado com valores da tela!`);
                                                            } catch (err) {
                                                                console.error(err);
                                                            }
                                                        }}
                                                        className="p-1 text-muted-foreground hover:text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                                        title={`Atualizar modelo "${tpl.name}" com valores da tela`}
                                                    >
                                                        <Save className="w-3 h-3" />
                                                    </button>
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
                                        );
                                    })}
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    {/* Quick Button: Update active saved template */}
                    {activeSavedTemplate && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleQuickUpdateActiveTemplate}
                            className="h-8 gap-1.5 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 rounded-lg cursor-pointer transition-all"
                            title={`Salvar os valores atuais da tela no modelo "${activeSavedTemplate.name}"`}
                        >
                            <Save className="w-3.5 h-3.5" />
                            <span>Salvar em &quot;{activeSavedTemplate.name}&quot;</span>
                        </Button>
                    )}

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setNewTemplateName(activeSavedTemplate ? activeSavedTemplate.name : '');
                            setIsSaveTemplateOpen(true);
                        }}
                        className="h-8 gap-1.5 px-3 text-xs font-medium bg-white dark:bg-zinc-900 border border-border hover:bg-muted/50 rounded-lg cursor-pointer"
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
                        title="Restaurar lista padrão de despesas com valores de referência"
                    >
                        <RotateCcw className="w-3 h-3" />
                        <span className="hidden md:inline">Restaurar Padrão</span>
                    </Button>
                </div>

                {/* Right: Total Summary Pill and Save Trigger */}
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-xs font-mono">
                        <span className="text-muted-foreground text-[11px]">Total Despesas Fixas:</span>
                        <span className="font-bold text-foreground font-display bg-white dark:bg-zinc-900 px-2 py-0.5 rounded border border-border">
                            R$ {(summary.totalNacBrl + summary.totalOutrosBrl).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                    </div>

                    <Button
                        size="sm"
                        onClick={() => window.dispatchEvent(new CustomEvent('operation-trigger-save'))}
                        className="h-8 gap-1.5 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg cursor-pointer shadow-xs"
                        title="Salvar premissas da operação"
                    >
                        <Save className="w-3.5 h-3.5" />
                        <span>Salvar Premissas</span>
                    </Button>
                </div>

            </div>

            {/* ── 3 Dynamic Cost Cards Grid ── */}
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                
                {/* ── Card 1: Câmbio e Frete Global ── */}
                <Card className="border-border bg-card rounded-lg overflow-hidden flex flex-col justify-between">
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
                <Card className="border-border bg-card rounded-lg overflow-hidden flex flex-col justify-between">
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
                <Card className="border-border bg-card rounded-lg overflow-hidden flex flex-col justify-between">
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
                                className="h-8 text-xs"
                                autoFocus
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium">Categoria</Label>
                                <select
                                    value={targetCategory}
                                    onChange={(e) => setTargetCategory(e.target.value as DynamicCostItem['category'])}
                                    className="w-full h-8 rounded-md border border-input bg-background px-3 py-1 text-xs"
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
                                    onChange={(e) => setNewCostCurrency(e.target.value as DynamicCostItem['currency'])}
                                    className="w-full h-8 rounded-md border border-input bg-background px-3 py-1 text-xs"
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
                                type="text"
                                placeholder="0,00"
                                value={newCostValue ? newCostValue.toString() : ''}
                                onChange={(e) => setNewCostValue(parseBrazilianNumber(e.target.value))}
                                className="h-8 text-xs font-mono"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" className="h-8" onClick={() => setIsAddCostOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" onClick={handleAddCost} className="h-8 bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold cursor-pointer">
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
                            Este modelo guardará as despesas e estimativas configuradas para serem reutilizadas em novas operações com 1 clique.
                        </p>

                        <div className="bg-muted/40 p-2.5 rounded border border-border/60 space-y-1 text-[11px]">
                            <div className="flex justify-between text-muted-foreground">
                                <span>Total de despesas configuradas:</span>
                                <span className="font-semibold text-foreground font-mono">{items.length} itens</span>
                            </div>
                            <div className="flex justify-between text-muted-foreground">
                                <span>Total estimado atual:</span>
                                <span className="font-semibold text-foreground font-mono">
                                    R$ {(summary.totalNacBrl + summary.totalOutrosBrl).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                            <Label className="text-xs font-medium">Nome do Modelo</Label>
                            <Input
                                placeholder="ex: Padrão Santos 40HQ, Default, Aéreo Express..."
                                value={newTemplateName}
                                onChange={(e) => setNewTemplateName(e.target.value)}
                                className="h-8 text-xs"
                                autoFocus
                            />
                        </div>

                        <div className="flex items-start space-x-2.5 pt-2">
                            <input
                                type="checkbox"
                                id="saveWithValues"
                                checked={saveWithValues}
                                onChange={(e) => setSaveWithValues(e.target.checked)}
                                className="mt-0.5 rounded border-border text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                            />
                            <div className="space-y-0.5">
                                <Label htmlFor="saveWithValues" className="text-xs font-medium cursor-pointer select-none">
                                    Salvar com os valores preenchidos na tela
                                </Label>
                                <p className="text-[10px] text-muted-foreground">
                                    Ao aplicar este modelo, estes custos serão carregados automaticamente. Se desmarcado, salvará com valores zerados.
                                </p>
                            </div>
                        </div>

                        {savedTemplates.some(t => t.name.toLowerCase() === newTemplateName.trim().toLowerCase()) && (
                            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                                Já existe um modelo com este nome. Ao salvar, ele será atualizado com os dados atuais.
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" className="h-8" onClick={() => setIsSaveTemplateOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" onClick={handleSaveTemplate} className="h-8 bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold cursor-pointer">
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
    const [localStr, setLocalStr] = useState<string>('');

    const formatDisplay = (val: number | undefined | null) => {
        if (val == null || val === 0) return '';
        // If small rate like exchange_rate 5.3, format 5,30
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(val);
    };

    // Keep local string in sync with item.value when not focused
    useEffect(() => {
        if (!isFocused) {
            setLocalStr(item.value === 0 || item.value == null ? '' : formatDisplay(item.value));
        }
    }, [item.value, isFocused]);

    const handleFocus = () => {
        setIsFocused(true);
        // Show editable plain number string on focus
        setLocalStr(item.value === 0 || item.value == null ? '' : item.value.toString().replace('.', ','));
    };

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        // Allow typing numbers, dots, commas, hyphens
        if (val !== '' && !/^[0-9.,-]*$/.test(val)) return;

        setLocalStr(val);
        const parsed = parseBrazilianNumber(val);
        onChange(parsed);
    };

    const handleBlur = () => {
        setIsFocused(false);
        const parsed = parseBrazilianNumber(localStr);
        onChange(parsed);
        setLocalStr(parsed === 0 ? '' : formatDisplay(parsed));
    };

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
                    type="text"
                    value={isFocused ? localStr : (item.value === 0 || item.value == null ? '' : formatDisplay(item.value))}
                    onChange={handleTextChange}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                    placeholder="0,00"
                    className={cn(
                        "font-mono tabular-nums text-xs h-8 bg-background border-border"
                    )}
                />
            </div>
        </div>
    );
}
