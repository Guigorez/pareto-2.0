import React, { useState } from 'react';
import { PurchaseItem, PurchaseOrder } from '@/api/purchase';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { cn } from '@/lib/utils';

export type ActiveChannelKey = 'ponderado' | 'shopee' | 'mercado_livre' | 'amazon' | 'magalu' | 'site';

interface ChannelOption {
    key: ActiveChannelKey;
    label: string;
    shareBadge: string;
}

const CHANNELS: ChannelOption[] = [
    { key: 'ponderado', label: 'Mix Ponderado', shareBadge: '100% Geral' },
    { key: 'shopee', label: 'Shopee', shareBadge: '60% share' },
    { key: 'mercado_livre', label: 'Mercado Livre', shareBadge: '30% share' },
    { key: 'amazon', label: 'Amazon', shareBadge: '5% share' },
    { key: 'magalu', label: 'Magalu', shareBadge: '5% share' },
    { key: 'site', label: 'Site', shareBadge: '0% share' },
];

interface Props {
    order: PurchaseOrder;
}

export function PurchaseItemsTable({ order }: Props) {
    const [activeChannel, setActiveChannel] = useState<ActiveChannelKey>('ponderado');
    const formatBRL = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
    const formatUSD = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val || 0);
    const formatPct = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format((val || 0) / 100);

    const activeChannelInfo = CHANNELS.find(c => c.key === activeChannel) || CHANNELS[0];

    return (
        <div className="bg-white rounded-3xl p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] border border-slate-100 mt-6 overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                <div>
                    <h3 className="text-lg font-bold text-slate-800">Planilha de Itens (Spreadsheet)</h3>
                    <p className="text-xs text-slate-400">Simulação de custos unitários e viabilidade comercial multicanal</p>
                </div>

                {/* Multichannel Toggle Pill Bar */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-2xl border border-slate-200/70 self-start md:self-auto shadow-inner">
                    <span className="text-[11px] font-bold text-slate-500 uppercase px-2">Canal:</span>
                    {CHANNELS.map(ch => {
                        const isActive = activeChannel === ch.key;
                        return (
                            <button
                                key={ch.key}
                                type="button"
                                onClick={() => setActiveChannel(ch.key)}
                                className={cn(
                                    "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                                    isActive
                                        ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                                        : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
                                )}
                            >
                                <span>{ch.label}</span>
                                <span className={cn(
                                    "text-[10px] px-1.5 py-0.5 rounded-md font-bold",
                                    isActive ? "bg-amber-100 text-amber-800" : "bg-slate-200/70 text-slate-500"
                                )}>
                                    {ch.shareBadge}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="overflow-x-auto w-full pb-4 custom-scrollbar">
                <Table className="w-auto border-collapse whitespace-nowrap text-xs">
                    <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm border-b-2 border-slate-200">
                        <TableRow className="border-b-0 hover:bg-transparent">
                            {/* Basics */}
                            <TableHead className="font-bold border-r border-slate-200">PRODUCT</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">PHOTO</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">NCM</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 min-w-[200px]">DESCRIPTION</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">EXPORTER</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-sky-50 text-center">QTT</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-sky-50 text-center">UNIT EXW</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-sky-50 text-center">UNIT FOB</TableHead>

                            {/* CTN */}
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">QTT /CTN</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">CTN QTT</TableHead>

                            {/* EXW/FOB TTL */}
                            <TableHead className="font-bold border-r border-slate-200 text-right">TTL EXW</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-right">TTL FOB</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-right text-slate-400">30% TTL FOB</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-right text-slate-400">70% TTL FOB</TableHead>

                            {/* Dimensions */}
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">CTN L</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">CTN W</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">CTN H</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">CTN CBM</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">TTL CBM</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center text-slate-400">% CBM /TTL</TableHead>

                            {/* Weights */}
                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-50 text-center">CTN N.W.</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-50 text-center">CTN G.W.</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">UNIT N.W.</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">UNIT G.W.</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">TTL N.W.</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">TTL G.W.</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center text-slate-400">% TTL N.W.</TableHead>

                            {/* Payment */}
                            <TableHead className="font-bold border-r border-slate-200">PYMT EXW</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">PYMT EST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">PYMT 100% USD</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">TTL PYMT</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-slate-400">% PYMT</TableHead>

                            {/* Freight & Insurance */}
                            <TableHead className="font-bold border-r border-slate-200 bg-violet-50">FREIGHT</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-violet-50">FREIGHT DI</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-violet-50">Acréscimo</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-blue-50">INSURANCE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-blue-50">INSURANCE DI</TableHead>

                            {/* Customs */}
                            <TableHead className="font-bold border-r border-slate-200">CUSTOM VALUE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-slate-400">% CSTM VALUE</TableHead>

                            {/* Taxes */}
                            <TableHead className="font-bold border-slate-200 bg-red-50 text-center">% II</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-red-50 text-center">II</TableHead>
                            <TableHead className="font-bold border-slate-200 bg-red-50 text-center">% IPI</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-red-50 text-center">IPI</TableHead>
                            <TableHead className="font-bold border-slate-200 bg-red-50 text-center">% PIS</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-red-50 text-center">PIS</TableHead>
                            <TableHead className="font-bold border-slate-200 bg-red-50 text-center">% COFINS</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-red-50 text-center">COFINS</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-red-50 text-center">SISCOMEX</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-red-50 text-center">DI TAXES</TableHead>

                            {/* Other Costs */}
                            <TableHead className="font-bold border-r border-slate-200 bg-amber-50">BRAZIL MAN</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-amber-50">ENTER INVOICE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">PRODUCTS VALUE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200">ICMS</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-slate-400">% ENTER INVOICE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-amber-50">COACHING</TableHead>

                            <TableHead className="font-bold border-r border-slate-200 bg-slate-100 uppercase">TTL IMPORT COST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-amber-50">INLAND COST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-amber-50">FCA COST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-amber-50">EXTRA COST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-slate-100">TTL EXTRA COST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-slate-100">REAL TTL IMPORT COST</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-slate-800 text-white uppercase text-center">FINAL TTL COST</TableHead>

                            {/* Sales & Market */}
                            <TableHead className="font-bold border-r border-slate-200 bg-stone-100 text-center">SALE PRICE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-stone-100 text-center">OUR PRICE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-stone-100 text-center min-w-[100px]">ML LINK 1</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-stone-100 text-center min-w-[100px]">ML LINK 2</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-stone-100 text-center min-w-[100px]">ML LINK 3</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-stone-100 text-center">ML PRICE (COMP.)</TableHead>

                            <TableHead className="font-bold border-r border-slate-200 bg-slate-100 text-center">UNIT COST IMPORT</TableHead>

                            {/* Sales Taxes & Costs */}
                            <TableHead className="font-bold border-r border-slate-200 text-center">DIFAL VENDA</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">ICMS VENDA</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">PIS/COFINS VENDA</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">
                                {activeChannel === 'ponderado' ? 'COMISSÃO (Pond.)' : `COMISSÃO (${activeChannelInfo.label})`}
                            </TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">
                                {activeChannel === 'shopee' ? 'CUPOM SHOPEE' : activeChannel === 'ponderado' ? 'CUPOM (Pond.)' : 'CUPOM'}
                            </TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">
                                {activeChannel === 'ponderado' ? 'FRETE (Pond.)' : 'FRETE CANAL'}
                            </TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-orange-50 text-center">
                                {activeChannel === 'ponderado' ? 'FIXO (Pond.)' : 'CUSTO FIXO'}
                            </TableHead>

                            <TableHead className="font-bold border-r border-slate-200 bg-slate-800 text-white text-center">UNIT COST FINAL</TableHead>

                            {/* Margins */}
                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-100 text-center">MARKUP</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-100 text-center">MC</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-100 text-center">% MC</TableHead>

                            <TableHead className="font-bold border-r border-slate-200 text-center">ICMS ACRE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">PIS/COFINS ACRE</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">PIS/COFINS Crédito Mkt</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">Frete Interno</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 text-center">IPI ACRE</TableHead>

                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-100 text-center">MC NETO</TableHead>
                            <TableHead className="font-bold border-r border-slate-200 bg-emerald-100 text-center">% MC NETO</TableHead>

                            <TableHead className="font-bold border-r border-slate-200 text-center">DIFAL</TableHead>

                            <TableHead className="font-bold border-r border-slate-200 bg-teal-100 text-center">MC Sem Difal</TableHead>
                            <TableHead className="font-bold border-slate-200 bg-teal-100 text-center">MC % sem Difal</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {order.items?.map((item, idx) => {
                            const m = item.channel_metrics?.[activeChannel];
                            const commCost = m ? m.commission_cost : item.shopee_cost;
                            const couponCost = m ? m.coupon_cost : item.shopee_coupon_cost;
                            const freightCost = m ? m.freight_cost : 0;
                            const fixedCost = m ? m.fixed_cost : (item.shopee_fixed_cost || item.other_sales_cost);
                            const unitFinalCost = m ? m.unit_final_cost : item.unit_final_cost;
                            const markup = m ? m.markup : item.markup;
                            const mc = m ? m.margin_contribution : item.margin_contribution;
                            const mcPct = m ? m.margin_contribution_percent : item.margin_contribution_percent;
                            const commAcre = commCost * 0.0925;
                            const mcNeto = m ? m.margin_net : item.margin_net;
                            const mcNetoPct = m ? m.margin_net_percent : item.margin_net_percent;
                            const mcNoDifal = m ? m.margin_no_difal : item.margin_no_difal;
                            const mcNoDifalPct = m ? m.margin_no_difal_percent : item.margin_no_difal_percent;

                            return (
                                <TableRow key={idx} className="hover:bg-slate-50 border-b border-slate-100 divide-x divide-slate-100">
                                    <TableCell className="font-medium text-slate-800 border-r">{item.product_name}</TableCell>
                                    <TableCell className="text-center border-r">
                                        <ProductThumbnail
                                            src={item.photo_url}
                                            alt={item.product_name}
                                            size="sm"
                                            className="mx-auto"
                                        />
                                    </TableCell>
                                    <TableCell className="font-mono text-slate-500 border-r">{item.ncm_code}</TableCell>
                                    <TableCell className="text-slate-500 border-r max-w-xs truncate" title={item.description || ''}>{item.description}</TableCell>
                                    <TableCell className="text-slate-500 border-r max-w-[120px] truncate" title={item.supplier || item.exporter || ''}>{item.supplier || item.exporter}</TableCell>
                                    <TableCell className="text-center font-bold bg-sky-50/30 border-r">{item.quantity}</TableCell>
                                    <TableCell className="text-right font-medium bg-sky-50/30 border-r">{formatUSD(item.unit_exw)}</TableCell>
                                    <TableCell className="text-right font-medium bg-sky-50/30 border-r">{formatUSD(item.unit_fob)}</TableCell>

                                    <TableCell className="text-center bg-orange-50/30 border-r">{item.quantity_per_carton}</TableCell>
                                    <TableCell className="text-center bg-orange-50/30 border-r">{item.carton_quantity}</TableCell>

                                    <TableCell className="text-right font-bold text-slate-700 border-r">{formatUSD(item.total_exw)}</TableCell>
                                    <TableCell className="text-right font-bold text-slate-700 border-r">{formatUSD(item.total_fob)}</TableCell>
                                    <TableCell className="text-right text-slate-400 border-r">{formatUSD(item.fob_30_percent)}</TableCell>
                                    <TableCell className="text-right text-slate-400 border-r">{formatUSD(item.fob_70_percent)}</TableCell>

                                    <TableCell className="text-center bg-orange-50/30 border-r">{item.carton_length}</TableCell>
                                    <TableCell className="text-center bg-orange-50/30 border-r">{item.carton_width}</TableCell>
                                    <TableCell className="text-center bg-orange-50/30 border-r">{item.carton_height}</TableCell>
                                    <TableCell className="text-center border-r text-violet-600 font-medium">{item.carton_cbm?.toFixed(4)}</TableCell>
                                    <TableCell className="text-center border-r font-bold text-violet-700 bg-violet-50/30">{item.total_cbm?.toFixed(3)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-400">{formatPct(item.cbm_percent)}</TableCell>

                                    <TableCell className="text-center bg-emerald-50/30 border-r">{item.carton_net_weight}</TableCell>
                                    <TableCell className="text-center bg-emerald-50/30 border-r">{item.carton_gross_weight}</TableCell>
                                    <TableCell className="text-center border-r">{item.unit_net_weight?.toFixed(2)}</TableCell>
                                    <TableCell className="text-center border-r">{item.unit_gross_weight?.toFixed(2)}</TableCell>
                                    <TableCell className="text-center border-r font-medium">{item.total_net_weight?.toFixed(2)}</TableCell>
                                    <TableCell className="text-center border-r font-bold text-slate-700">{item.total_gross_weight?.toFixed(2)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-400">{formatPct(item.net_weight_percent)}</TableCell>

                                    <TableCell className="text-right border-r">{formatBRL(item.payment_exw)}</TableCell>
                                    <TableCell className="text-right border-r">{formatBRL(item.payment_est)}</TableCell>
                                    <TableCell className="text-right border-r">{formatBRL(item.payment_100_usd)}</TableCell>
                                    <TableCell className="text-right border-r font-bold bg-slate-50">{formatBRL(item.total_payment)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-400">{formatPct(item.payment_percent)}</TableCell>

                                    <TableCell className="text-right bg-violet-50/50 border-r">{formatBRL(item.freight_cost)}</TableCell>
                                    <TableCell className="text-right bg-violet-50/50 border-r">{formatBRL(item.freight_di)}</TableCell>
                                    <TableCell className="text-right bg-violet-50/50 border-r">{formatBRL(item.thc_cost)}</TableCell>
                                    <TableCell className="text-right bg-blue-50/50 border-r">{formatBRL(item.insurance_cost)}</TableCell>
                                    <TableCell className="text-right bg-blue-50/50 border-r">{formatBRL(item.insurance_di)}</TableCell>

                                    <TableCell className="text-right border-r font-bold">{formatBRL(item.customs_value)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-400">{formatPct(item.customs_value_percent)}</TableCell>

                                    <TableCell className="text-center border-r text-slate-500">{formatPct(item.ii_tax_rate)}</TableCell>
                                    <TableCell className="text-right bg-red-50/30 border-r">{formatBRL(item.ii_value)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-500">{formatPct(item.ipi_tax_rate)}</TableCell>
                                    <TableCell className="text-right bg-red-50/30 border-r">{formatBRL(item.ipi_value)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-500">{formatPct(item.pis_tax_rate)}</TableCell>
                                    <TableCell className="text-right bg-red-50/30 border-r">{formatBRL(item.pis_value)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-500">{formatPct(item.cofins_tax_rate)}</TableCell>
                                    <TableCell className="text-right bg-red-50/30 border-r">{formatBRL(item.cofins_value)}</TableCell>
                                    <TableCell className="text-right bg-red-50/30 border-r">{formatBRL(item.siscomex_value)}</TableCell>
                                    <TableCell className="text-right bg-red-50/30 border-r font-bold text-red-700">{formatBRL(item.di_taxes_value)}</TableCell>

                                    <TableCell className="text-right bg-amber-50/30 border-r">{formatBRL(item.handling_cost)}</TableCell>
                                    <TableCell className="text-right bg-amber-50/30 border-r font-bold">{formatBRL(item.enter_invoice)}</TableCell>
                                    <TableCell className="text-right border-r">{formatBRL(item.products_value_brl)}</TableCell>
                                    <TableCell className="text-right border-r">{formatBRL(item.icms_value)}</TableCell>
                                    <TableCell className="text-center border-r text-slate-400">{formatPct(item.enter_invoice_percent)}</TableCell>
                                    <TableCell className="text-right bg-amber-50/30 border-r">{formatBRL(item.coaching_cost)}</TableCell>

                                    <TableCell className="text-right bg-slate-100 border-r font-bold text-slate-800">{formatBRL(item.total_import_cost)}</TableCell>
                                    <TableCell className="text-right bg-amber-50/30 border-r">{formatBRL(item.inland_cost)}</TableCell>
                                    <TableCell className="text-right bg-amber-50/30 border-r">{formatBRL(item.fca_cost)}</TableCell>
                                    <TableCell className="text-right bg-amber-50/30 border-r">{formatBRL(item.extra_cost)}</TableCell>
                                    <TableCell className="text-right bg-slate-100 border-r font-bold">{formatBRL(item.total_extra_cost)}</TableCell>
                                    <TableCell className="text-right bg-slate-100 border-r font-bold">{formatBRL(item.real_total_import_cost)}</TableCell>
                                    <TableCell className="text-right bg-slate-800 text-white font-bold text-center border-r">{formatBRL(item.final_total_cost)}</TableCell>

                                    <TableCell className="text-right bg-stone-50 border-r font-bold text-slate-700">{formatBRL(item.sale_price)}</TableCell>
                                    <TableCell className="text-right bg-stone-50 border-r font-bold text-emerald-600">{formatBRL(item.our_price)}</TableCell>
                                    <TableCell className="text-center bg-stone-50 border-r p-1">
                                        {item.ml_link_1 ? <a href={item.ml_link_1} target="_blank" className="text-blue-500 hover:underline">Link</a> : '-'}
                                    </TableCell>
                                    <TableCell className="text-center bg-stone-50 border-r p-1">
                                        {item.ml_link_2 ? <a href={item.ml_link_2} target="_blank" className="text-blue-500 hover:underline">Link</a> : '-'}
                                    </TableCell>
                                    <TableCell className="text-center bg-stone-50 border-r p-1">
                                        {item.ml_link_3 ? <a href={item.ml_link_3} target="_blank" className="text-blue-500 hover:underline">Link</a> : '-'}
                                    </TableCell>
                                    <TableCell className="text-right bg-stone-50 border-r text-slate-500">{formatBRL(item.market_price_comp)}</TableCell>

                                    <TableCell className="text-right bg-slate-50 border-r font-medium text-slate-700">{formatBRL(item.unit_import_cost)}</TableCell>

                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.difal_venda_cost)}</TableCell>
                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.icms_venda_cost)}</TableCell>
                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.pis_cofins_venda_cost)}</TableCell>
                                    <TableCell className="text-right bg-orange-50/30 border-r text-slate-600 font-medium">{formatBRL(commCost)}</TableCell>
                                    <TableCell className="text-right bg-orange-50/30 border-r text-slate-600 font-medium">{formatBRL(couponCost)}</TableCell>
                                    <TableCell className="text-right bg-orange-50/30 border-r text-slate-600 font-medium">{formatBRL(freightCost)}</TableCell>
                                    <TableCell className="text-right bg-orange-50/30 border-r text-slate-600 font-medium">{formatBRL(fixedCost)}</TableCell>

                                    <TableCell className="text-right bg-slate-100 border-r font-bold text-slate-800">{formatBRL(unitFinalCost)}</TableCell>

                                    <TableCell className="text-center bg-emerald-50/50 border-r font-bold text-emerald-700">{formatPct(markup)}</TableCell>
                                    <TableCell className="text-right bg-emerald-50/50 border-r font-bold text-emerald-700">{formatBRL(mc)}</TableCell>
                                    <TableCell className="text-center bg-emerald-50/50 border-r font-bold text-emerald-700">{formatPct(mcPct)}</TableCell>

                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.icms_acre_cost)}</TableCell>
                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.pis_cofins_acre_cost)}</TableCell>
                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(commAcre)}</TableCell>
                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.inland_freight_cost)}</TableCell>
                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.ipi_acre_cost)}</TableCell>

                                    <TableCell className="text-right bg-emerald-50/50 border-r font-black text-emerald-800">{formatBRL(mcNeto)}</TableCell>
                                    <TableCell className="text-center bg-emerald-50/50 border-r font-black text-emerald-800">{formatPct(mcNetoPct)}</TableCell>

                                    <TableCell className="text-right border-r text-slate-500">{formatBRL(item.difal_cost)}</TableCell>

                                    <TableCell className="text-right bg-teal-50/80 border-r font-bold text-teal-700">{formatBRL(mcNoDifal)}</TableCell>
                                    <TableCell className="text-center bg-teal-50/80 border-r font-bold text-teal-700">{formatPct(mcNoDifalPct)}</TableCell>
                                </TableRow>
                            );
                        })}
                        {(!order.items || order.items.length === 0) && (
                            <TableRow>
                                <TableCell colSpan={85} className="text-center py-10 text-slate-500">
                                    Nenhum item cadastrado. Adicione itens para visualizar a planilha.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
            {/* Adding basic css injection to hide arrows on numbers and scrollbars */}
            <style jsx global>{`
                .custom-scrollbar::-webkit-scrollbar {
                    height: 12px;
                    width: 12px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: #f1f5f9;
                    border-radius: 8px;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background-color: #cbd5e1;
                    border-radius: 8px;
                    border: 3px solid #f1f5f9;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background-color: #94a3b8;
                }
            `}</style>
        </div>
    );
}
