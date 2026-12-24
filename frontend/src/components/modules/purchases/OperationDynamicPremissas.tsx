'use client';

import { Checkbox } from "@/components/ui/checkbox"
import React, { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { ImportOperation, PurchaseCustomCost } from '@/api/purchase';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BareButton, Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
    Check,
    Save,
    Layers,
    ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
    formatBrl,
    formatUsd,
    type ImportSkuSegment,
} from '@/features/compras/aurora/import-metrics';
import { ImportContainerMiniArtwork } from '@/features/compras/aurora/ImportContainerLoadSvg';
import styles from '@/features/compras/aurora/planning-tabs.module.css';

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
const TACTILE_TRANSITION = {
    transition: 'transform 180ms cubic-bezier(0.22,1,0.36,1), background-color 180ms cubic-bezier(0.22,1,0.36,1), color 180ms cubic-bezier(0.22,1,0.36,1), border-color 180ms cubic-bezier(0.22,1,0.36,1), box-shadow 180ms cubic-bezier(0.22,1,0.36,1), opacity 180ms cubic-bezier(0.22,1,0.36,1)',
} as const;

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

const COST_DISPLAY_ORDER = [
    'freight_value',
    'insurance_value',
    'thc_value',
    'customs_broker_fee',
    'storage_fee',
    'siscomex_value',
    'inspection_fee',
    'lisa_reception_fee',
    'freight_agent_fee',
    'merchant_marine_tax',
    'other_customs_expenses',
    'icms_fixed_cost',
    'advisory_fee',
    'li_licensing_fee',
    'national_transport_cost',
];

const COST_LABEL_OVERRIDES: Record<string, string> = {
    exchange_rate: 'Dólar Compras',
    freight_value: 'Frete marítimo',
    insurance_value: 'Seguro internacional',
    thc_value: 'Capatazia',
    customs_broker_fee: 'Desembaraço',
    storage_fee: 'Armazenagem',
    siscomex_value: 'Taxa Siscomex',
    inspection_fee: 'Inspeção',
    lisa_reception_fee: 'Recebimento LisaLog',
    freight_agent_fee: 'Agente de Carga',
    merchant_marine_tax: 'AFRMM',
    other_customs_expenses: 'Outras Despesas',
    icms_fixed_cost: 'ICMS',
    advisory_fee: 'Assessoria',
    li_licensing_fee: 'Anuência L.I.',
    national_transport_cost: 'Transporte Nacional',
};

function getCostLabel(item: DynamicCostItem): string {
    return COST_LABEL_OVERRIDES[item.id] ?? item.name;
}

interface Props {
    operation: ImportOperation;
    onChange: (updated: ImportOperation) => void;
    containerLabel?: string;
    segments?: ImportSkuSegment[];
    totalUnits?: number;
    totalCbm?: number;
    baseUsd?: number;
    onSavePremissas?: () => void;
    savingPremissas?: boolean;
    onOpenClosing?: () => void;
    onOpenTaxes?: () => void;
}

export function OperationDynamicPremissas({
    operation,
    onChange,
    containerLabel,
    segments,
    totalUnits,
    totalCbm,
    baseUsd,
    onSavePremissas,
    savingPremissas,
    onOpenClosing,
    onOpenTaxes,
}: Props) {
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

    const exchangeItem = useMemo(
        () => items.find(i => i.id === 'exchange_rate'),
        [items]
    );

    const handleExchangeRateChange = (value: number) => {
        if (exchangeItem) {
            handleValueChange('exchange_rate', value);
            return;
        }
        syncToOperation([
            {
                id: 'exchange_rate',
                name: 'Dólar Compras',
                category: 'origem',
                currency: 'BRL',
                value,
                isRemovable: false,
            },
            ...items,
        ]);
    };

    const displayCosts = useMemo(() => {
        return items
            .filter(i => i.id !== 'exchange_rate')
            .sort((a, b) => {
                const aIndex = COST_DISPLAY_ORDER.indexOf(a.id);
                const bIndex = COST_DISPLAY_ORDER.indexOf(b.id);
                const aOrder = aIndex === -1 ? Number.MAX_SAFE_INTEGER : aIndex;
                const bOrder = bIndex === -1 ? Number.MAX_SAFE_INTEGER : bIndex;
                return aOrder - bOrder;
            });
    }, [items]);

    const convertedCargoBrl = (baseUsd ?? 0) * summary.usdRate;
    const totalFixedBrl = summary.totalExpensesBrl;
    const totalScenarioBrl = convertedCargoBrl + totalFixedBrl;
    const safeTotalUnits = totalUnits ?? 0;

    return (
        <div className={styles.premissasLayout}>
            <div className="min-w-0">
                <section className="min-w-0 motion-safe:animate-enter-smooth motion-reduce:animate-none">
                    <div className={styles.sectionTop}>
                        <h3 className={styles.sectionHeading}>
                            Câmbio de compra
                        </h3>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => handleApplyTemplate(PRESET_TEMPLATES[0])}
                                style={TACTILE_TRANSITION}
                                className="group inline-flex h-7 max-sm:min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-[11px] font-medium text-[var(--aurora-ink)] shadow-none transition-colors duration-150 hover:bg-[var(--aurora-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)]/40 motion-safe:active:scale-[0.97]"
                                title="Restaurar lista padrão de despesas com valores de referência"
                            >
                                <RotateCcw className="size-3.5 text-[var(--aurora-purple)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45 motion-reduce:transform-none" />
                                <span>Restaurar</span>
                            </button>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        style={TACTILE_TRANSITION}
                                        className="group h-7 max-sm:min-h-9 cursor-pointer gap-1.5 rounded-lg border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-[11px] font-medium text-[var(--aurora-ink)] shadow-none transition-colors duration-150 hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)]/40 data-[state=open]:bg-[var(--aurora-hover)] motion-safe:active:scale-[0.97]"
                                        title={`Modelos de custos · ${activeTemplateName}`}
                                    >
                                        <Layers className="size-3.5 text-[var(--aurora-purple)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-translate-y-0.5 motion-reduce:transform-none" />
                                        <span>Modelos</span>
                                        <ChevronDown className="size-3 text-[var(--aurora-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-data-[state=open]:rotate-180 motion-reduce:transform-none" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    sideOffset={6}
                                    className="w-72 max-w-[calc(100vw-1.5rem)] rounded-[14px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-1.5 text-[var(--aurora-ink)] shadow-[0_12px_32px_-12px_rgba(24,20,38,0.18),0_2px_6px_-2px_rgba(24,20,38,0.06)] dark:shadow-[0_18px_44px_-12px_rgba(0,0,0,0.6),0_2px_8px_-2px_rgba(0,0,0,0.35)]"
                                >
                                    <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium tracking-[0.01em] text-[var(--aurora-muted)]">
                                        Modelos Nativos do Sistema
                                    </DropdownMenuLabel>
                                    {PRESET_TEMPLATES.map(tpl => {
                                        const tplSum = getTemplateSummary(tpl, summary.usdRate);
                                        const isSelected = activeTemplateName === tpl.name;
                                        return (
                                            <DropdownMenuItem
                                                key={tpl.id}
                                                onClick={() => handleApplyTemplate(tpl)}
                                                className={cn(
                                                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transform-none",
                                                    isSelected
                                                        ? "bg-[var(--aurora-tint)] text-[var(--aurora-deep)] focus:bg-[var(--aurora-tint)] focus:text-[var(--aurora-deep)]"
                                                        : "text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)]"
                                                )}
                                            >
                                                <div className="min-w-0 pr-2">
                                                    <div className={cn("truncate text-[12px] font-semibold", isSelected ? "text-[var(--aurora-deep)]" : "text-[var(--aurora-ink)]")}>
                                                        {tpl.name}
                                                    </div>
                                                    <div className="truncate font-mono text-[10px] tabular-nums text-[var(--aurora-muted)]">
                                                        {tplSum.hasValues
                                                            ? `${tplSum.count} itens · R$ ${tplSum.totalBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                            : `${tplSum.count} itens · Valores em branco`}
                                                    </div>
                                                </div>
                                                {isSelected && <Check className="ml-2 size-3.5 shrink-0 text-[var(--aurora-purple)]" />}
                                            </DropdownMenuItem>
                                        );
                                    })}

                                    {savedTemplates.length > 0 && (
                                        <>
                                            <DropdownMenuSeparator className="-mx-1.5 my-1.5 h-px bg-[var(--aurora-line)]" />
                                            <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium tracking-[0.01em] text-[var(--aurora-muted)]">
                                                Seus Modelos Salvos (neste dispositivo)
                                            </DropdownMenuLabel>
                                            {savedTemplates.map(tpl => {
                                                const tplSum = getTemplateSummary(tpl, summary.usdRate);
                                                const isSelected = activeTemplateName === tpl.name;
                                                return (
                                                    <DropdownMenuItem
                                                        key={tpl.id}
                                                        onClick={() => handleApplyTemplate(tpl)}
                                                        className={cn(
                                                            "group flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transform-none",
                                                            isSelected
                                                                ? "bg-[var(--aurora-tint)] text-[var(--aurora-deep)] focus:bg-[var(--aurora-tint)] focus:text-[var(--aurora-deep)]"
                                                                : "text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)]"
                                                        )}
                                                    >
                                                        <div className="min-w-0 pr-2">
                                                            <span className={cn("block truncate text-[12px] font-semibold", isSelected ? "text-[var(--aurora-deep)]" : "text-[var(--aurora-ink)]")}>
                                                                {tpl.name}
                                                            </span>
                                                            <span className="block truncate font-mono text-[10px] tabular-nums text-[var(--aurora-muted)]">
                                                                {tplSum.hasValues
                                                                    ? `${tplSum.count} itens · R$ ${tplSum.totalBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                                    : `${tplSum.count} itens · Valores em branco`}
                                                            </span>
                                                        </div>
                                                        <div className="flex shrink-0 items-center gap-1">
                                                            {isSelected && <Check className="size-3.5 shrink-0 text-[var(--aurora-purple)]" />}
                                                            <BareButton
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
                                                                className="cursor-pointer rounded-md p-1 text-[var(--aurora-muted)] opacity-0 transition-[opacity,color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-canvas)]/60 hover:text-[var(--aurora-purple)] focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 motion-safe:active:scale-90 motion-reduce:transform-none"
                                                                title={`Atualizar modelo "${tpl.name}" com valores da tela`}
                                                            >
                                                                <Save className="size-3" />
                                                            </BareButton>
                                                            <BareButton
                                                                type="button"
                                                                onClick={(e) => handleDeleteSavedTemplate(tpl.id, tpl.name, e)}
                                                                className="cursor-pointer rounded-md p-1 text-[var(--aurora-muted)] opacity-0 transition-[opacity,color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-canvas)]/60 hover:text-rose-500 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 motion-safe:active:scale-90 motion-reduce:transform-none"
                                                                title="Excluir este modelo salvo"
                                                            >
                                                                <Trash2 className="size-3" />
                                                            </BareButton>
                                                        </div>
                                                    </DropdownMenuItem>
                                                );
                                            })}
                                        </>
                                    )}

                                    <div className="mt-1.5 border-t border-[var(--aurora-line)] pt-1.5">
                                        {activeSavedTemplate && (
                                            <DropdownMenuItem
                                                onClick={handleQuickUpdateActiveTemplate}
                                                className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs text-[var(--aurora-ink)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transform-none hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)]"
                                                title={`Salvar os valores atuais da tela no modelo "${activeSavedTemplate.name}"`}
                                            >
                                                <Save className="size-3.5 shrink-0 text-[var(--aurora-purple)]" />
                                                <span className="truncate">Atualizar &quot;{activeSavedTemplate.name}&quot;</span>
                                            </DropdownMenuItem>
                                        )}
                                        <DropdownMenuItem
                                            onClick={() => {
                                                setNewTemplateName(activeSavedTemplate ? activeSavedTemplate.name : '');
                                                setIsSaveTemplateOpen(true);
                                            }}
                                            className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs text-[var(--aurora-ink)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transform-none hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)]"
                                            title="Salvar a lista atual de itens como um novo modelo padrão"
                                        >
                                            <BookmarkPlus className="size-3.5 shrink-0 text-[var(--aurora-purple)]" />
                                            <span>Salvar como Modelo</span>
                                        </DropdownMenuItem>
                                    </div>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>

                    <div className={styles.rateRow}>
                        <span className={styles.rateBase}>
                            <small>Base da operação</small>
                            <b>{formatUsd(baseUsd ?? 0)}</b>
                        </span>
                        <div className={styles.rateControl}>
                            <span>US$ 1 =</span>
                            <CostInputBox
                                variant="rate"
                                value={exchangeItem ? exchangeItem.value : summary.usdRate}
                                currency="BRL"
                                onChange={handleExchangeRateChange}
                                ariaLabel="Dólar Compras (R$)"
                            />
                        </div>
                    </div>
                </section>

                <section className="min-w-0 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: '60ms' }}>
                    <div className={styles.sectionTop}>
                        <h3 className={styles.sectionHeading}>
                            Custos adicionais
                        </h3>
                        {onOpenTaxes ? (
                            <button
                                type="button"
                                onClick={onOpenTaxes}
                                className={styles.inlineLink}
                            >
                                Tributos e NCMs ↗
                            </button>
                        ) : (
                            <Link
                                href="/compras/catalogo?tab=tributos"
                                className={styles.inlineLink}
                            >
                                Tributos e NCMs ↗
                            </Link>
                        )}
                    </div>

                    <div className={styles.costGrid}>
                        {displayCosts.map(item => (
                            <div key={item.id} className={cn(styles.costField, "group/item motion-safe:animate-enter-smooth motion-reduce:animate-none")}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className={styles.costFieldLabel}>
                                        {getCostLabel(item)}
                                    </span>
                                    {item.isRemovable !== false && (
                                        <BareButton
                                            type="button"
                                            onClick={() => handleRemoveItem(item.id, item.name)}
                                            className="-m-1 shrink-0 p-1.5 text-zinc-400 opacity-60 transition-[opacity,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-rose-500 focus-visible:opacity-100 sm:m-0 sm:p-0.5 sm:opacity-0 sm:group-hover/item:opacity-100 cursor-pointer motion-safe:active:scale-90 motion-reduce:transform-none"
                                            title={`Remover ${item.name}`}
                                            aria-label={`Remover ${item.name}`}
                                        >
                                            <Trash2 className="size-3" />
                                        </BareButton>
                                    )}
                                </div>
                                <CostInputBox
                                    value={item.value}
                                    currency={item.currency}
                                    onChange={(val) => handleValueChange(item.id, val)}
                                    ariaLabel={`${getCostLabel(item)} (${item.currency})`}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="flex justify-start pt-2">
                        <button
                            type="button"
                            onClick={() => openAddCostDialog('nacionalizacao')}
                            style={TACTILE_TRANSITION}
                            className={cn(styles.ghostAction, "group motion-safe:active:scale-[0.97]")}
                        >
                            <Plus className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-90 motion-reduce:transform-none" />
                            <span>Adicionar custo</span>
                        </button>
                    </div>
                </section>

                <p className={cn(styles.infoNote, "motion-safe:animate-enter-smooth motion-reduce:animate-none")} style={{ animationDelay: '120ms' }}>
                    Para testar o impacto de uma mudança, inclua apenas valores extras. A base já é o custo total do embarque. Modelos salvos ficam apenas neste navegador.
                </p>
            </div>

            <aside className={cn(styles.scenarioCard, "motion-safe:animate-enter-smooth motion-reduce:animate-none")} style={{ animationDelay: '140ms' }}>
                <div aria-live="polite">
                    <span className={styles.scenarioEyebrow}>
                        Cenário · {containerLabel || 'Operação'}
                    </span>
                    <strong className={styles.scenarioTotal}>
                        {formatBrl(totalScenarioBrl)}
                    </strong>
                    <small className={styles.scenarioDelta}>
                        {totalFixedBrl > 0 ? `+ ${formatBrl(totalFixedBrl)} em adicionais` : 'Sem adicionais'}
                    </small>

                    <div className={styles.scenarioLines}>
                        <div className={cn(styles.scenarioLine, 'transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]')}>
                            <span>Carga convertida</span>
                            <b>{formatBrl(convertedCargoBrl)}</b>
                        </div>
                        <div className={cn(styles.scenarioLine, 'transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]')}>
                            <span>Adicionais</span>
                            <b>{formatBrl(totalFixedBrl)}</b>
                        </div>
                        <div className={cn(styles.scenarioLine, styles.scenarioLineStrong, 'transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]')}>
                            <span>Média por unidade</span>
                            <b>{safeTotalUnits > 0 ? formatBrl(totalScenarioBrl / safeTotalUnits) : '—'}</b>
                        </div>
                    </div>

                    <div className={styles.scenarioContainerWrap}>
                        <ImportContainerMiniArtwork segments={segments ?? []} totalCbm={totalCbm ?? 0} />
                    </div>

                    <div className={styles.scenarioActions}>
                        {onSavePremissas ? (
                            <>
                                <button
                                    type="button"
                                    style={TACTILE_TRANSITION}
                                    className={cn(styles.primaryBtn, "motion-safe:active:scale-[0.98]")}
                                    onClick={onSavePremissas}
                                    disabled={savingPremissas}
                                >
                                    {savingPremissas ? 'Salvando...' : 'Salvar premissas'}
                                </button>
                                <button
                                    type="button"
                                    style={TACTILE_TRANSITION}
                                    className={cn(styles.secondaryBtn, "w-full motion-safe:active:scale-[0.98]")}
                                    onClick={() => onOpenClosing?.()}
                                >
                                    Conferir fechamento →
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                style={TACTILE_TRANSITION}
                                className={cn(styles.primaryBtn, "motion-safe:active:scale-[0.98]")}
                                onClick={() => onOpenClosing?.()}
                            >
                                Conferir fechamento →
                            </button>
                        )}
                    </div>
                </div>
            </aside>

            {/* ── Add Cost Dialog ── */}
            <Dialog open={isAddCostOpen} onOpenChange={setIsAddCostOpen}>
                <DialogContent className="sm:max-w-md duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">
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
                                <Select
                                    value={targetCategory}
                                    onValueChange={(val) => setTargetCategory(val as DynamicCostItem['category'])}
                                >
                                    <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="origem">1. Câmbio e Origem</SelectItem>
                                        <SelectItem value="nacionalizacao">2. Nacionalização & Porto</SelectItem>
                                        <SelectItem value="outros">3. Outros Custos & CD</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium">Moeda / Tipo</Label>
                                <Select
                                    value={newCostCurrency}
                                    onValueChange={(val) => setNewCostCurrency(val as DynamicCostItem['currency'])}
                                >
                                    <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="BRL">R$ (Reais)</SelectItem>
                                        <SelectItem value="USD">US$ (Dólar)</SelectItem>
                                        <SelectItem value="%">% (Percentual)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium">Valor Inicial</Label>
                            <Input
                                type="text"
                                placeholder="0,00"
                                value={newCostValue ? newCostValue.toString() : ''}
                                onChange={(e) => setNewCostValue(parseBrazilianNumber(e.target.value))}
                                className="h-8 text-xs font-mono tabular-nums"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setIsAddCostOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" onClick={handleAddCost}>
                            Adicionar ao Layout
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Save Template Dialog ── */}
            <Dialog open={isSaveTemplateOpen} onOpenChange={setIsSaveTemplateOpen}>
                <DialogContent className="sm:max-w-md duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">
                            Salvar Layout Atual como Modelo
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2 text-xs">
                        <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            Este modelo guardará as despesas e estimativas configuradas para serem reutilizadas em novas operações com 1 clique.
                        </p>

                        <div className="bg-[#fcfbfd] dark:bg-white/[0.03] p-2.5 rounded-lg border border-[#eae8ee] dark:border-[#2a2736] space-y-1 text-[11px]">
                            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                                <span>Total de despesas configuradas:</span>
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">{items.length} itens</span>
                            </div>
                            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                                <span>Total estimado atual:</span>
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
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
                            <Checkbox
                                size="sm"
                                id="saveWithValues"
                                checked={saveWithValues}
                                onCheckedChange={(checked) => setSaveWithValues(checked === true)}
                            />
                            <div className="space-y-0.5">
                                <Label htmlFor="saveWithValues" className="text-xs font-medium cursor-pointer select-none">
                                    Salvar com os valores preenchidos na tela
                                </Label>
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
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
                        <Button variant="outline" size="sm" onClick={() => setIsSaveTemplateOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" onClick={handleSaveTemplate}>
                            Salvar Modelo
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

// ── Clean Cost Input with currency prefix ──
interface CostInputBoxProps {
    value: number | undefined | null;
    currency: DynamicCostItem['currency'];
    onChange: (value: number) => void;
    ariaLabel: string;
    variant?: 'cost' | 'rate';
}

function CostInputBox({ value, currency, onChange, ariaLabel, variant = 'cost' }: CostInputBoxProps) {
    const [isFocused, setIsFocused] = useState(false);
    const [localStr, setLocalStr] = useState<string>('');

    const formatDisplay = (val: number | undefined | null) => {
        if (val == null || val === 0) return '';
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(val);
    };

    const safeValue = value ?? 0;
    const prefix = currency === 'USD' ? 'US$' : currency === '%' ? '%' : 'R$';

    const handleFocus = () => {
        setIsFocused(true);
        setLocalStr(safeValue === 0 ? '' : safeValue.toString().replace('.', ','));
    };

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        if (val !== '' && !/^[0-9.,-]*$/.test(val)) return;

        setLocalStr(val);
        onChange(parseBrazilianNumber(val));
    };

    const handleBlur = () => {
        setIsFocused(false);
        const parsed = parseBrazilianNumber(localStr);
        onChange(parsed);
        setLocalStr(parsed === 0 ? '' : formatDisplay(parsed));
    };

    return (
        <div className={cn(variant === 'rate' ? styles.rateInputBox : styles.costInputBox, 'group')}>
            <span className={cn(styles.costPrefix, 'transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:text-[var(--aurora-purple)]')}>
                {prefix}
            </span>
            <input
                type="text"
                inputMode="decimal"
                aria-label={ariaLabel}
                value={isFocused ? localStr : formatDisplay(safeValue)}
                onChange={handleTextChange}
                onFocus={handleFocus}
                onBlur={handleBlur}
                placeholder="0,00"
                className={styles.costInput}
            />
        </div>
    );
}
