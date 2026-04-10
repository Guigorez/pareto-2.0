'use client';

import { useState } from 'react';
import { PurchaseOrder, PurchaseItem, deleteItem } from '@/api/purchase';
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

interface Props {
    container: PurchaseOrder | null;
    allContainers?: PurchaseOrder[];
    open: boolean;
    onClose: () => void;
    onDataChanged: () => void;
}

export function ProductDrawer({ container, allContainers = [], open, onClose, onDataChanged }: Props) {
    const [editingItem, setEditingItem] = useState<PurchaseItem | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [viewingItem, setViewingItem] = useState<PurchaseItem | null>(null);

    const items = container?.items || [];
    const totalCbm = items.reduce((acc, i) => acc + (i.total_cbm || 0), 0);
    const totalWeight = items.reduce((acc, i) => acc + (i.total_gross_weight || 0), 0);
    const totalFob = items.reduce((acc, i) => acc + (i.total_fob || 0), 0);

    const handleEdit = (item: PurchaseItem) => {
        setEditingItem(item);
        setIsEditOpen(true);
    };

    const handleDelete = async (item: PurchaseItem) => {
        if (!container) return;
        if (!confirm(`Excluir "${item.product_name}"? Essa ação não pode ser desfeita.`)) return;

        try {
            await deleteItem(container.id, item.id);
            toast.success('Produto removido!');
            if (viewingItem?.id === item.id) setViewingItem(null);
            onDataChanged();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao excluir produto.');
        }
    };

    function handleAddSuccess() {
        toast.success("Produto adicionado ao contêiner.");
        onDataChanged();
    };

    const handleEditSuccess = () => {
        setIsEditOpen(false);
        setEditingItem(null);
        onDataChanged();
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
                                            ? `${items.length} produto${items.length !== 1 ? 's' : ''} vinculado${items.length !== 1 ? 's' : ''}`
                                            : 'Crie um contêiner para adicionar produtos'
                                        }
                                    </SheetDescription>
                                </div>
                                {container && (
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
                                <div className="flex items-center gap-1.5 shrink-0 ml-4">
                                    <button
                                        onClick={() => handleEdit(viewingItem)}
                                        className="h-8 px-3 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 transition-colors shadow-sm"
                                    >
                                        <Edit2 className="w-3.5 h-3.5" />
                                        Editar
                                    </button>
                                </div>
                            </div>

                            {/* Raw Data List for Validation */}
                            <div className="space-y-1">
                                {[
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
                                    { label: 'PYMT EXW', value: viewingItem.payment_exw },
                                    { label: 'PYMT EST', value: viewingItem.payment_est },
                                    { label: 'PYMT 100% USD', value: viewingItem.payment_100_usd },
                                    { label: 'TTL PYMT', value: viewingItem.total_payment },
                                    { label: '% PYMT', value: viewingItem.payment_percent },
                                    { label: 'FREIGHT', value: viewingItem.freight_cost },
                                    { label: 'FREIGHT DI', value: viewingItem.freight_di },
                                    { label: 'THC', value: viewingItem.thc_cost },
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
                                    { label: 'BRAZIL MAN', value: viewingItem.handling_cost },
                                    { label: 'ENTER INVOICE', value: viewingItem.enter_invoice },
                                    { label: 'PRODUCTS VALUE', value: viewingItem.products_value_brl },
                                    { label: 'ICMS', value: viewingItem.icms_value },
                                    { label: '% ENTER INVOICE', value: viewingItem.enter_invoice_percent },
                                    { label: 'COACHING', value: viewingItem.coaching_cost },
                                    { label: 'TTL IMPORT COST', value: viewingItem.total_import_cost },
                                    { label: 'INLAND COST', value: viewingItem.inland_cost },
                                    { label: 'FCA COST', value: viewingItem.fca_cost },
                                    { label: 'EXTRA COST', value: viewingItem.extra_cost },
                                    { label: 'TTL EXTRA COST', value: viewingItem.total_extra_cost },
                                    { label: 'REAL TTL IMPORT COST', value: viewingItem.real_total_import_cost },
                                    { label: 'FINAL TTL COST', value: viewingItem.final_total_cost },
                                    { label: 'SALE PRICE', value: viewingItem.sale_price },
                                    { label: 'OUR PRICE', value: viewingItem.our_price },
                                    { label: 'ML LINK 1', value: viewingItem.ml_link_1 || '-' },
                                    { label: 'ML LINK 2', value: viewingItem.ml_link_2 || '-' },
                                    { label: 'ML LINK 3', value: viewingItem.ml_link_3 || '-' },
                                    { label: 'ML PRICE (COMP.)', value: viewingItem.market_price_comp },
                                    { label: 'UNIT COST IMPORT', value: viewingItem.unit_import_cost },
                                    { label: 'DIFAL VENDA', value: viewingItem.difal_venda_cost },
                                    { label: 'ICMS VENDA', value: viewingItem.icms_venda_cost },
                                    { label: 'PIS/COFINS VENDA', value: viewingItem.pis_cofins_venda_cost },
                                    { label: 'C.SHOPEE', value: viewingItem.shopee_cost },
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
                                    { label: 'IPI ACRE', value: viewingItem.ipi_acre_cost },
                                    { label: 'MC NETO', value: viewingItem.margin_net },
                                    { label: '% MC NETO', value: viewingItem.margin_net_percent },
                                    { label: 'DIFAL', value: viewingItem.difal_cost },
                                    { label: 'MC Sem Difal', value: viewingItem.margin_no_difal },
                                    { label: 'MC % sem Difal', value: viewingItem.margin_no_difal_percent },
                                ].map((field, idx) => (
                                    <div key={idx} className="flex justify-between items-center py-1 border-b border-slate-100 text-sm">
                                        <span className="text-slate-500 font-medium">{field.label}</span>
                                        <span className="text-slate-800 font-mono">
                                            {typeof field.value === 'number'
                                                ? (field.label.includes('%') ? (field.value * 100).toFixed(2) + '%' : field.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }))
                                                : field.value}
                                        </span>
                                    </div>
                                ))}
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
                            <div className="flex-1 overflow-y-auto p-4 space-y-2">
                                {items.length === 0 ? (
                                    <div className="text-center py-12 text-slate-400">
                                        <Package className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                        <p className="text-sm font-medium mb-4">Nenhum produto neste contêiner</p>
                                        <AddProductDialog
                                            container={container}
                                            allContainers={allContainers}
                                            onSuccess={handleAddSuccess}
                                        />
                                    </div>
                                ) : (
                                    items.map((item) => (
                                        <button
                                            key={item.id}
                                            onClick={() => setViewingItem(item)}
                                            className="w-full text-left group flex items-center gap-3 p-3 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all cursor-pointer"
                                        >
                                            <div className="w-2 h-2 rounded-full bg-blue-400 group-hover:scale-125 transition-transform shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-semibold text-slate-700 truncate group-hover:text-blue-700 transition-colors">
                                                    {item.product_name}
                                                </p>
                                                <p className="text-[11px] text-slate-400 font-mono">
                                                    NCM {item.ncm_code}
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0 mr-1">
                                                <p className="text-xs font-bold text-slate-600">
                                                    {item.quantity} un
                                                </p>
                                                <p className="text-[10px] text-slate-400">
                                                    ${(item.unit_fob || 0).toFixed(2)}/un
                                                </p>
                                            </div>

                                            {/* Action buttons — appear on hover */}
                                            <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <div
                                                    onClick={(e) => { e.stopPropagation(); handleEdit(item); }}
                                                    className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:border-blue-300 transition-colors"
                                                >
                                                    <Edit2 className="w-3 h-3" />
                                                </div>
                                                <div
                                                    onClick={(e) => { e.stopPropagation(); handleDelete(item); }}
                                                    className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-red-500 hover:border-red-300 transition-colors"
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </div>
                                            </div>
                                        </button>
                                    ))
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
        </>
    );
}
