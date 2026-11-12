'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useEffect, useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PurchaseItem } from "@/api/purchase";
import { Badge } from "@/components/ui/badge";
import { TagBadge } from "@/components/ui/tag-badge";
import { MarginBadge } from "@/components/ui/margin-badge";
import { BareButton, Button } from "@/components/ui/button";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
    ShoppingBag,
    Package,
    Box,
    DollarSign,
    TrendingUp,
    Truck,
    Scale,
    FileSpreadsheet,
    Landmark,
    ShieldCheck,
    Search,
    ExternalLink,
    Edit3,
    Check,
    Layers,
    Receipt,
    Calculator,
    ArrowUpRight,
    Sparkles
} from "lucide-react";

interface ProductDetailModalProps {
    item: PurchaseItem | null;
    exchangeRate: number;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

export function ProductDetailModal(props: ProductDetailModalProps) {
    if (!props.item) return null;
    return <ProductDetailContent {...props} item={props.item} />;
}

function ProductDetailContent({ item, exchangeRate, open, onOpenChange, onSuccess }: Omit<ProductDetailModalProps, 'item'> & { item: PurchaseItem }) {

    const [activeTab, setActiveTab] = useState('marketplaces');
    const [auditSearch, setAuditSearch] = useState('');
    const [auditCategory, setAuditCategory] = useState('all');
    const [auditChannel, setAuditChannel] = useState<'shopee' | 'ponderado' | 'mercado_livre' | 'amazon' | 'magalu' | 'site'>('shopee');

    // Number formatters
    const formatUSD = (val: number | string | undefined | null) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(val) || 0);
    const formatBRL = (val: number | string | undefined | null) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0);
    const formatPercent = (val: number | string | undefined | null) => new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(val) || 0);
    const formatNumber = (val: number | string | undefined | null, dec: number = 2) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(Number(val) || 0);

    // Full audit rows list for the audit view (calculados dinamicamente)
    const allAuditRows = useMemo(() => {
        const activeChannelMetric = item.channel_metrics?.[auditChannel] || item.channel_metrics?.['shopee'] || item.channel_metrics?.['ponderado'];
        const chName = activeChannelMetric?.channel_name || (auditChannel === 'shopee' ? 'Shopee' : 'Mix Ponderado');

        return [
        // Informações Básicas
        { id: '01', category: 'basicas', label: '01. PRODUCT', val: item.product_name, type: 'text', highlight: true },
        { id: '02', category: 'basicas', label: '02. PHOTO', val: item.photo_url ? 'Sim' : 'Não', type: 'text' },
        { id: '03', category: 'basicas', label: '03. NCM', val: item.ncm_code, type: 'text' },
        { id: '04', category: 'basicas', label: '04. DESCRIPTION', val: item.description, type: 'text' },
        { id: '05', category: 'basicas', label: '05. EXPORTER', val: item.exporter || item.supplier, type: 'text' },
        { id: '06', category: 'basicas', label: '06. QTT', val: item.quantity, type: 'number' },
        { id: '07', category: 'basicas', label: '07. UNIT EXW', val: item.unit_exw, type: 'usd' },
        { id: '08', category: 'basicas', label: '08. UNIT FOB', val: item.unit_fob, type: 'usd' },
        { id: '09', category: 'basicas', label: '09. QTT /CTN', val: item.quantity_per_carton, type: 'number' },
        { id: '10', category: 'basicas', label: '10. CTN QTT', val: item.carton_quantity, type: 'number' },
        { id: '11', category: 'basicas', label: '11. TTL EXW', val: item.total_exw, type: 'usd' },
        { id: '12', category: 'basicas', label: '12. TTL FOB', val: item.total_fob, type: 'usd' },
        { id: '13', category: 'basicas', label: '13. 30% TTL FOB', val: item.fob_30_percent, type: 'usd' },
        { id: '14', category: 'basicas', label: '14. 70% TTL FOB', val: item.fob_70_percent, type: 'usd' },
        { id: '15', category: 'basicas', label: '15. CTN L', val: item.carton_length, type: 'number' },
        { id: '16', category: 'basicas', label: '16. CTN W', val: item.carton_width, type: 'number' },
        { id: '17', category: 'basicas', label: '17. CTN H', val: item.carton_height, type: 'number' },
        { id: '18', category: 'basicas', label: '18. CTN CBM', val: item.carton_cbm, type: 'number', dec: 4 },
        { id: '19', category: 'basicas', label: '19. TTL CBM', val: item.total_cbm, type: 'number', dec: 3 },
        { id: '20', category: 'basicas', label: '20. % CBM /TTL', val: item.cbm_percent, type: 'percent', highlight: true },
        { id: '21', category: 'basicas', label: '21. CTN N.W.', val: item.carton_net_weight, type: 'number' },
        { id: '22', category: 'basicas', label: '22. CTN G.W.', val: item.carton_gross_weight, type: 'number' },
        { id: '23', category: 'basicas', label: '23. UNIT N.W.', val: item.unit_net_weight, type: 'number' },
        { id: '24', category: 'basicas', label: '24. UNIT G.W.', val: item.unit_gross_weight, type: 'number' },
        { id: '25', category: 'basicas', label: '25. TTL N.W.', val: item.total_net_weight, type: 'number' },
        { id: '26', category: 'basicas', label: '26. TTL G.W.', val: item.total_gross_weight, type: 'number' },
        { id: '27', category: 'basicas', label: '27. % TTL N.W.', val: item.net_weight_percent, type: 'percent' },
        
        // Pagamento
        { id: '28', category: 'pagamento', label: '28. PYMT EXW', val: item.payment_exw, type: 'usd' },
        { id: '29', category: 'pagamento', label: '29. PYMT EST', val: item.payment_est, type: 'usd' },
        { id: '30', category: 'pagamento', label: '30. PYMT 100% USD', val: item.payment_100_usd, type: 'usd' },
        { id: '31', category: 'pagamento', label: '31. TTL PYMT', val: item.total_payment, type: 'brl', highlight: true },
        { id: '32', category: 'pagamento', label: '32. % PYMT', val: item.payment_percent, type: 'percent' },

        // Declaração de Importação
        { id: '33', category: 'di', label: '33. FREIGHT', val: item.freight_cost, type: 'brl' },
        { id: '34', category: 'di', label: '34. FREIGHT DI', val: item.freight_di, type: 'brl' },
        { id: '35', category: 'di', label: '35. Acréscimo (THC)', val: item.thc_cost, type: 'brl' },
        { id: '36', category: 'di', label: '36. INSURANCE', val: item.insurance_cost, type: 'brl' },
        { id: '37', category: 'di', label: '37. INSURANCE DI', val: item.insurance_di, type: 'brl' },
        { id: '38', category: 'di', label: '38. CUSTOM VALUE', val: item.customs_value, type: 'brl', highlight: true },
        { id: '39', category: 'di', label: '39. % CSTM VALUE', val: item.customs_value_percent, type: 'percent' },
        { id: '40', category: 'di', label: '40. % II', val: item.ii_tax_rate, type: 'percent' },
        { id: '41', category: 'di', label: '41. II', val: item.ii_value, type: 'brl' },
        { id: '42', category: 'di', label: '42. % IPI', val: item.ipi_tax_rate, type: 'percent' },
        { id: '43', category: 'di', label: '43. IPI', val: item.ipi_value, type: 'brl' },
        { id: '44', category: 'di', label: '44. % PIS', val: item.pis_tax_rate, type: 'percent' },
        { id: '45', category: 'di', label: '45. PIS', val: item.pis_value, type: 'brl' },
        { id: '46', category: 'di', label: '46. % COFINS', val: item.cofins_tax_rate, type: 'percent' },
        { id: '47', category: 'di', label: '47. COFINS', val: item.cofins_value, type: 'brl' },
        { id: '48', category: 'di', label: '48. SISCOMEX', val: item.siscomex_value, type: 'brl' },
        { id: '49', category: 'di', label: '49. DI TAXES', val: item.di_taxes_value, type: 'brl', highlight: true },

        // Nacionalização
        { id: '50', category: 'nacionalizacao', label: '50. BRAZIL MAN', val: item.handling_cost, type: 'brl' },
        { id: '51', category: 'nacionalizacao', label: '51. ENTER INVOICE', val: item.enter_invoice, type: 'brl' },
        { id: '52', category: 'nacionalizacao', label: '52. PRODUCTS VALUE', val: item.products_value_brl, type: 'brl' },
        { id: '53', category: 'nacionalizacao', label: '53. ICMS', val: item.icms_value, type: 'brl' },
        { id: '54', category: 'nacionalizacao', label: '54. % ENTER INVOICE', val: item.enter_invoice_percent, type: 'percent' },
        { id: '55', category: 'nacionalizacao', label: '55. COACHING', val: item.coaching_cost, type: 'brl' },
        { id: '56', category: 'nacionalizacao', label: '56. TTL IMPORT COST', val: item.total_import_cost, type: 'brl', highlight: true },

        // Custos Extras
        { id: '57', category: 'extras', label: '57. INLAND COST', val: item.inland_cost, type: 'brl' },
        { id: '58', category: 'extras', label: '58. FCA COST', val: item.fca_cost, type: 'brl' },
        { id: '59', category: 'extras', label: '59. EXTRA COST', val: item.extra_cost, type: 'brl' },
        { id: '60', category: 'extras', label: '60. TTL EXTRA COST', val: item.total_extra_cost, type: 'brl' },

        // Custo da Importação
        { id: '61', category: 'custo_importacao', label: '61. REAL TTL IMPORT COST', val: item.real_total_import_cost, type: 'brl' },
        { id: '62', category: 'custo_importacao', label: '62. FINAL TTL COST', val: item.final_total_cost, type: 'brl', highlight: true },

        // Pesquisa de Venda
        { id: '63', category: 'venda', label: '63. SALE PRICE', val: item.sale_price, type: 'brl' },
        { id: '64', category: 'venda', label: '64. OUR PRICE', val: item.our_price, type: 'brl' },
        { id: '65', category: 'venda', label: '65. ML LINK 1', val: item.ml_link_1, type: 'link' },
        { id: '66', category: 'venda', label: '66. ML LINK 2', val: item.ml_link_2, type: 'link' },
        { id: '67', category: 'venda', label: '67. ML LINK 3', val: item.ml_link_3, type: 'link' },
        { id: '68', category: 'venda', label: '68. ML PRICE (COMP.)', val: item.market_price_comp, type: 'brl' },
        { id: '69', category: 'venda', label: '69. UNIT COST IMPORT', val: item.unit_import_cost, type: 'brl' },

        // Custo de Venda & Marketplaces Dinâmicos (Colunas 73, 74, 75 da Planilha)
        { id: '70', category: 'venda', label: '70. DIFAL VENDA', val: item.difal_venda_cost, type: 'brl' },
        { id: '71', category: 'venda', label: '71. ICMS VENDA', val: item.icms_venda_cost, type: 'brl' },
        { id: '72', category: 'venda', label: '72. PIS/COFINS VENDA', val: item.pis_cofins_venda_cost, type: 'brl' },
        { 
            id: '73', 
            category: 'venda', 
            label: auditChannel === 'shopee' ? '73. C.SHOPEE (Comissão)' : `73. COMISSÃO (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.commission_cost : item.shopee_cost, 
            type: 'brl', 
            highlight: true 
        },
        { 
            id: '74', 
            category: 'venda', 
            label: auditChannel === 'shopee' ? '74. CUPOM SHOPEE (Cupom / Subsídio)' : `74. CUPOM / SUBSÍDIO (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.coupon_cost : item.shopee_coupon_cost, 
            type: 'brl' 
        },
        { 
            id: '75', 
            category: 'venda', 
            label: auditChannel === 'shopee' ? '75. OUTROS (Custo Fixo por Pedido)' : `75. OUTROS / CUSTO FIXO (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.fixed_cost : item.other_sales_cost, 
            type: 'brl' 
        },
        { 
            id: '76', 
            category: 'venda', 
            label: `76. UNIT COST FINAL (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.unit_final_cost : item.unit_final_cost, 
            type: 'brl', 
            highlight: true 
        },
        { 
            id: '77', 
            category: 'venda', 
            label: `77. MARKUP (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.markup : item.markup, 
            type: 'number', 
            dec: 2, 
            highlight: true 
        },
        { 
            id: '78', 
            category: 'venda', 
            label: `78. MC (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_contribution : item.margin_contribution, 
            type: 'brl' 
        },
        { 
            id: '79', 
            category: 'venda', 
            label: `79. % MC (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_contribution_percent : item.margin_contribution_percent, 
            type: 'percent' 
        },
        { id: '80', category: 'venda', label: '80. ICMS ACRE', val: item.icms_acre_cost, type: 'brl' },
        { id: '81', category: 'venda', label: '81. PIS/COFINS ACRE', val: item.pis_cofins_acre_cost, type: 'brl' },
        { 
            id: '82', 
            category: 'venda', 
            label: auditChannel === 'shopee' ? '82. PIS/COFINS Venda Shopee (Crédito Comissão)' : `82. PIS/COFINS Venda (${chName})`, 
            val: activeChannelMetric ? (activeChannelMetric.commission_cost * 0.0925) : item.pis_cofins_shopee_cost, 
            type: 'brl' 
        },
        { id: '83', category: 'venda', label: '83. Frete Interno (Crédito)', val: item.inland_freight_cost, type: 'brl' },

        // Viabilidade
        { id: '84', category: 'viabilidade', label: '84. IPI ACRE', val: item.ipi_acre_cost, type: 'brl' },
        { 
            id: '85', 
            category: 'viabilidade', 
            label: `85. MC NETO (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_net : item.margin_net, 
            type: 'brl', 
            highlight: true 
        },
        { 
            id: '86', 
            category: 'viabilidade', 
            label: `86. % MC NETO (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_net_percent : item.margin_net_percent, 
            type: 'percent', 
            highlight: true 
        },
        { id: '87', category: 'viabilidade', label: '87. DIFAL', val: item.difal_cost || item.difal_venda_cost, type: 'brl' },
        { 
            id: '88', 
            category: 'viabilidade', 
            label: `88. MC Sem Difal (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_no_difal : item.margin_no_difal, 
            type: 'brl' 
        },
        { 
            id: '89', 
            category: 'viabilidade', 
            label: `89. MC % com Difal (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_net_percent : item.margin_net_percent, 
            type: 'percent' 
        },
        { 
            id: '90', 
            category: 'viabilidade', 
            label: `90. MC % sem Difal 2 (${chName})`, 
            val: activeChannelMetric ? activeChannelMetric.margin_no_difal_percent : item.margin_no_difal_percent, 
            type: 'percent' 
        },

        // Simulação CBM (Planilha 2026)
        { id: '91', category: 'cbm', label: '91. % Enter Inv. CBM', val: item.enter_invoice_cbm_percent, type: 'percent' },
        { id: '92', category: 'cbm', label: '92. Custo Imp. Unit CBM', val: item.unit_import_cost_cbm, type: 'brl' },
        { id: '93', category: 'cbm', label: '93. Recup. Imp. CBM', val: item.recup_impostos_cbm, type: 'brl' },
        { id: '94', category: 'cbm', label: '94. MC % CBM Com Difal', val: item.mc_cbm_com_difal_percent, type: 'percent', highlight: true },
        { id: '95', category: 'cbm', label: '95. MC % CBM SEM DIFAL', val: activeChannelMetric?.mc_cbm_sem_difal_percent ?? item.mc_cbm_sem_difal_percent, type: 'percent', highlight: true },
        { id: '95b', category: 'cbm', label: '95b. MC % Sem Prejuízo', val: item.mc_sem_prejuizo_percent, type: 'percent', highlight: true },
    ];
    }, [item, auditChannel]);

    // Filter audit rows by search term and category
    const filteredAuditRows = useMemo(() => {
        return allAuditRows.filter(row => {
            if (auditCategory !== 'all' && row.category !== auditCategory) return false;
            if (auditSearch.trim()) {
                const q = auditSearch.toLowerCase().trim();
                const matchLabel = row.label.toLowerCase().includes(q);
                const matchVal = row.val !== undefined && row.val !== null ? String(row.val).toLowerCase().includes(q) : false;
                return matchLabel || matchVal;
            }
            return true;
        });
    }, [allAuditRows, auditCategory, auditSearch]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-card text-foreground border border-border shadow-2xl rounded-xl">
                
                {/* ── 1. Top Header Bar (Pareto 2.0 Standard) ── */}
                <div className="px-6 py-4 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                            {item.photo_url ? (
                                <img src={item.photo_url} alt={item.product_name} className="w-full h-full object-cover rounded-xl" />
                            ) : (
                                <Calculator className="w-5 h-5 text-primary" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <DialogTitle className="text-base font-semibold tracking-tight text-foreground font-display truncate">
                                    Memória de Cálculo Detalhada
                                </DialogTitle>
                                {item.ncm_code && (
                                    <TagBadge color="#64748b" className="font-mono text-[10px] font-semibold">
                                        NCM {item.ncm_code}
                                    </TagBadge>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                                <span className="font-semibold text-foreground">{item.product_name}</span>
                                {item.supplier && ` · Fornecedor: ${item.supplier}`}
                                {item.description && ` · ${item.description}`}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        <TagBadge color="#2563eb" className="gap-1 font-mono text-xs px-2.5 py-1">
                            <DollarSign className="w-3 h-3" />
                            <span>Câmbio: {formatBRL(exchangeRate)}</span>
                        </TagBadge>
                        <MarginBadge value={(item.margin_net_percent || 0) * 100} className="text-xs px-2.5 py-1 font-bold">
                            MC: {formatPercent(item.margin_net_percent)}
                        </MarginBadge>
                    </div>
                </div>

                {/* ── 2. Modal Body with Scroll ── */}
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                    
                    {/* ── Top Executive KPI Summary Grid (4 Cards - Padrão Pareto 2.0/3.0) ── */}
                    <KpiGrid cols={4} className="mb-0">
                        {/* KPI 1: Custo Unitário Final */}
                        <KpiCard
                            title="Custo Unit. Final (CIF)"
                            value={formatBRL(item.unit_final_cost)}
                            subtitle={`FOB: ${formatUSD(item.unit_fob)} · EXW: ${formatUSD(item.unit_exw)}`}
                            badge={<TagBadge color="#64748b">CIF</TagBadge>}
                        />

                        {/* KPI 2: Preço & Markup */}
                        <KpiCard
                            title="Preço de Venda"
                            value={formatBRL(item.sale_price || item.our_price)}
                            subtitle={`Markup: ${(item.markup || 0).toFixed(2)}x`}
                            badge={<TagBadge color="#2563eb">{(item.markup || 0).toFixed(2)}x</TagBadge>}
                        />

                        {/* KPI 3: Margem Líquida (MC Neto) */}
                        <KpiCard
                            title="Margem Líquida (MC Neto)"
                            value={<span className="text-emerald-600 dark:text-emerald-400">{formatBRL(item.margin_net)}</span>}
                            subtitle={`${formatPercent(item.margin_net_percent)} · s/ Difal: ${formatPercent(item.margin_no_difal_percent)}`}
                            badge={<MarginBadge value={(item.margin_net_percent || 0) * 100} decimals={2} />}
                        />

                        {/* KPI 4: Lote & Ocupação */}
                        <KpiCard
                            title="Lote & Ocupação"
                            value={
                                <>
                                    {formatNumber(item.quantity, 0)}{" "}
                                    <span className="text-xs font-normal text-muted-foreground">un</span>
                                </>
                            }
                            subtitle={`${formatNumber(item.carton_quantity, 0)} ctn · ${formatNumber(item.total_cbm, 2)} m³ (${formatPercent(item.cbm_percent)})`}
                            badge={<TagBadge color="#d97706">{formatPercent(item.cbm_percent)}</TagBadge>}
                        />
                    </KpiGrid>

                    {/* ── 3. Tabs Navigation ── */}
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
                        <TabsList variant="pills" className="grid grid-cols-2 sm:grid-cols-4 w-full h-9 bg-muted/40 p-1 rounded-lg border border-border/80 overflow-hidden">
                            <TabsTrigger value="marketplaces" className="text-xs font-medium gap-1.5 cursor-pointer">
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>Marketplaces</span>
                            </TabsTrigger>
                            <TabsTrigger value="impostos" className="text-xs font-medium gap-1.5 cursor-pointer">
                                <Landmark className="w-3.5 h-3.5" />
                                <span>Impostos & DI</span>
                            </TabsTrigger>
                            <TabsTrigger value="logistica" className="text-xs font-medium gap-1.5 cursor-pointer">
                                <Truck className="w-3.5 h-3.5" />
                                <span>Embalagem & CBM</span>
                            </TabsTrigger>
                            <TabsTrigger value="auditoria" className="text-xs font-medium gap-1.5 cursor-pointer">
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                <span>Auditoria (95 Linhas)</span>
                            </TabsTrigger>
                        </TabsList>

                        {/* ── TAB 1: MARKETPLACES & CANAIS ── */}
                        <TabsContent value="marketplaces" className="space-y-4 outline-none">
                            {item.channel_metrics && Object.keys(item.channel_metrics).length > 0 ? (
                                <div className="border border-border rounded-xl bg-card overflow-hidden">
                                    <div className="px-4 py-3 bg-muted/20 border-b border-border flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <ShoppingBag className="w-4 h-4 text-primary" />
                                            <div>
                                                <h4 className="text-xs font-semibold text-foreground font-display">
                                                    Simulação Comparativa por Canal
                                                </h4>
                                                <p className="text-[11px] text-muted-foreground">
                                                    Performance unitária considerando frete de plataforma, comissões e impostos de venda
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <Table className="w-full text-xs text-left border-collapse font-sans">
                                            <TableHeader>
                                                <TableRow className="border-b border-border text-muted-foreground font-semibold bg-muted/10 text-[11px] font-mono">
                                                    <TableHead className="py-2.5 px-3.5">Canal</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-center">Share</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right">Comissão</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right">Cupom/Subsídio</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right">Frete Canal</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right">Custo Fixo</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right">Total Canal</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right font-bold text-foreground">Custo Final</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-right">Markup</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-center font-bold text-emerald-600 dark:text-emerald-400">MC % com Difal</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-center font-bold text-teal-600 dark:text-teal-400">MC % sem Difal 2</TableHead>
                                                    <TableHead className="py-2.5 px-2 text-center font-bold text-sky-600 dark:text-sky-400">MC % CBM SEM DIFAL</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody className="divide-y divide-border/60 font-mono text-xs">
                                                {['ponderado', 'shopee', 'mercado_livre', 'amazon', 'magalu', 'site'].map(ckey => {
                                                    const m = item.channel_metrics?.[ckey];
                                                    if (!m) return null;
                                                    const isPonderado = ckey === 'ponderado';
                                                    return (
                                                        <TableRow
                                                            key={ckey}
                                                            className={cn(
                                                                "transition-colors",
                                                                isPonderado
                                                                    ? "bg-primary/5 font-semibold text-foreground border-y border-primary/20"
                                                                    : "hover:bg-muted/30"
                                                            )}
                                                        >
                                                            <TableCell className="py-2.5 px-3.5 flex items-center gap-2 font-sans">
                                                                <span className={cn(
                                                                    "w-2 h-2 rounded-full",
                                                                    ckey === 'ponderado' ? "bg-primary" :
                                                                    ckey === 'shopee' ? "bg-orange-500" :
                                                                    ckey === 'mercado_livre' ? "bg-amber-400" :
                                                                    ckey === 'amazon' ? "bg-sky-500" :
                                                                    ckey === 'magalu' ? "bg-blue-600" : "bg-emerald-600"
                                                                )} />
                                                                <span className={cn(isPonderado && "font-bold")}>{m.channel_name}</span>
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-center text-muted-foreground">
                                                                {isPonderado ? 'Mix Geral' : `${(m.share * 100).toFixed(0)}%`}
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right text-muted-foreground">
                                                                {formatBRL(m.commission_cost)} <span className="text-[10px] text-muted-foreground/60">({formatPercent(m.commission_rate)})</span>
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right text-muted-foreground">
                                                                {formatBRL(m.coupon_cost)} <span className="text-[10px] text-muted-foreground/60">({formatPercent(m.coupon_rate)})</span>
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right text-muted-foreground">
                                                                {formatBRL(m.freight_cost)}
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right text-muted-foreground">
                                                                {formatBRL(m.fixed_cost)}
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right font-medium text-foreground">
                                                                {formatBRL(m.total_channel_cost)}
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right font-bold text-foreground">
                                                                {formatBRL(m.unit_final_cost)}
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-right text-muted-foreground">
                                                                {formatNumber(m.markup, 2)}x
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-center">
                                                                <span className={cn(
                                                                    "px-2 py-0.5 rounded text-[11px] font-bold inline-block",
                                                                    m.margin_net_percent >= 0.20 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" :
                                                                    m.margin_net_percent >= 0.10 ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                                                )}>
                                                                    {formatPercent(m.margin_net_percent)}
                                                                </span>
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-center font-semibold text-teal-600 dark:text-teal-400">
                                                                {formatPercent(m.margin_no_difal_percent)}
                                                            </TableCell>
                                                            <TableCell className="py-2.5 px-2 text-center font-semibold text-sky-600 dark:text-sky-400">
                                                                {formatPercent(m.mc_cbm_sem_difal_percent ?? item.mc_cbm_sem_difal_percent)}
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                })}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </div>
                            ) : (
                                <div className="border border-dashed border-border rounded-xl p-8 text-center text-muted-foreground text-xs">
                                    Simulação de canais não disponível para este item.
                                </div>
                            )}

                            {/* Market Links and Competitor Pricing */}
                            <div className="card-surface-elevated bg-muted/10 border border-border/80 rounded-xl p-4 space-y-3">
                                <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                    <span className="text-xs font-semibold text-foreground font-display flex items-center gap-1.5">
                                        <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                                        Pesquisa de Mercado & Benchmark Concorrencial
                                    </span>
                                    {item.market_price_comp ? (
                                        <span className="text-xs font-mono text-muted-foreground">
                                            Preço Médio Concorrente: <strong className="text-foreground">{formatBRL(item.market_price_comp)}</strong>
                                        </span>
                                    ) : null}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {[
                                        { label: 'Mercado Livre Link 1', url: item.ml_link_1 },
                                        { label: 'Mercado Livre Link 2', url: item.ml_link_2 },
                                        { label: 'Mercado Livre Link 3', url: item.ml_link_3 },
                                    ].map((link, idx) => (
                                        link.url ? (
                                            <a
                                                key={idx}
                                                href={link.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-card border border-border hover:bg-muted text-foreground transition-colors"
                                            >
                                                <span>{link.label}</span>
                                                <ArrowUpRight className="w-3 h-3 text-muted-foreground" />
                                            </a>
                                        ) : null
                                    ))}
                                    {!item.ml_link_1 && !item.ml_link_2 && !item.ml_link_3 && (
                                        <span className="text-xs text-muted-foreground">Nenhum link de benchmark cadastrado.</span>
                                    )}
                                </div>
                            </div>
                        </TabsContent>

                        {/* ── TAB 2: IMPOSTOS & DI ── */}
                        <TabsContent value="impostos" className="space-y-4 outline-none">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                
                                {/* Card A: Tributos Federais & SISCOMEX */}
                                <div className="card-surface-elevated bg-card border border-border rounded-xl p-4 space-y-3">
                                    <div className="flex items-center justify-between border-b border-border pb-2">
                                        <span className="text-xs font-semibold text-foreground font-display flex items-center gap-1.5">
                                            <Landmark className="w-3.5 h-3.5 text-rose-500" />
                                            Tributos Federais (DI)
                                        </span>
                                        <TagBadge color="#e11d48">DI</TagBadge>
                                    </div>
                                    <div className="space-y-2 text-xs font-mono">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">II ({formatPercent(item.ii_tax_rate)}):</span>
                                            <span className="text-foreground">{formatBRL(item.ii_value)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">IPI ({formatPercent(item.ipi_tax_rate)}):</span>
                                            <span className="text-foreground">{formatBRL(item.ipi_value)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">PIS ({formatPercent(item.pis_tax_rate)}):</span>
                                            <span className="text-foreground">{formatBRL(item.pis_value)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">COFINS ({formatPercent(item.cofins_tax_rate)}):</span>
                                            <span className="text-foreground">{formatBRL(item.cofins_value)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Taxa SISCOMEX:</span>
                                            <span className="text-foreground">{formatBRL(item.siscomex_value)}</span>
                                        </div>
                                        <div className="border-t border-border/60 pt-2 flex justify-between font-bold">
                                            <span className="text-foreground font-sans">Total Impostos DI:</span>
                                            <span className="text-rose-600 dark:text-rose-400">{formatBRL(item.di_taxes_value)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Card B: Base Aduaneira & Logística Internacional */}
                                <div className="card-surface-elevated bg-card border border-border rounded-xl p-4 space-y-3">
                                    <div className="flex items-center justify-between border-b border-border pb-2">
                                        <span className="text-xs font-semibold text-foreground font-display flex items-center gap-1.5">
                                            <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                                            Base Aduaneira & Frete
                                        </span>
                                        <TagBadge color="#2563eb">CIF</TagBadge>
                                    </div>
                                    <div className="space-y-2 text-xs font-mono">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">FOB Total:</span>
                                            <span className="text-foreground">{formatUSD(item.total_fob)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Frete Internacional:</span>
                                            <span className="text-foreground">{formatBRL(item.freight_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Frete DI:</span>
                                            <span className="text-foreground">{formatBRL(item.freight_di)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Seguro Internacional:</span>
                                            <span className="text-foreground">{formatBRL(item.insurance_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Acréscimo THC:</span>
                                            <span className="text-foreground">{formatBRL(item.thc_cost)}</span>
                                        </div>
                                        <div className="border-t border-border/60 pt-2 flex justify-between font-bold">
                                            <span className="text-foreground font-sans">Valor Aduaneiro:</span>
                                            <span className="text-blue-600 dark:text-blue-400">{formatBRL(item.customs_value)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Card C: Nacionalização & Custos Locais */}
                                <div className="card-surface-elevated bg-card border border-border rounded-xl p-4 space-y-3">
                                    <div className="flex items-center justify-between border-b border-border pb-2">
                                        <span className="text-xs font-semibold text-foreground font-display flex items-center gap-1.5">
                                            <Layers className="w-3.5 h-3.5 text-amber-500" />
                                            Nacionalização & Handling
                                        </span>
                                        <TagBadge color="#d97706">Local</TagBadge>
                                    </div>
                                    <div className="space-y-2 text-xs font-mono">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">ICMS Importação:</span>
                                            <span className="text-foreground">{formatBRL(item.icms_value)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Enter Invoice:</span>
                                            <span className="text-foreground">{formatBRL(item.enter_invoice)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Handling (Brazil Man):</span>
                                            <span className="text-foreground">{formatBRL(item.handling_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Assessoria / Coaching:</span>
                                            <span className="text-foreground">{formatBRL(item.coaching_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Custos Extras (Inland/FCA):</span>
                                            <span className="text-foreground">{formatBRL(item.total_extra_cost)}</span>
                                        </div>
                                        <div className="border-t border-border/60 pt-2 flex justify-between font-bold">
                                            <span className="text-foreground font-sans">Total Custo Importação:</span>
                                            <span className="text-amber-600 dark:text-amber-400">{formatBRL(item.total_import_cost)}</span>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </TabsContent>

                        {/* ── TAB 3: EMBALAGEM & CBM ── */}
                        <TabsContent value="logistica" className="space-y-4 outline-none">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                
                                {/* Box Specs */}
                                <div className="card-surface-elevated bg-card border border-border rounded-xl p-4 space-y-3">
                                    <div className="flex items-center gap-2 border-b border-border pb-2">
                                        <Box className="w-3.5 h-3.5 text-muted-foreground" />
                                        <h4 className="text-xs font-semibold text-foreground font-display">
                                            Master Carton & Cubagem
                                        </h4>
                                    </div>
                                    <div className="space-y-2 text-xs font-mono">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Dimensões da Caixa (L x W x H):</span>
                                            <span className="font-semibold text-foreground">{item.carton_length} × {item.carton_width} × {item.carton_height} cm</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Volume por Caixa (CBM):</span>
                                            <span className="text-foreground">{formatNumber(item.carton_cbm, 4)} m³</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Quantidade por Caixa:</span>
                                            <span className="text-foreground">{item.quantity_per_carton} un/caixa</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Total de Caixas (CTN):</span>
                                            <span className="font-semibold text-foreground">{item.carton_quantity} caixas</span>
                                        </div>
                                        <div className="border-t border-border/60 pt-2 flex justify-between font-bold">
                                            <span className="text-foreground font-sans">Volume Total (CBM):</span>
                                            <span className="text-primary">{formatNumber(item.total_cbm, 3)} m³ ({formatPercent(item.cbm_percent)})</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Weight Specs */}
                                <div className="card-surface-elevated bg-card border border-border rounded-xl p-4 space-y-3">
                                    <div className="flex items-center gap-2 border-b border-border pb-2">
                                        <Scale className="w-3.5 h-3.5 text-muted-foreground" />
                                        <h4 className="text-xs font-semibold text-foreground font-display">
                                            Balança & Pesos
                                        </h4>
                                    </div>
                                    <div className="space-y-2 text-xs font-mono">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Peso Líquido Unitário:</span>
                                            <span className="text-foreground">{formatNumber(item.unit_net_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Peso Bruto Unitário:</span>
                                            <span className="text-foreground">{formatNumber(item.unit_gross_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Peso Líquido Caixa:</span>
                                            <span className="text-foreground">{formatNumber(item.carton_net_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground font-sans">Peso Bruto Caixa:</span>
                                            <span className="text-foreground">{formatNumber(item.carton_gross_weight, 2)} kg</span>
                                        </div>
                                        <div className="border-t border-border/60 pt-2 flex justify-between font-bold">
                                            <span className="text-foreground font-sans">Peso Bruto Total (G.W.):</span>
                                            <span className="text-foreground">{formatNumber(item.total_gross_weight, 1)} kg</span>
                                        </div>
                                    </div>
                                </div>

                            </div>

                            {/* CBM 2026 Simulation Card */}
                            <div className="card-surface-elevated bg-muted/10 border border-border/80 rounded-xl p-4 space-y-3">
                                <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                    <span className="text-xs font-semibold text-foreground font-display flex items-center gap-1.5">
                                        <Calculator className="w-3.5 h-3.5 text-muted-foreground" />
                                        Simulação Analítica CBM (Planilha 2026)
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs font-mono">
                                    <div className="bg-card p-2.5 rounded-lg border border-border space-y-0.5">
                                        <span className="text-[10px] text-muted-foreground font-sans block">% Enter Inv. CBM</span>
                                        <span className="font-bold text-foreground">{formatPercent(item.enter_invoice_cbm_percent)}</span>
                                    </div>
                                    <div className="bg-card p-2.5 rounded-lg border border-border space-y-0.5">
                                        <span className="text-[10px] text-muted-foreground font-sans block">Custo Imp. Unit CBM</span>
                                        <span className="font-bold text-foreground">{formatBRL(item.unit_import_cost_cbm)}</span>
                                    </div>
                                    <div className="bg-card p-2.5 rounded-lg border border-border space-y-0.5">
                                        <span className="text-[10px] text-muted-foreground font-sans block">Recup. Imp. CBM</span>
                                        <span className="font-bold text-foreground">{formatBRL(item.recup_impostos_cbm)}</span>
                                    </div>
                                    <div className="bg-card p-2.5 rounded-lg border border-border space-y-0.5">
                                        <span className="text-[10px] text-muted-foreground font-sans block">MC % CBM c/ Difal</span>
                                        <span className="font-bold text-emerald-600">{formatPercent(item.mc_cbm_com_difal_percent)}</span>
                                    </div>
                                    <div className="bg-card p-2.5 rounded-lg border border-border space-y-0.5">
                                        <span className="text-[10px] text-muted-foreground font-sans block">MC % CBM s/ Difal</span>
                                        <span className="font-bold text-teal-600">{formatPercent(item.mc_cbm_sem_difal_percent)}</span>
                                    </div>
                                    <div className="bg-card p-2.5 rounded-lg border border-border space-y-0.5">
                                        <span className="text-[10px] text-muted-foreground font-sans block">MC % Sem Prejuízo</span>
                                        <span className="font-bold text-primary">{formatPercent(item.mc_sem_prejuizo_percent)}</span>
                                    </div>
                                </div>
                            </div>
                        </TabsContent>

                        {/* ── TAB 4: AUDITORIA COMPLETA (95 LINHAS) ── */}
                        <TabsContent value="auditoria" className="space-y-3 outline-none">
                            {/* Marketplace Channel Selector for Audit */}
                            <div className="card-surface-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 bg-muted/20 border border-border/80 px-3.5 py-2 rounded-xl text-xs">
                                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 font-sans">
                                    <ShoppingBag className="w-3.5 h-3.5 text-primary" />
                                    Canal Ativo na Auditoria:
                                </span>
                                <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-0.5 sm:pb-0">
                                    {[
                                        { id: 'shopee', label: 'Shopee (Novos Produtos)' },
                                        { id: 'ponderado', label: 'Mix Ponderado' },
                                        { id: 'mercado_livre', label: 'Mercado Livre' },
                                        { id: 'amazon', label: 'Amazon' },
                                        { id: 'magalu', label: 'Magalu' },
                                        { id: 'site', label: 'Site Próprio' }
                                    ].map(c => (
                                        <BareButton
                                            key={c.id}
                                            type="button"
                                            onClick={() => setAuditChannel(c.id as any)}
                                            className={cn(
                                                "px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap",
                                                auditChannel === c.id
                                                    ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                                    : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            {c.label}
                                        </BareButton>
                                    ))}
                                </div>
                            </div>

                            {/* Filter and Search Bar */}
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pb-1">
                                <div className="relative w-full sm:w-72">
                                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        placeholder="Buscar por linha ou valor..."
                                        value={auditSearch}
                                        onChange={(e) => setAuditSearch(e.target.value)}
                                        className="h-8 pl-8.5 text-xs bg-background border-border rounded-lg"
                                    />
                                </div>
                                <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                                    {[
                                        { id: 'all', label: 'Todos' },
                                        { id: 'basicas', label: 'Básicas' },
                                        { id: 'di', label: 'DI' },
                                        { id: 'nacionalizacao', label: 'Nacionalização' },
                                        { id: 'venda', label: 'Venda' },
                                        { id: 'viabilidade', label: 'Viabilidade' },
                                        { id: 'cbm', label: 'CBM' }
                                    ].map(cat => (
                                        <BareButton
                                            key={cat.id}
                                            type="button"
                                            onClick={() => setAuditCategory(cat.id)}
                                            className={cn(
                                                "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer",
                                                auditCategory === cat.id
                                                    ? "bg-foreground text-background font-semibold"
                                                    : "bg-muted/40 hover:bg-muted text-muted-foreground"
                                            )}
                                        >
                                            {cat.label}
                                        </BareButton>
                                    ))}
                                </div>
                            </div>

                            {/* Full Table */}
                            <div className="border border-border rounded-xl bg-card overflow-hidden">
                                <div className="max-h-[380px] overflow-y-auto">
                                    <Table className="w-full text-left border-collapse text-xs">
                                        <TableHeader className="sticky top-0 bg-muted border-b border-border text-muted-foreground font-mono text-[11px] z-10">
                                            <TableRow>
                                                <TableHead className="py-2 px-3.5 w-12 text-center">#</TableHead>
                                                <TableHead className="py-2 px-3">Identificação do Campo</TableHead>
                                                <TableHead className="py-2 px-3 w-28 text-center">Tipo</TableHead>
                                                <TableHead className="py-2 px-4 text-right">Valor Registrado</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody className="divide-y divide-border/50 font-mono text-xs">
                                            {filteredAuditRows.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground font-sans text-xs">
                                                        Nenhuma linha encontrada para o filtro.
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                filteredAuditRows.map(row => {
                                                    let displayVal: React.ReactNode = row.val !== undefined && row.val !== null ? String(row.val) : '—';
                                                    if (row.type === 'usd') displayVal = formatUSD(row.val);
                                                    if (row.type === 'brl') displayVal = formatBRL(row.val);
                                                    if (row.type === 'percent') displayVal = formatPercent(row.val);
                                                    if (row.type === 'number') displayVal = formatNumber(row.val, row.dec ?? 2);
                                                    if (row.type === 'link' && row.val) {
                                                        const hrefStr = String(row.val);
                                                        displayVal = (
                                                            <a href={hrefStr} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                                                                <span className="truncate max-w-[200px]">{hrefStr}</span>
                                                                <ExternalLink className="w-3 h-3 shrink-0" />
                                                            </a>
                                                        );
                                                    }

                                                    return (
                                                        <TableRow
                                                            key={row.id}
                                                            className={cn(
                                                                "transition-colors hover:bg-muted/30",
                                                                row.highlight && "bg-primary/5 font-semibold text-foreground",
                                                                row.type === 'editable' && "bg-amber-50/40 dark:bg-amber-950/20"
                                                            )}
                                                        >
                                                            <TableCell className="py-2 px-3.5 text-center text-muted-foreground text-[10px]">
                                                                {row.id}
                                                            </TableCell>
                                                            <TableCell className="py-2 px-3 font-sans font-medium text-foreground">
                                                                {row.label}
                                                            </TableCell>
                                                            <TableCell className="py-2 px-3 text-center">
                                                                {row.type === 'editable' ? (
                                                                    <Badge variant="warning" size="xs" className="uppercase">
                                                                        Editável
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge variant="secondary" size="xs" className="uppercase">
                                                                        {row.type}
                                                                    </Badge>
                                                                )}
                                                            </TableCell>
                                                            <TableCell className="py-2 px-4 text-right font-bold text-foreground">
                                                                {displayVal}
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                })
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        </TabsContent>
                    </Tabs>

                </div>

                {/* ── 4. Footer Bar ── */}
                <div className="px-6 py-3 bg-muted/20 border-t border-border flex items-center justify-between shrink-0">
                    <div className="text-xs text-muted-foreground font-mono">
                        Item ID #{item.id} · Container #{item.order_id || item.operation_id || 'N/A'}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        className="h-8 px-4 text-xs font-medium bg-card border-border hover:bg-muted text-foreground rounded-lg cursor-pointer"
                    >
                        Fechar
                    </Button>
                </div>

            </DialogContent>
        </Dialog>
    );
}
