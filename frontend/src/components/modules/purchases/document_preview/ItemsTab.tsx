'use client';

import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import React from 'react';
import { BareButton, Button } from "@/components/ui/button";
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Plus, Trash2, Package, RotateCcw } from 'lucide-react';
import { MoldItemState } from './types_and_helpers';

export interface ItemsTabProps {
    docType: 'proforma' | 'commercial-invoice' | 'packing-list' | 'mold';
    moldItems: MoldItemState[];
    totalMoldAmount: number;
    handleAddMoldItem: () => void;
    handleRemoveMoldItem: (idx: number) => void;
    handleUpdateMoldItem: (idx: number, field: keyof MoldItemState, val: any) => void;
    rawItemList: any[];
    editableItems: Record<number, {
        product_code: string;
        description: string;
        sync_to_catalog: boolean;
    }>;
    setEditableItems: React.Dispatch<React.SetStateAction<Record<number, {
        product_code: string;
        description: string;
        sync_to_catalog: boolean;
    }>>>;
    resolveItemDetails: (item: any) => { photoUrl?: string; productCode?: string };
    totalQuantity: number;
    totalAmount: number;
}

export function ItemsTab({
    docType,
    moldItems,
    totalMoldAmount,
    handleAddMoldItem,
    handleRemoveMoldItem,
    handleUpdateMoldItem,
    rawItemList,
    editableItems,
    setEditableItems,
    resolveItemDetails,
    totalQuantity,
    totalAmount,
}: ItemsTabProps) {
    return (
        <div className="space-y-3.5 motion-safe:animate-enter-smooth">
            {docType === 'mold' ? (
                <>
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="font-semibold text-foreground text-xs">
                                Itens do Molde / Tooling
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                                {moldItems.length} molde{moldItems.length === 1 ? '' : 's'} · Total USD {totalMoldAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleAddMoldItem}
                            className="h-7 text-xs gap-1"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar Molde
                        </Button>
                    </div>

                    <div className="space-y-3">
                        {moldItems.map((item, idx) => (
                            <div
                                key={item.id || idx}
                                className="p-3.5 rounded-lg border border-border bg-card shadow-xs hover:border-foreground/15 hover:shadow-sm space-y-3 text-xs motion-safe:transition-[border-color,box-shadow,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
                            >
                                {/* Item Header */}
                                <div className="flex items-center justify-between gap-3 border-b pb-2">
                                    <div className="flex items-center gap-2">
                                        <div className="w-9 h-9 rounded border bg-white dark:bg-zinc-900 shrink-0 overflow-hidden flex items-center justify-center p-0.5">
                                            <img
                                                src="/logos/mold_tool_photo.png"
                                                alt="Mold"
                                                className="w-full h-full object-contain"
                                                onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                            />
                                        </div>
                                        <div>
                                            <span className="font-bold text-foreground text-xs">Linha #{idx + 1}</span>
                                            <div className="text-[10px] text-muted-foreground font-mono">
                                                {item.unit_type || 'mold'}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <div className="text-right">
                                            <div className="font-bold text-foreground font-mono text-xs">
                                                ${item.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">
                                                {item.quantity} {item.unit_type || 'mold'} × ${item.price.toFixed(2)}
                                            </div>
                                        </div>
                                        {moldItems.length > 1 && (
                                            <BareButton
                                                type="button"
                                                onClick={() => handleRemoveMoldItem(idx)}
                                                className="p-1 text-muted-foreground hover:text-red-500 rounded cursor-pointer motion-safe:transition-[color,transform,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-red-500/10 motion-safe:active:scale-90"
                                                title="Remover este molde"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </BareButton>
                                        )}
                                    </div>
                                </div>

                                {/* Fields */}
                                <div className="space-y-2 pt-0.5">
                                    <div className="space-y-1">
                                        <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                            Goods Description (Descrição Oficial na Fatura)
                                        </Label>
                                        <Input
                                            value={item.description}
                                            onChange={e => handleUpdateMoldItem(idx, 'description', e.target.value)}
                                            placeholder="High Quality Steel 2l air fryer Injection Mold"
                                            className="h-8 text-xs font-medium"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                Product Code
                                            </Label>
                                            <Input
                                                value={item.product_code || ''}
                                                onChange={e => handleUpdateMoldItem(idx, 'product_code', e.target.value)}
                                                placeholder="Opcional"
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                Quantidade
                                            </Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                value={item.quantity}
                                                onChange={e => handleUpdateMoldItem(idx, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                Unit Type
                                            </Label>
                                            <Input
                                                value={item.unit_type}
                                                onChange={e => handleUpdateMoldItem(idx, 'unit_type', e.target.value)}
                                                placeholder="mold"
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                Preço Unit. ($)
                                            </Label>
                                            <Input
                                                type="number"
                                                step="0.01"
                                                min={0}
                                                value={item.price}
                                                onChange={e => handleUpdateMoldItem(idx, 'price', parseFloat(e.target.value) || 0)}
                                                className="h-8 text-xs font-mono font-semibold"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleAddMoldItem}
                            className="w-full gap-1.5 border-dashed h-9 text-xs cursor-pointer motion-safe:transition-[background-color,border-color,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99]"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar Outro Molde
                        </Button>
                    </div>
                </>
            ) : (
                <>
                    <div className="flex items-center justify-between">
                        <div className="font-semibold text-foreground text-xs">
                            Produtos na Proforma
                        </div>
                        <span className="text-[11px] text-muted-foreground">{totalQuantity} pcs · USD {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </div>

                    <div className="space-y-3">
                        {rawItemList.map((item) => {
                            const edit = editableItems[item.id] || {
                                product_code: item.product_code || '',
                                description: item.description || '',
                                sync_to_catalog: true,
                            };
                            const details = resolveItemDetails(item);
                            const itemUnitPrice = (item.unit_fob ? Math.round(item.unit_fob * 0.30 * 100) / 100 : (item.unit_exw ? Math.round(item.unit_exw * 100) / 100 : 0)) || 0;
                            const totalItemVal = item.quantity ? Math.round(item.quantity * itemUnitPrice * 100) / 100 : item.total_exw || 0;

                            return (
                                <div
                                    key={item.id}
                                    className="p-3.5 rounded-lg border border-border bg-card shadow-xs hover:border-foreground/15 hover:shadow-sm space-y-3 text-xs motion-safe:transition-[border-color,box-shadow,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
                                >
                                    {/* Header: Photo, Name, SKU, and Totals */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-10 h-10 rounded border bg-white dark:zinc-900 shrink-0 overflow-hidden flex items-center justify-center">
                                                {details.photoUrl ? (
                                                    <img
                                                        src={details.photoUrl}
                                                        alt={item.product_name}
                                                        className="w-full h-full object-contain"
                                                        onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                                    />
                                                ) : (
                                                    <Package className="w-4 h-4 text-muted-foreground/50" />
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-foreground text-sm truncate">{item.product_name}</div>
                                                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                                                    <span>SKU: {item.product_sku || '—'}</span>
                                                    {item.variants && item.variants.length > 0 && (
                                                        <span className="text-[10px] text-primary font-medium">
                                                            ({item.variants.length} voltagens: {item.variants.map((v: any) => v.voltage).join(', ')})
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <div className="font-bold text-foreground font-mono">
                                                ${totalItemVal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">
                                                {item.quantity} un · Unit ${itemUnitPrice.toFixed(2)}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Edit Fields */}
                                    <div className="space-y-2.5 pt-0.5">
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                Código de Fábrica / Modelo (PI)
                                            </Label>
                                            <Input
                                                value={edit.product_code}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setEditableItems(prev => ({
                                                        ...prev,
                                                        [item.id]: {
                                                            ...prev[item.id],
                                                            product_code: val,
                                                        }
                                                    }));
                                                }}
                                                placeholder="Ex: RA862D"
                                                className="h-8 text-xs font-mono font-bold max-w-xs"
                                            />
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                    Ficha Técnica / Goods Description (Folha PI)
                                                </Label>
                                                <BareButton
                                                    type="button"
                                                    onClick={() => {
                                                        const pName = item.product_name || '';
                                                        const pCode = edit.product_code || details.productCode || '';
                                                        const volt = (item.voltage || '127V').replace('~', '').trim();
                                                        let spec = '';
                                                        if (pCode === 'RA220M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2L | Watt: 800W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                        else if (pCode === 'RA311M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                        else if (pCode === 'RA430M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                        else if (pCode === 'RA430DV') spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                        else if (pCode === 'RA862D') spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                        else if (pCode === 'RC008') spec = `Voltage: ${volt}~60Hz | Capacity: 12L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                        else spec = `${pName} | Voltage: ${volt}`;

                                                        setEditableItems(prev => ({
                                                            ...prev,
                                                            [item.id]: {
                                                                ...prev[item.id],
                                                                description: spec,
                                                            }
                                                        }));
                                                    }}
                                                    className="group text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97]"
                                                >
                                                    <RotateCcw className="w-2.5 h-2.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45" />
                                                    Restaurar ficha padrão
                                                </BareButton>
                                            </div>
                                            <Textarea
                                                value={edit.description}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setEditableItems(prev => ({
                                                        ...prev,
                                                        [item.id]: {
                                                            ...prev[item.id],
                                                            description: val,
                                                        }
                                                    }));
                                                }}
                                                rows={3}
                                                className="w-full text-xs font-mono p-2 border border-border rounded-md bg-background focus:outline-hidden focus:ring-1 focus:ring-ring resize-y leading-relaxed"
                                                placeholder="Ex: Controlling Mode: digital | Voltage: 127V~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes"
                                            />
                                        </div>

                                        {/* Sync to Catalog Checkbox */}
                                        <label className="flex items-center gap-2.5 text-[11px] cursor-pointer select-none bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 p-2.5 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:border-emerald-300 dark:hover:border-emerald-700/60 motion-safe:transition-[background-color,border-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]">
                                            <Checkbox
                                                checked={edit.sync_to_catalog}
                                                onCheckedChange={checked => {
                                                    const val = checked === true;
                                                    setEditableItems(prev => ({
                                                        ...prev,
                                                        [item.id]: {
                                                            ...prev[item.id],
                                                            sync_to_catalog: val,
                                                        }
                                                    }));
                                                }}
                                                className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                                            />
                                            <div className="flex-1">
                                                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                                    Salvar também no Catálogo de Produtos
                                                </span>
                                                <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400 font-normal mt-0.5">
                                                    Atualiza a ficha técnica padrão de &quot;{item.product_name}&quot; para todas as compras futuras deste item.
                                                </p>
                                            </div>
                                        </label>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}

