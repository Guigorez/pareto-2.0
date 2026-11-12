'use client';

import { BareButton } from "@/components/ui/button"
import { useState } from 'react';
import { PurchaseOrder, PurchaseItem, deleteItem, deleteOperationItem } from '@/api/purchase';
import { cn } from '@/lib/utils';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { Package, Weight, Box, Edit2, Trash2, Container, ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { AddProductDialog } from './AddProductDialog';
import { AddSparePartDialog } from './AddSparePartDialog';
import { AddLooseSparePartDialog } from './AddLooseSparePartDialog';
import { EditProductDialog } from './EditProductDialog';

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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

interface Props {
    container: PurchaseOrder | null;
    allContainers?: PurchaseOrder[];
    open: boolean;
    onClose: () => void;
    onDataChanged: (silent?: boolean) => void;
}

function getItemDisplayName(item?: Partial<PurchaseItem> | null): string {
    if (!item) return "Produto Sem Nome";
    const name = (item.product_name || "").replace(/[\s\u00a0]+/g, ' ').trim();
    if (name) return name;
    const desc = (item.description || "").replace(/[\s\u00a0]+/g, ' ').trim();
    if (desc) return desc;
    const code = (item.product_code || "").replace(/[\s\u00a0]+/g, ' ').trim();
    if (code) return code;
    return "Produto Sem Nome";
}

export function ProductDrawer({ container, allContainers = [], open, onClose, onDataChanged }: Props) {
    const [editingItem, setEditingItem] = useState<PurchaseItem | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [viewingItem, setViewingItem] = useState<PurchaseItem | null>(null);
    const [itemToDelete, setItemToDelete] = useState<PurchaseItem | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [deletedIds, setDeletedIds] = useState<Set<number>>(new Set());
    const [keepInCatalog, setKeepInCatalog] = useState(true);

    // Filter out optimistically deleted items
    const allItems = container?.items || [];
    const items = allItems.filter(i => !deletedIds.has(i.id));
    const totalCbm = items.reduce((acc, i) => acc + (i.total_cbm || 0), 0);
    const totalWeight = items.reduce((acc, i) => acc + (i.total_gross_weight || 0), 0);
    const totalFob = items.reduce((acc, i) => acc + (i.total_fob || 0), 0);

    const handleEdit = (item: PurchaseItem) => {
        setEditingItem(item);
        setIsEditOpen(true);
    };

    const handleDeleteClick = (item: PurchaseItem, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setItemToDelete(item);
        setIsDeleteDialogOpen(true);
    };

    const confirmDelete = async () => {
        if (!container || !itemToDelete) return;

        const isGeneral = container.id === -1;
        let itemsToRemove: PurchaseItem[] = [];
        if (isGeneral) {
            // Find all items with this product_name across all containers
            itemsToRemove = allItems.filter(i => i.product_name === itemToDelete.product_name);
        } else {
            itemsToRemove = [itemToDelete];
        }

        const wasViewingDeleted = viewingItem?.product_name === itemToDelete.product_name;

        // Optimistic: hide items from list, close dialog instantly
        setDeletedIds(prev => {
            const next = new Set(prev);
            itemsToRemove.forEach(it => next.add(it.id));
            return next;
        });
        if (wasViewingDeleted) setViewingItem(null);
        setIsDeleteDialogOpen(false);
        setItemToDelete(null);
        toast.success('Produto removido!');

        // Fire backend deletes in parallel + refetch in background (non-blocking)
        Promise.all(itemsToRemove.map(it => {
            if (it.operation_id) return deleteOperationItem(it.operation_id, it.id, keepInCatalog);
            if (it.order_id) return deleteItem(it.order_id, it.id, keepInCatalog);
            return Promise.resolve();
        }))
            .then(() => {
                setDeletedIds(prev => { 
                    const next = new Set(prev); 
                    itemsToRemove.forEach(it => next.delete(it.id)); 
                    return next; 
                });
                onDataChanged(true);
            })
            .catch((error) => {
                console.error(error);
                setDeletedIds(prev => { 
                    const next = new Set(prev); 
                    itemsToRemove.forEach(it => next.delete(it.id)); 
                    return next; 
                });
                toast.error('Erro ao excluir produto. Recarregando dados...');
                onDataChanged(true);
            });
    };

    function handleAddSuccess() {
        toast.success("Produto adicionado ao contêiner.");
        onDataChanged(true);
    };

    const handleEditSuccess = () => {
        setIsEditOpen(false);
        setEditingItem(null);
        onDataChanged(true);
        // If we were viewing this item, update its view state
        if (viewingItem) {
            const updatedItem = container?.items?.find(i => i.id === viewingItem.id);
            if (updatedItem) setViewingItem(updatedItem);
        }
    };

    // Auto-close detail view if drawer is closed
    const handleClose = () => {
        setViewingItem(null);
        onClose();
    };

    // --- Grouping Logic ---
    const isGeneralContainer = container?.id === -1;

    // When in Visão Geral, group items by product_name to consolidate multiple containers.
    // If not, just map them directly.
    const groupedItems = isGeneralContainer ? (
        Object.values(items.reduce((acc, item) => {
            const nameKey = getItemDisplayName(item);
            if (!acc[nameKey]) {
                // Deep clone to avoid mutating the original item
                const cloned = JSON.parse(JSON.stringify(item)) as PurchaseItem;
                cloned.product_name = nameKey;
                acc[nameKey] = cloned;
            } else {
                const base = acc[nameKey];
                const oldTotalQty = base.quantity;
                const newTotalQty = base.quantity + item.quantity;
                
                if (newTotalQty > 0) {
                    base.unit_fob = ((base.unit_fob || 0) * oldTotalQty + (item.unit_fob || 0) * item.quantity) / newTotalQty;
                    base.margin_no_difal_percent = ((base.margin_no_difal_percent || 0) * oldTotalQty + (item.margin_no_difal_percent || 0) * item.quantity) / newTotalQty;
                }
                base.quantity = newTotalQty;

                // Merge variants
                if (item.variants && item.variants.length > 0) {
                    if (!base.variants) base.variants = [];
                    
                    item.variants.forEach(variant => {
                        const existingVariant = base.variants.find(v => v.voltage === variant.voltage);
                        if (existingVariant) {
                            const vOldQty = existingVariant.quantity;
                            const vNewQty = existingVariant.quantity + variant.quantity;
                            if (vNewQty > 0) {
                                existingVariant.fob_unit_price = ((existingVariant.fob_unit_price || 0) * vOldQty + (variant.fob_unit_price || 0) * variant.quantity) / vNewQty;
                                existingVariant.margin_contribution_percent = ((existingVariant.margin_contribution_percent || 0) * vOldQty + (variant.margin_contribution_percent || 0) * variant.quantity) / vNewQty;
                                existingVariant.margin_no_difal_percent = ((existingVariant.margin_no_difal_percent || 0) * vOldQty + (variant.margin_no_difal_percent || 0) * variant.quantity) / vNewQty;
                            }
                            existingVariant.quantity = vNewQty;
                        } else {
                            base.variants.push(JSON.parse(JSON.stringify(variant)));
                        }
                    });
                }
            }
            return acc;
        }, {} as Record<string, PurchaseItem>)).map(item => ({
            item,
            hasVariants: item.voltage_mode === "dual" && item.variants && item.variants.length > 0,
        }))
    ) : items.map(item => ({
        item,
        hasVariants: item.voltage_mode === "dual" && item.variants && item.variants.length > 0,
    }));


    return (
        <>
            <Sheet open={open} onOpenChange={(v) => !v && handleClose()}>
                <SheetContent className="w-full sm:max-w-md p-0 overflow-hidden flex flex-col">
                    <SheetHeader className="p-6 pb-4 border-b border-border bg-muted/40">
                        {viewingItem ? (
                            <div className="flex items-center gap-3">
                                <BareButton
                                    onClick={() => setViewingItem(null)}
                                    className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </BareButton>
                                <div>
                                    <SheetTitle className="text-lg font-semibold text-foreground tracking-tight">
                                        Detalhes do Produto
                                    </SheetTitle>
                                    <SheetDescription className="text-xs text-muted-foreground">
                                        Container: {container?.name}
                                    </SheetDescription>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between">
                                <div>
                                    <SheetTitle className="text-lg font-semibold text-foreground tracking-tight">
                                        {container?.name || 'Produtos'}
                                    </SheetTitle>
                                    <SheetDescription className="text-xs text-muted-foreground">
                                        {container
                                            ? container.id === -1 
                                                ? `${groupedItems.length} produto${groupedItems.length !== 1 ? 's' : ''} agrupado${groupedItems.length !== 1 ? 's' : ''} • ${items.length} ite${items.length !== 1 ? 'ns' : 'm'} no total`
                                                : `${items.length} produto${items.length !== 1 ? 's' : ''} vinculado${items.length !== 1 ? 's' : ''}`
                                            : 'Crie um contêiner para adicionar produtos'
                                        }
                                    </SheetDescription>
                                </div>
                                {container && container.id === -1 && (
                                    <div className="flex gap-2">
                                        <AddLooseSparePartDialog
                                            container={container}
                                            allContainers={allContainers}
                                            onSuccess={handleAddSuccess}
                                        />
                                        <AddProductDialog
                                            container={container}
                                            allContainers={allContainers}
                                            operationId={container?.operation_id}
                                            onSuccess={handleAddSuccess}
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </SheetHeader>

                    {/* No container selected */}
                    {!container ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                            <Container className="w-12 h-12 mb-4 opacity-30" />
                            <p className="text-sm font-semibold text-foreground/80 mb-2">
                                Nenhum contêiner selecionado
                            </p>
                            <p className="text-xs text-muted-foreground max-w-[260px]">
                                Use o botão &quot;+ Adicionar Contêiner&quot; abaixo para criar um contêiner e depois adicione produtos.
                            </p>
                        </div>
                    ) : viewingItem ? (
                        // ----------------------------------------------------------------
                        // VIEW: Detailed Product Card
                        // ----------------------------------------------------------------
                        <div className="flex-1 overflow-y-auto p-5 pb-8 space-y-6">
                            {/* Actions Header */}
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-base font-semibold tracking-tight text-foreground leading-tight">
                                        {viewingItem.product_name}
                                    </h3>
                                    <p className="text-xs font-mono text-muted-foreground mt-0.5">NCM {viewingItem.ncm_code}</p>
                                </div>
                                {container?.id === -1 && (
                                    <div className="flex items-center gap-1.5 shrink-0 ml-4">
                                        <BareButton
                                            onClick={() => handleEdit(viewingItem)}
                                            className="h-8 px-3 rounded-lg bg-background border border-border flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                            Editar
                                        </BareButton>
                                    </div>
                                )}
                            </div>

                            {/* Multichannel Performance Card */}
                            {viewingItem.channel_metrics && Object.keys(viewingItem.channel_metrics).length > 0 && (
                                <div className="card-surface-elevated rounded-xl border border-border bg-muted/40 p-3 mb-3">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-[11px] font-bold text-foreground/80 uppercase tracking-wider">
                                            Performance por Marketplace
                                        </span>
                                        <span className="text-[10px] text-muted-foreground">5 canais + ponderado</span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-1.5">
                                        {['ponderado', 'shopee', 'mercado_livre', 'amazon', 'magalu', 'site'].map(ckey => {
                                            const m = viewingItem.channel_metrics?.[ckey];
                                            if (!m) return null;
                                            const isPonderado = ckey === 'ponderado';
                                            return (
                                                <div
                                                    key={ckey}
                                                    className={cn(
                                                        "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs",
                                                        isPonderado
                                                            ? "bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 font-bold text-indigo-950 dark:text-indigo-200"
                                                            : "bg-card border border-border text-foreground/80"
                                                    )}
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={cn(
                                                            "w-2 h-2 rounded-full",
                                                            ckey === 'ponderado' ? "bg-indigo-600" :
                                                            ckey === 'shopee' ? "bg-orange-500" :
                                                            ckey === 'mercado_livre' ? "bg-yellow-500" :
                                                            ckey === 'amazon' ? "bg-sky-600" :
                                                            ckey === 'magalu' ? "bg-blue-600" : "bg-emerald-600"
                                                        )} />
                                                        <span className="font-semibold">{m.channel_name}</span>
                                                        <span className="text-[10px] text-muted-foreground">
                                                            ({isPonderado ? 'Geral' : `${(m.share * 100).toFixed(0)}%`})
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-3 font-mono">
                                                        <span className="text-muted-foreground">Custo: R$ {m.unit_final_cost.toFixed(2)}</span>
                                                        <span className={cn(
                                                            "font-bold",
                                                            m.margin_net_percent >= 0.20 ? "text-emerald-700 dark:text-emerald-400" :
                                                            m.margin_net_percent >= 0.10 ? "text-amber-700 dark:text-amber-400" : "text-red-700 dark:text-red-400"
                                                        )}>
                                                            MC Neto: {(m.margin_net_percent * 100).toFixed(2)}%
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Raw Data List for Validation */}
                            <div className="space-y-1">
                                {(() => {
                                    type SectionDivider = { _section: string };
                                    type FieldRow = { label: string; value: unknown };
                                    type Row = SectionDivider | FieldRow;

                                    const rows: Row[] = [
                                        { _section: 'Informações Básicas' },
                                        { label: 'PRODUCT', value: viewingItem.product_name },
                                        { label: 'PHOTO', value: viewingItem.photo_url || '-' },
                                        { label: 'NCM', value: viewingItem.ncm_code },
                                        { label: 'DESCRIPTION', value: viewingItem.description || '-' },
                                        { label: 'EXPORTER', value: viewingItem.exporter || '-' },
                                        { label: 'QTT', value: viewingItem.quantity },
                                        { label: 'UNIT EXW', value: viewingItem.unit_exw },
                                        { label: 'UNIT FOB', value: viewingItem.unit_fob },
                                        { label: 'QTT /CTN', value: viewingItem.quantity_per_carton },
                                        { label: 'CTN QTT', value: viewingItem.carton_quantity },
                                        { label: 'TTL EXW', value: viewingItem.total_exw },
                                        { label: 'TTL FOB', value: viewingItem.total_fob },
                                        { label: '30% TTL FOB', value: viewingItem.fob_30_percent },
                                        { label: '70% TTL FOB', value: viewingItem.fob_70_percent },
                                        { label: 'CTN L', value: viewingItem.carton_length },
                                        { label: 'CTN W', value: viewingItem.carton_width },
                                        { label: 'CTN H', value: viewingItem.carton_height },
                                        { label: 'CTN CBM', value: viewingItem.carton_cbm },
                                        { label: 'TTL CBM', value: viewingItem.total_cbm },
                                        { label: '% CBM /TTL', value: viewingItem.cbm_percent },
                                        { label: 'CTN N.W.', value: viewingItem.carton_net_weight },
                                        { label: 'CTN G.W.', value: viewingItem.carton_gross_weight },
                                        { label: 'UNIT N.W.', value: viewingItem.unit_net_weight },
                                        { label: 'UNIT G.W.', value: viewingItem.unit_gross_weight },
                                        { label: 'TTL N.W.', value: viewingItem.total_net_weight },
                                        { label: 'TTL G.W.', value: viewingItem.total_gross_weight },
                                        { label: '% TTL N.W.', value: viewingItem.net_weight_percent },
                                        { _section: 'Pagamento' },
                                        { label: 'PYMT EXW', value: viewingItem.payment_exw },
                                        { label: 'PYMT EST', value: viewingItem.payment_est },
                                        { label: 'PYMT 100% USD', value: viewingItem.payment_100_usd },
                                        { label: 'TTL PYMT', value: viewingItem.total_payment },
                                        { label: '% PYMT', value: viewingItem.payment_percent },
                                        { _section: 'Declaração de Importação' },
                                        { label: 'FREIGHT', value: viewingItem.freight_cost },
                                        { label: 'FREIGHT DI', value: viewingItem.freight_di },
                                        { label: 'Acréscimo', value: viewingItem.thc_cost },
                                        { label: 'INSURANCE', value: viewingItem.insurance_cost },
                                        { label: 'INSURANCE DI', value: viewingItem.insurance_di },
                                        { label: 'CUSTOM VALUE', value: viewingItem.customs_value },
                                        { label: '% CSTM VALUE', value: viewingItem.customs_value_percent },
                                        { label: '% II', value: viewingItem.ii_tax_rate },
                                        { label: 'II', value: viewingItem.ii_value },
                                        { label: '% IPI', value: viewingItem.ipi_tax_rate },
                                        { label: 'IPI', value: viewingItem.ipi_value },
                                        { label: '% PIS', value: viewingItem.pis_tax_rate },
                                        { label: 'PIS', value: viewingItem.pis_value },
                                        { label: '% COFINS', value: viewingItem.cofins_tax_rate },
                                        { label: 'COFINS', value: viewingItem.cofins_value },
                                        { label: 'SISCOMEX', value: viewingItem.siscomex_value },
                                        { label: 'DI TAXES', value: viewingItem.di_taxes_value },
                                        { _section: 'Nacionalização' },
                                        { label: 'BRAZIL MAN', value: viewingItem.handling_cost },
                                        { label: 'ENTER INVOICE', value: viewingItem.enter_invoice },
                                        { label: 'PRODUCTS VALUE', value: viewingItem.products_value_brl },
                                        { label: 'ICMS', value: viewingItem.icms_value },
                                        { label: '% ENTER INVOICE', value: viewingItem.enter_invoice_percent },
                                        { label: 'COACHING', value: viewingItem.coaching_cost },
                                        { label: 'TTL IMPORT COST', value: viewingItem.total_import_cost },
                                        { _section: 'Custos Extras' },
                                        { label: 'INLAND COST', value: viewingItem.inland_cost },
                                        { label: 'FCA COST', value: viewingItem.fca_cost },
                                        { label: 'EXTRA COST', value: viewingItem.extra_cost },
                                        { label: 'TTL EXTRA COST', value: viewingItem.total_extra_cost },
                                        { _section: 'Custo da Importação' },
                                        { label: 'REAL TTL IMPORT COST', value: viewingItem.real_total_import_cost },
                                        { label: 'FINAL TTL COST', value: viewingItem.final_total_cost },
                                        { _section: 'Pesquisa de Venda' },
                                        { label: 'SALE PRICE', value: viewingItem.sale_price },
                                        { label: 'OUR PRICE', value: viewingItem.our_price },
                                        { label: 'ML LINK 1', value: viewingItem.ml_link_1 || '-' },
                                        { label: 'ML LINK 2', value: viewingItem.ml_link_2 || '-' },
                                        { label: 'ML LINK 3', value: viewingItem.ml_link_3 || '-' },
                                        { label: 'ML PRICE (COMP.)', value: viewingItem.market_price_comp },
                                        { label: 'UNIT COST IMPORT', value: viewingItem.unit_import_cost },
                                        { _section: 'Custo de Venda' },
                                        { label: 'DIFAL VENDA', value: viewingItem.difal_venda_cost },
                                        { label: 'ICMS VENDA', value: viewingItem.icms_venda_cost },
                                        { label: 'PIS/COFINS VENDA', value: viewingItem.pis_cofins_venda_cost },
                                        { label: 'COMISSÃO CANAIS (Ponderado)', value: viewingItem.channel_metrics?.['ponderado']?.commission_cost ?? viewingItem.shopee_cost },
                                        { label: 'FRETE CANAIS (Ponderado)', value: viewingItem.channel_metrics?.['ponderado']?.freight_cost ?? 0 },
                                        { label: 'CUSTO FIXO CANAIS (Ponderado)', value: viewingItem.channel_metrics?.['ponderado']?.fixed_cost ?? viewingItem.other_sales_cost },
                                        { label: 'UNIT COST FINAL', value: viewingItem.unit_final_cost },
                                        { label: 'MARKUP', value: viewingItem.markup },
                                        { label: 'MC', value: viewingItem.margin_contribution },
                                        { label: '% MC', value: viewingItem.margin_contribution_percent },
                                        { label: 'ICMS ACRE', value: viewingItem.icms_acre_cost },
                                        { label: 'PIS/COFINS ACRE', value: viewingItem.pis_cofins_acre_cost },
                                        { label: 'PIS/COFINS Venda Marketplace', value: viewingItem.pis_cofins_shopee_cost },
                                        { label: 'Frete Interno', value: viewingItem.inland_freight_cost },
                                        { _section: 'Viabilidade' },
                                        { label: 'IPI ACRE', value: viewingItem.ipi_acre_cost },
                                        { label: 'MC NETO', value: viewingItem.margin_net },
                                        { label: '% MC NETO', value: viewingItem.margin_net_percent },
                                        { label: 'DIFAL', value: viewingItem.difal_cost },
                                        { label: 'MC Sem Difal', value: viewingItem.margin_no_difal },
                                        { label: 'MC % sem Difal', value: viewingItem.margin_no_difal_percent },
                                        { _section: 'Simulação CBM (Planilha 2026)' },
                                        { label: '% Enter Inv. CBM', value: viewingItem.enter_invoice_cbm_percent },
                                        { label: 'Custo Imp. Unit CBM', value: viewingItem.unit_import_cost_cbm },
                                        { label: 'Recup. Imp. CBM', value: viewingItem.recup_impostos_cbm },
                                        { label: 'MC % CBM Com Difal', value: viewingItem.mc_cbm_com_difal_percent },
                                        { label: 'MC % CBM Sem Difal', value: viewingItem.mc_cbm_sem_difal_percent },
                                        { label: 'MC % Sem Prejuízo', value: viewingItem.mc_sem_prejuizo_percent },
                                    ];

                                    return rows.map((row, idx) => {
                                        if ('_section' in row) {
                                            return (
                                                <div key={`section-${idx}`} className="flex items-center gap-2 pt-4 pb-1">
                                                    <span className="text-[10px] font-bold tracking-widest uppercase text-muted-foreground whitespace-nowrap">
                                                        {row._section}
                                                    </span>
                                                    <div className="flex-1 h-px bg-border" />
                                                </div>
                                            );
                                        }
                                        const field = row as FieldRow;
                                        return (
                                            <div key={idx} className="flex justify-between items-center py-1 border-b border-border/60 text-sm">
                                                <span className="text-muted-foreground font-medium">{field.label}</span>
                                                <span className="text-foreground font-mono">
                                                    {field.label === '30% TTL FOB' || field.label === '70% TTL FOB'
                                                        ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(field.value || 0))
                                                        : typeof field.value === 'number'
                                                            ? (field.label.includes('%') ? (field.value * 100).toFixed(2) + '%' : field.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }))
                                                            : field.value as string}
                                                </span>
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    ) : (
                        // ----------------------------------------------------------------
                        // VIEW: Product List
                        // ----------------------------------------------------------------
                        <>
                            {/* Mini Stats */}
                            <div className="grid grid-cols-3 gap-3 p-4 border-b border-border shrink-0">
                                <div className="text-center">
                                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                                        <Package className="w-3 h-3" />
                                        <span className="text-[10px] font-bold uppercase">FOB</span>
                                    </div>
                                    <span className="text-sm font-bold text-foreground">
                                        ${totalFob.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                </div>
                                <div className="text-center border-x border-border">
                                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                                        <Weight className="w-3 h-3" />
                                        <span className="text-[10px] font-bold uppercase">Peso</span>
                                    </div>
                                    <span className="text-sm font-bold text-foreground">
                                        {totalWeight > 0 ? `${totalWeight.toLocaleString('pt-BR')} kg` : '—'}
                                    </span>
                                </div>
                                <div className="text-center">
                                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                                        <Box className="w-3 h-3" />
                                        <span className="text-[10px] font-bold uppercase">CBM</span>
                                    </div>
                                    <span className="text-sm font-bold text-foreground">
                                        {totalCbm > 0 ? totalCbm.toFixed(2) : '—'}
                                    </span>
                                </div>
                            </div>

                            {/* List */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {groupedItems.length === 0 ? (
                                    <div className="text-center py-12 text-muted-foreground">
                                        <Package className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                        <p className="text-sm font-medium mb-4">Nenhum produto neste contêiner</p>
                                        {container?.id === -1 && (
                                            <AddProductDialog
                                                container={container}
                                                allContainers={allContainers}
                                                operationId={container?.operation_id}
                                                onSuccess={handleAddSuccess}
                                            />
                                        )}
                                    </div>
                                ) : (
                                    groupedItems.map(({ item, hasVariants }, idx) => {
                                        const margin = item.margin_no_difal_percent || 0;
                                        const unitFob = item.unit_fob || 0;

                                        return (
                                            <div key={item.id || idx} className="space-y-1">
                                                {/* Product Row */}
                                                <BareButton
                                                    onClick={() => !hasVariants ? setViewingItem(item) : null}
                                                    className={cn(
                                                        "w-full text-left group/row flex items-center gap-3 p-3 rounded-xl border border-border transition-all",
                                                        hasVariants ? "bg-muted/40 cursor-default" : "hover:border-blue-200 dark:hover:border-blue-800 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 cursor-pointer"
                                                    )}
                                                >
                                                    <div className={cn("w-2 h-2 rounded-full shrink-0 transition-transform", hasVariants ? "bg-muted-foreground/40" : "bg-blue-400 group-hover/row:scale-125")} />
                                                    <div className="flex-1 min-w-0">
                                                        <p className={cn("text-sm font-semibold truncate transition-colors", hasVariants ? "text-foreground" : "text-foreground/90 group-hover/row:text-blue-700 dark:group-hover/row:text-blue-400")}>
                                                            {getItemDisplayName(item)} {hasVariants && <span className="text-muted-foreground font-normal ml-1 text-xs">({item.variants.length} voltagens)</span>}
                                                        </p>
                                                        {!hasVariants && (
                                                            <p className="text-[11px] text-muted-foreground font-mono">
                                                                NCM {item.ncm_code}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div className="text-right shrink-0 px-3 border-x border-border flex flex-col justify-center">
                                                        <p className="text-[10px] font-bold text-muted-foreground uppercase leading-none mb-1">{hasVariants ? 'MC % s/ Difal Media' : 'MC % s/ Difal'}</p>
                                                        <p className={cn(
                                                            "text-xs font-bold leading-none",
                                                            margin > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                                        )}>
                                                            {(margin * 100).toFixed(1)}%
                                                        </p>
                                                    </div>

                                                    <div className="text-right shrink-0 min-w-[70px]">
                                                        <p className="text-xs font-bold text-foreground/80">
                                                            {item.quantity} un
                                                        </p>
                                                        <p className="text-[10px] text-muted-foreground">
                                                            ${unitFob.toFixed(2)}/un
                                                        </p>
                                                    </div>

                                                    {/* Hover Actions (Edit / Delete) */}
                                                    {container?.id === -1 && (
                                                        <div className="flex gap-1 pt-1 opacity-0 group-hover/row:opacity-100 transition-opacity">
                                                            <AddSparePartDialog
                                                                container={container}
                                                                productItem={item}
                                                                allContainers={allContainers}
                                                                onSuccess={handleAddSuccess}
                                                            />
                                                            <div
                                                                onClick={(e) => { e.stopPropagation(); handleEdit(item); }}
                                                                className="h-7 px-2 rounded bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-blue-600 hover:border-blue-300 transition-colors cursor-pointer"
                                                            >
                                                                <Edit2 className="w-3 h-3" />
                                                            </div>
                                                            <div
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteClick(item); }}
                                                                className="h-7 px-2 rounded bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-red-500 hover:border-red-300 transition-colors cursor-pointer"
                                                            >
                                                                <Trash2 className="w-3 h-3" />
                                                            </div>
                                                        </div>
                                                    )}
                                                </BareButton>

                                                {/* Voltage Variants Sub-rows */}
                                                {hasVariants && (
                                                    <div className="pl-6 space-y-1 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                                                        {item.variants.map((variant) => (
                                                            <BareButton
                                                                key={variant.id}
                                                                onClick={() => setViewingItem(item)}
                                                                className="w-full text-left group/var flex items-center gap-3 p-2 rounded-lg border border-transparent hover:border-border hover:bg-card transition-all cursor-pointer relative"
                                                            >
                                                                <div className="absolute left-[-15px] top-1/2 w-3 h-px bg-border" />
                                                                <div className="flex-1 min-w-0">
                                                                    <p className="text-xs font-semibold text-foreground/80 group-hover/var:text-blue-600 dark:group-hover/var:text-blue-400 truncate transition-colors">
                                                                        {variant.voltage}
                                                                    </p>
                                                                    {variant.sku && (
                                                                        <p className="text-[10px] text-muted-foreground font-mono truncate">
                                                                            {variant.sku}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <div className="text-right shrink-0 px-2 flex flex-col justify-center">
                                                                    <p className={cn(
                                                                        "text-[11px] font-bold leading-none",
                                                                        (variant.margin_no_difal_percent || 0) > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                                                    )}>
                                                                        {((variant.margin_no_difal_percent || 0) * 100).toFixed(1)}%
                                                                    </p>
                                                                </div>
                                                                <div className="text-right shrink-0 min-w-[50px]">
                                                                    <p className="text-[11px] font-bold text-muted-foreground">
                                                                        {variant.quantity} un
                                                                    </p>
                                                                </div>
                                                                <div className="text-right shrink-0 min-w-[55px]">
                                                                    <p className="text-[10px] text-muted-foreground">
                                                                        ${variant.fob_unit_price.toFixed(2)}/un
                                                                    </p>
                                                                </div>
                                                            </BareButton>
                                                        ))}
                                                        {container?.id === -1 && (
                                                            <div className="flex gap-1 pt-1 pl-1">
                                                                <AddSparePartDialog
                                                                    container={container}
                                                                    productItem={item}
                                                                    allContainers={allContainers}
                                                                    onSuccess={handleAddSuccess}
                                                                />
                                                                <div
                                                                    onClick={() => handleEdit(item)}
                                                                    className="h-6 px-2 rounded bg-background border border-border flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-blue-600 hover:border-blue-300 transition-colors cursor-pointer"
                                                                >
                                                                    <Edit2 className="w-3 h-3" />
                                                                    Editar
                                                                </div>
                                                                <div
                                                                    onClick={() => handleDeleteClick(item)}
                                                                    className="h-6 px-2 rounded bg-background border border-border flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-red-500 hover:border-red-300 transition-colors cursor-pointer"
                                                                >
                                                                    <Trash2 className="w-3 h-3" />
                                                                    Remover
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </>
                    )}
                </SheetContent>
            </Sheet>

            {/* Edit Dialog — outside the Sheet to avoid z-index issues */}
            <EditProductDialog
                item={editingItem}
                container={container}
                open={isEditOpen}
                onOpenChange={setIsEditOpen}
                onSuccess={handleEditSuccess}
            />

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-md border-border shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2.5 text-foreground">
                            <div className="w-8 h-8 rounded-full bg-red-50 dark:bg-red-950/40 flex items-center justify-center shrink-0">
                                <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Remover Produto?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-muted-foreground pt-2 leading-relaxed">
                            Você está prestes a remover <strong className="text-foreground font-bold">{itemToDelete?.product_name}</strong> deste contêiner. Esta ação não poderá ser desfeita e afetará o cálculo de custos da operação.
                        </AlertDialogDescription>
                        <div className="flex items-center space-x-2 pt-4">
                            <Checkbox 
                                id="keepInCatalog" 
                                checked={keepInCatalog} 
                                onCheckedChange={(checked) => setKeepInCatalog(checked as boolean)} 
                            />
                            <Label htmlFor="keepInCatalog" className="text-sm font-medium leading-none cursor-pointer">
                                Manter produto salvo no sistema (Catálogo)
                            </Label>
                        </div>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 mt-4">
                        <AlertDialogCancel className="rounded-lg border-border text-foreground/80 hover:bg-muted font-semibold h-10 px-4">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                confirmDelete();
                            }}
                            className="bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold h-10 px-6 transition-colors shadow-red-100"
                        >
                            Sim, Remover
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
