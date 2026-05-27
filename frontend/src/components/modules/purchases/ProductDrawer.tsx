'use client';

import { useState } from 'react';
import { PurchaseOrder, PurchaseItem, deleteItem } from '@/api/purchase';
import { cn } from '@/lib/utils';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Package, Weight, Box, Plus, Edit2, Trash2, Container, ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { AddProductDialog } from './AddProductDialog';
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

        const deletingOrderId = container.id;
        const deletingItemId = itemToDelete.id;
        const wasViewingDeleted = viewingItem?.id === deletingItemId;

        // Optimistic: hide item from list, close dialog instantly
        setDeletedIds(prev => new Set(prev).add(deletingItemId));
        if (wasViewingDeleted) setViewingItem(null);
        setIsDeleteDialogOpen(false);
        setItemToDelete(null);
        toast.success('Produto removido!');

        // Fire backend delete + refetch in background (non-blocking)
        deleteItem(deletingOrderId, deletingItemId, keepInCatalog)
            .then(() => {
                setDeletedIds(prev => { const next = new Set(prev); next.delete(deletingItemId); return next; });
                onDataChanged(true);
            })
            .catch((error) => {
                console.error(error);
                setDeletedIds(prev => { const next = new Set(prev); next.delete(deletingItemId); return next; });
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

    const normalizeName = (name: string) => {
        return name.replace(/\s*[-/()]*\s*(110|127|220|240|Bivolt)\s*v?/i, '').trim();
    };

    // General Container: group by exact product_name (each variant = its own row)
    // Individual containers: group by base name (strip voltage → expandable variants)
    const groupedItems = Object.values(items.reduce((acc, item) => {
        const key = isGeneralContainer ? item.product_name : normalizeName(item.product_name);
        if (!acc[key]) {
            acc[key] = { baseName: isGeneralContainer ? item.product_name : key, items: [] };
        }
        acc[key].items.push(item);
        return acc;
    }, {} as Record<string, { baseName: string, items: PurchaseItem[] }>));

    // Consolidate split items into a single product-level PurchaseItem
    const consolidateItems = (splitItems: PurchaseItem[]): PurchaseItem => {
        if (splitItems.length === 1) return splitItems[0];
        const base = { ...splitItems[0] };
        const s = (f: keyof PurchaseItem) => splitItems.reduce((a, i) => a + (Number(i[f]) || 0), 0);

        // Summed totals
        base.quantity = s('quantity');
        base.carton_quantity = s('carton_quantity');
        base.total_exw = s('total_exw');
        base.total_fob = s('total_fob');
        base.fob_30_percent = s('fob_30_percent');
        base.fob_70_percent = s('fob_70_percent');
        base.total_cbm = s('total_cbm');
        base.total_net_weight = s('total_net_weight');
        base.total_gross_weight = s('total_gross_weight');
        base.payment_exw = s('payment_exw');
        base.payment_est = s('payment_est');
        base.payment_100_usd = s('payment_100_usd');
        base.total_payment = s('total_payment');
        base.freight_cost = s('freight_cost');
        base.freight_di = s('freight_di');
        base.thc_cost = s('thc_cost');
        base.insurance_cost = s('insurance_cost');
        base.insurance_di = s('insurance_di');
        base.customs_value = s('customs_value');
        base.ii_value = s('ii_value');
        base.ipi_value = s('ipi_value');
        base.pis_value = s('pis_value');
        base.cofins_value = s('cofins_value');
        base.siscomex_value = s('siscomex_value');
        base.di_taxes_value = s('di_taxes_value');
        base.icms_value = s('icms_value');
        base.handling_cost = s('handling_cost');
        base.enter_invoice = s('enter_invoice');
        base.products_value_brl = s('products_value_brl');
        base.coaching_cost = s('coaching_cost');
        base.total_import_cost = s('total_import_cost');
        base.inland_cost = s('inland_cost');
        base.fca_cost = s('fca_cost');
        base.extra_cost = s('extra_cost');
        base.total_extra_cost = s('total_extra_cost');
        base.real_total_import_cost = s('real_total_import_cost');
        base.final_total_cost = s('final_total_cost');
        base.difal_venda_cost = s('difal_venda_cost');
        base.icms_venda_cost = s('icms_venda_cost');
        base.pis_cofins_venda_cost = s('pis_cofins_venda_cost');
        base.shopee_cost = s('shopee_cost');
        base.shopee_coupon_cost = s('shopee_coupon_cost');
        base.other_sales_cost = s('other_sales_cost');
        base.icms_acre_cost = s('icms_acre_cost');
        base.pis_cofins_acre_cost = s('pis_cofins_acre_cost');
        base.pis_cofins_shopee_cost = s('pis_cofins_shopee_cost');
        base.inland_freight_cost = s('inland_freight_cost');
        base.ipi_acre_cost = s('ipi_acre_cost');
        base.difal_cost = s('difal_cost');
        base.margin_contribution = s('margin_contribution');
        base.margin_net = s('margin_net');
        base.margin_no_difal = s('margin_no_difal');

        // Derived unit values
        const qty = base.quantity || 1;
        base.unit_fob = base.total_fob / qty;
        base.unit_exw = base.total_exw / qty;
        base.unit_import_cost = base.real_total_import_cost / qty;
        base.unit_final_cost = base.final_total_cost / qty;
        base.unit_net_weight = base.total_net_weight / qty;
        base.unit_gross_weight = base.total_gross_weight / qty;

        // Weighted average margins (weight by sale_price * quantity)
        const totalRevenue = splitItems.reduce((a, i) => a + ((i.sale_price || 0) * i.quantity), 0);
        if (totalRevenue > 0) {
            const wa = (f: keyof PurchaseItem) => splitItems.reduce((a, i) =>
                a + ((Number(i[f]) || 0) * (i.sale_price || 0) * i.quantity), 0) / totalRevenue;
            base.margin_contribution_percent = wa('margin_contribution_percent');
            base.margin_net_percent = wa('margin_net_percent');
            base.margin_no_difal_percent = wa('margin_no_difal_percent');
            base.markup = wa('markup');
        }

        return base;
    };

    return (
        <>
            <Sheet open={open} onOpenChange={(v) => !v && handleClose()}>
                <SheetContent className="w-[440px] sm:max-w-[440px] p-0 overflow-hidden flex flex-col">
                    <SheetHeader className="p-6 pb-4 border-b border-slate-100 bg-slate-50/50">
                        {viewingItem ? (
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setViewingItem(null)}
                                    className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:border-slate-300 transition-colors shadow-sm"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <div>
                                    <SheetTitle className="text-lg font-bold text-slate-800 tracking-tight">
                                        Detalhes do Produto
                                    </SheetTitle>
                                    <SheetDescription className="text-xs text-slate-500">
                                        Container: {container?.name}
                                    </SheetDescription>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between">
                                <div>
                                    <SheetTitle className="text-lg font-bold text-slate-800 tracking-tight">
                                        {container?.name || 'Produtos'}
                                    </SheetTitle>
                                    <SheetDescription className="text-xs text-slate-500">
                                        {container
                                            ? container.id === -1 
                                                ? `${groupedItems.length} produto${groupedItems.length !== 1 ? 's' : ''} consolidado${groupedItems.length !== 1 ? 's' : ''} na operação`
                                                : `${items.length} produto${items.length !== 1 ? 's' : ''} vinculado${items.length !== 1 ? 's' : ''}`
                                            : 'Crie um contêiner para adicionar produtos'
                                        }
                                    </SheetDescription>
                                </div>
                                {container && container.id !== -1 && (
                                    <AddProductDialog
                                        container={container}
                                        allContainers={allContainers}
                                        onSuccess={handleAddSuccess}
                                    />
                                )}
                            </div>
                        )}
                    </SheetHeader>

                    {/* No container selected */}
                    {!container ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
                            <Container className="w-12 h-12 mb-4 opacity-30" />
                            <p className="text-sm font-semibold text-slate-500 mb-2">
                                Nenhum contêiner selecionado
                            </p>
                            <p className="text-xs text-slate-400 max-w-[260px]">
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
                                    <h3 className="text-base font-extrabold text-slate-800 leading-tight">
                                        {viewingItem.product_name}
                                    </h3>
                                    <p className="text-xs font-mono text-slate-400 mt-0.5">NCM {viewingItem.ncm_code}</p>
                                </div>
                                {container?.id !== -1 && (
                                    <div className="flex items-center gap-1.5 shrink-0 ml-4">
                                        <button
                                            onClick={() => handleEdit(viewingItem)}
                                            className="h-8 px-3 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 transition-colors shadow-sm"
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                            Editar
                                        </button>
                                    </div>
                                )}
                            </div>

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
                                        { label: 'C.SHOPEE', value: viewingItem.shopee_cost },
                                        { label: 'FIXO SHOPEE', value: viewingItem.shopee_fixed_cost },
                                        { label: 'CUPOM SHOPEE', value: viewingItem.shopee_coupon_cost },
                                        { label: 'OUTROS', value: viewingItem.other_sales_cost },
                                        { label: 'UNIT COST FINAL', value: viewingItem.unit_final_cost },
                                        { label: 'MARKUP', value: viewingItem.markup },
                                        { label: 'MC', value: viewingItem.margin_contribution },
                                        { label: '% MC', value: viewingItem.margin_contribution_percent },
                                        { label: 'ICMS ACRE', value: viewingItem.icms_acre_cost },
                                        { label: 'PIS/COFINS ACRE', value: viewingItem.pis_cofins_acre_cost },
                                        { label: 'PIS/COFINS Venda Shopee', value: viewingItem.pis_cofins_shopee_cost },
                                        { label: 'Frete Interno', value: viewingItem.inland_freight_cost },
                                        { _section: 'Viabilidade' },
                                        { label: 'IPI ACRE', value: viewingItem.ipi_acre_cost },
                                        { label: 'MC NETO', value: viewingItem.margin_net },
                                        { label: '% MC NETO', value: viewingItem.margin_net_percent },
                                        { label: 'DIFAL', value: viewingItem.difal_cost },
                                        { label: 'MC Sem Difal', value: viewingItem.margin_no_difal },
                                        { label: 'MC % sem Difal', value: viewingItem.margin_no_difal_percent },
                                    ];

                                    return rows.map((row, idx) => {
                                        if ('_section' in row) {
                                            return (
                                                <div key={`section-${idx}`} className="flex items-center gap-2 pt-4 pb-1">
                                                    <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400 whitespace-nowrap">
                                                        {row._section}
                                                    </span>
                                                    <div className="flex-1 h-px bg-slate-200" />
                                                </div>
                                            );
                                        }
                                        const field = row as FieldRow;
                                        return (
                                            <div key={idx} className="flex justify-between items-center py-1 border-b border-slate-100 text-sm">
                                                <span className="text-slate-500 font-medium">{field.label}</span>
                                                <span className="text-slate-800 font-mono">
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
                            <div className="grid grid-cols-3 gap-3 p-4 border-b border-slate-100 shrink-0">
                                <div className="text-center">
                                    <div className="flex items-center justify-center gap-1 text-slate-400 mb-1">
                                        <Package className="w-3 h-3" />
                                        <span className="text-[10px] font-bold uppercase">FOB</span>
                                    </div>
                                    <span className="text-sm font-bold text-slate-700">
                                        ${totalFob.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                </div>
                                <div className="text-center border-x border-slate-100">
                                    <div className="flex items-center justify-center gap-1 text-slate-400 mb-1">
                                        <Weight className="w-3 h-3" />
                                        <span className="text-[10px] font-bold uppercase">Peso</span>
                                    </div>
                                    <span className="text-sm font-bold text-slate-700">
                                        {totalWeight > 0 ? `${totalWeight.toLocaleString('pt-BR')} kg` : '—'}
                                    </span>
                                </div>
                                <div className="text-center">
                                    <div className="flex items-center justify-center gap-1 text-slate-400 mb-1">
                                        <Box className="w-3 h-3" />
                                        <span className="text-[10px] font-bold uppercase">CBM</span>
                                    </div>
                                    <span className="text-sm font-bold text-slate-700">
                                        {totalCbm > 0 ? totalCbm.toFixed(2) : '—'}
                                    </span>
                                </div>
                            </div>

                            {/* List */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {groupedItems.length === 0 ? (
                                    <div className="text-center py-12 text-slate-400">
                                        <Package className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                        <p className="text-sm font-medium mb-4">Nenhum produto neste contêiner</p>
                                        {container?.id !== -1 && (
                                            <AddProductDialog
                                                container={container}
                                                allContainers={allContainers}
                                                onSuccess={handleAddSuccess}
                                            />
                                        )}
                                    </div>
                                ) : (
                                    groupedItems.map((group, idx) => {
                                        // General Container: never grouped (flat clickable rows, each variant = 1 row)
                                        // Individual containers: grouped when multiple voltage variants exist
                                        const isGrouped = !isGeneralContainer && group.items.length > 1;
                                        
                                        // Compute aggregate values for the group
                                        const totalQty = group.items.reduce((acc, i) => acc + i.quantity, 0);
                                        const totalFob = group.items.reduce((acc, i) => acc + (i.total_fob || 0), 0);
                                        const totalRevenue = group.items.reduce((acc, i) => acc + ((i.total_fob || 0) * (i.margin_no_difal_percent || 0)), 0);
                                        const avgMargin = totalFob > 0 ? totalRevenue / totalFob : 0;
                                        const avgUnitFob = totalQty > 0 ? totalFob / totalQty : 0;

                                        return (
                                            <div key={idx} className="space-y-1">
                                                {/* Group Header (or single item if not grouped) */}
                                                <button
                                                    onClick={() => !isGrouped ? setViewingItem(isGeneralContainer ? consolidateItems(group.items) : group.items[0]) : null}
                                                    className={cn(
                                                        "w-full text-left group/row flex items-center gap-3 p-3 rounded-xl border border-slate-100 transition-all",
                                                        isGrouped ? "bg-slate-50/50 cursor-default" : "hover:border-blue-200 hover:bg-blue-50/30 cursor-pointer"
                                                    )}
                                                >
                                                    <div className={cn("w-2 h-2 rounded-full shrink-0 transition-transform", isGrouped ? "bg-slate-300" : "bg-blue-400 group-hover/row:scale-125")} />
                                                    <div className="flex-1 min-w-0">
                                                        <p className={cn("text-sm font-semibold truncate transition-colors", isGrouped ? "text-slate-800" : "text-slate-700 group-hover/row:text-blue-700")}>
                                                            {group.baseName} {isGrouped && <span className="text-slate-400 font-normal ml-1 text-xs">({group.items.length} variantes)</span>}
                                                        </p>
                                                        {!isGrouped && (
                                                            <p className="text-[11px] text-slate-400 font-mono">
                                                                NCM {group.items[0].ncm_code}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div className="text-right shrink-0 px-3 border-x border-slate-100 flex flex-col justify-center">
                                                        <p className="text-[10px] font-bold text-slate-400 uppercase leading-none mb-1">MC Média</p>
                                                        <p className={cn(
                                                            "text-xs font-extrabold leading-none",
                                                            avgMargin > 0 ? "text-emerald-600" : "text-rose-600"
                                                        )}>
                                                            {(avgMargin * 100).toFixed(1)}%
                                                        </p>
                                                    </div>

                                                    <div className="text-right shrink-0 min-w-[70px]">
                                                        <p className="text-xs font-bold text-slate-600">
                                                            {totalQty} un
                                                        </p>
                                                        <p className="text-[10px] text-slate-400">
                                                            Média ${(avgUnitFob).toFixed(2)}/un
                                                        </p>
                                                    </div>

                                                    {/* Actions for single item */}
                                                    {!isGrouped && container?.id !== -1 && (
                                                        <div className="flex gap-1 shrink-0 opacity-0 group-hover/row:opacity-100 transition-opacity">
                                                            <div
                                                                onClick={(e) => { e.stopPropagation(); handleEdit(group.items[0]); }}
                                                                className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:border-blue-300 transition-colors"
                                                            >
                                                                <Edit2 className="w-3 h-3" />
                                                            </div>
                                                            <div
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteClick(group.items[0]); }}
                                                                className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-red-500 hover:border-red-300 transition-colors"
                                                            >
                                                                <Trash2 className="w-3 h-3" />
                                                            </div>
                                                        </div>
                                                    )}
                                                </button>

                                                {/* Variants List (if grouped and not in General Container) */}
                                                {isGrouped && container?.id !== -1 && (
                                                    <div className="pl-6 space-y-1 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-slate-100">
                                                        {group.items.map((item) => {
                                                            // Extract variant specific name (like "127v")
                                                            const variantMatch = item.product_name.match(/(?:110|127|220|240|Bivolt)\s*v?/i);
                                                            const variantLabel = variantMatch ? variantMatch[0] : item.product_name;

                                                            return (
                                                                <button
                                                                    key={item.id}
                                                                    onClick={() => setViewingItem(item)}
                                                                    className="w-full text-left group/var flex items-center gap-3 p-2 rounded-lg border border-transparent hover:border-slate-200 hover:bg-white transition-all cursor-pointer relative"
                                                                >
                                                                    <div className="absolute left-[-15px] top-1/2 w-3 h-px bg-slate-200" />
                                                                    <div className="flex-1 min-w-0">
                                                                        <p className="text-xs font-semibold text-slate-600 group-hover/var:text-blue-600 truncate transition-colors">
                                                                            {variantLabel}
                                                                        </p>
                                                                    </div>
                                                                    <div className="text-right shrink-0 px-2 flex flex-col justify-center">
                                                                        <p className={cn(
                                                                            "text-[11px] font-bold leading-none",
                                                                            (item.margin_no_difal_percent || 0) > 0 ? "text-emerald-600" : "text-rose-600"
                                                                        )}>
                                                                            {((item.margin_no_difal_percent || 0) * 100).toFixed(1)}% MC
                                                                        </p>
                                                                    </div>
                                                                    <div className="text-right shrink-0 min-w-[50px]">
                                                                        <p className="text-[11px] font-bold text-slate-500">
                                                                            {item.quantity} un
                                                                        </p>
                                                                    </div>

                                                                    <div className="flex gap-1 shrink-0 opacity-0 group-hover/var:opacity-100 transition-opacity">
                                                                        <div
                                                                            onClick={(e) => { e.stopPropagation(); handleEdit(item); }}
                                                                            className="w-6 h-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-blue-600 transition-colors"
                                                                        >
                                                                            <Edit2 className="w-3 h-3" />
                                                                        </div>
                                                                        <div
                                                                            onClick={(e) => { e.stopPropagation(); handleDeleteClick(item, e); }}
                                                                            className="w-6 h-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-red-500 transition-colors"
                                                                        >
                                                                            <Trash2 className="w-3 h-3" />
                                                                        </div>
                                                                    </div>
                                                                </button>
                                                            );
                                                        })}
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
                <AlertDialogContent className="sm:max-w-[420px] border-slate-200 shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2.5 text-slate-900">
                            <div className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                                <Trash2 className="w-4 h-4 text-red-600" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Remover Produto?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-slate-500 pt-2 leading-relaxed">
                            Você está prestes a remover <strong className="text-slate-900 font-bold">{itemToDelete?.product_name}</strong> deste contêiner. Esta ação não poderá ser desfeita e afetará o cálculo de custos da operação.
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
                        <AlertDialogCancel className="rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold h-10 px-4">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                confirmDelete();
                            }}
                            className="bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold h-10 px-6 transition-colors shadow-md shadow-red-100"
                        >
                            Sim, Remover
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
