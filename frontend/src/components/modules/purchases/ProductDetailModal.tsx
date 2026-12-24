'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import React, { useState, useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { PurchaseItem } from "@/api/purchase";
import { BareButton, Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
    ShoppingBag,
    Box,
    DollarSign,
    Truck,
    Scale,
    FileSpreadsheet,
    Landmark,
    ShieldCheck,
    Search,
    ExternalLink,
    Layers,
    Calculator,
    ArrowUpRight,
} from "lucide-react";
import styles from './ProductDetailModal.module.css';

const USD_FORMATTER = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const PERCENT_FORMATTER = new Intl.NumberFormat('pt-BR', {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const NUMBER_FORMATTERS = new Map<number, Intl.NumberFormat>();

function formatUSD(val: number | string | undefined | null) {
    return USD_FORMATTER.format(Number(val) || 0);
}
function formatBRL(val: number | string | undefined | null) {
    return BRL_FORMATTER.format(Number(val) || 0);
}
function formatPercent(val: number | string | undefined | null) {
    return PERCENT_FORMATTER.format(Number(val) || 0);
}
function formatNumber(val: number | string | undefined | null, dec: number = 2) {
    let formatter = NUMBER_FORMATTERS.get(dec);
    if (!formatter) {
        formatter = new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: dec,
            maximumFractionDigits: dec,
        });
        NUMBER_FORMATTERS.set(dec, formatter);
    }
    return formatter.format(Number(val) || 0);
}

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

function ProductDetailContent({ item, exchangeRate, open, onOpenChange }: Omit<ProductDetailModalProps, 'item'> & { item: PurchaseItem }) {

    const [activeTab, setActiveTab] = useState('marketplaces');
    const [auditSearch, setAuditSearch] = useState('');
    const [auditCategory, setAuditCategory] = useState('all');
    const [auditChannel, setAuditChannel] = useState<'shopee' | 'ponderado' | 'mercado_livre' | 'amazon' | 'magalu' | 'site'>('shopee');

    // Tons semânticos Aurora: verde somente para valores positivos, vermelho para negativos.
    const numericTone = (value: number | string | undefined | null) => Number(value) || 0;
    const textTone = (value: number | string | undefined | null) => {
        const n = numericTone(value);
        return n > 0 ? styles.tonePositive : n < 0 ? styles.toneNegative : styles.toneNeutral;
    };
    const badgeTone = (value: number | string | undefined | null) => {
        const n = numericTone(value);
        return n > 0 ? styles.badgePositive : n < 0 ? styles.badgeNegative : styles.badgeNeutral;
    };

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
            <DialogContent
                showCloseButton={false}
                overlayClassName="bg-[#1c1828]/35 backdrop-blur-[4px] dark:bg-black/55"
                className={cn(
                    styles.modal,
                    "sm:max-w-5xl max-h-[92vh] sm:max-h-[92vh] flex flex-col gap-0 overflow-hidden rounded-[18px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-0 text-[var(--aurora-ink)] shadow-2xl shadow-black/10 outline-none"
                )}
            >
                <DialogDescription className="sr-only">
                    Memória de cálculo detalhada do item {item.product_name}.
                </DialogDescription>

                {/* ── 1. Cabeçalho ── */}
                <div className={cn(styles.header, "shrink-0")}>
                    <div className="px-5 py-4 sm:px-6 sm:py-5">
                        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
                            <div className="flex min-w-0 items-start gap-3.5">
                                <div className={styles.iconCapsule}>
                                    {item.photo_url ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={item.photo_url} alt={item.product_name} className="h-full w-full object-cover" />
                                    ) : (
                                        <Calculator size={22} strokeWidth={1.8} />
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <DialogTitle className="font-display text-base font-semibold leading-snug tracking-tight text-[var(--aurora-ink)]">
                                            Memória de Cálculo Detalhada
                                        </DialogTitle>
                                        {item.ncm_code && (
                                            <span className={cn(
                                                styles.badge,
                                                styles.badgeMono,
                                                styles.badgeNeutral,
                                                "border-[var(--aurora-line)] bg-[var(--aurora-neutral)] text-[var(--aurora-muted)]"
                                            )}>
                                                NCM {item.ncm_code}
                                            </span>
                                        )}
                                    </div>
                                    <p className="mt-1 truncate text-xs text-[var(--aurora-muted)]">
                                        <span className="font-semibold text-[var(--aurora-ink)]">{item.product_name}</span>
                                        {item.supplier && ` · Fornecedor: ${item.supplier}`}
                                        {item.description && ` · ${item.description}`}
                                    </p>
                                </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                                <span className={cn(styles.badge, styles.badgeMono, "px-2.5")}>
                                    <DollarSign size={12} />
                                    <span>Câmbio: {formatBRL(exchangeRate)}</span>
                                </span>
                                <span className={cn(styles.badge, styles.badgeMono, badgeTone(item.margin_net_percent), "px-2.5")}>
                                    MC: {formatPercent(item.margin_net_percent)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── 2. Corpo com rolagem ── */}
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">

                    {/* ── Faixa executiva de KPIs ── */}
                    <div className={styles.kpiPanel}>
                        {/* KPI 1: Custo Unitário Final */}
                        <div className={styles.kpiCell}>
                            <div className="flex items-center justify-between gap-2">
                                <span className={styles.kpiLabel}>Custo Unit. Final (CIF)</span>
                                <span className={cn(styles.badge, styles.badgeMono, styles.badgeNeutral)}>CIF</span>
                            </div>
                            <span className={styles.kpiValue}>{formatBRL(item.unit_final_cost)}</span>
                            <span className={styles.kpiHint}>
                                FOB: {formatUSD(item.unit_fob)} · EXW: {formatUSD(item.unit_exw)}
                            </span>
                        </div>

                        {/* KPI 2: Preço & Markup */}
                        <div className={styles.kpiCell}>
                            <div className="flex items-center justify-between gap-2">
                                <span className={styles.kpiLabel}>Preço de Venda</span>
                                <span className={cn(styles.badge, styles.badgeMono, styles.badgeAccent)}>
                                    {(item.markup || 0).toFixed(2)}x
                                </span>
                            </div>
                            <span className={styles.kpiValue}>{formatBRL(item.sale_price || item.our_price)}</span>
                            <span className={styles.kpiHint}>
                                Markup: {(item.markup || 0).toFixed(2)}x
                            </span>
                        </div>

                        {/* KPI 3: Margem Líquida (MC Neto) */}
                        <div className={styles.kpiCell}>
                            <div className="flex items-center justify-between gap-2">
                                <span className={styles.kpiLabel}>Margem Líquida (MC Neto)</span>
                                <span className={cn(styles.badge, styles.badgeMono, badgeTone(item.margin_net_percent))}>
                                    {formatPercent(item.margin_net_percent)}
                                </span>
                            </div>
                            <span className={cn(styles.kpiValue, textTone(item.margin_net))}>
                                {formatBRL(item.margin_net)}
                            </span>
                            <span className={styles.kpiHint}>
                                {formatPercent(item.margin_net_percent)} · s/ Difal: {formatPercent(item.margin_no_difal_percent)}
                            </span>
                        </div>

                        {/* KPI 4: Lote & Ocupação */}
                        <div className={styles.kpiCell}>
                            <div className="flex items-center justify-between gap-2">
                                <span className={styles.kpiLabel}>Lote &amp; Ocupação</span>
                                <span className={cn(styles.badge, styles.badgeMono, styles.badgeNeutral)}>
                                    {formatPercent(item.cbm_percent)}
                                </span>
                            </div>
                            <span className={styles.kpiValue}>
                                {formatNumber(item.quantity, 0)}
                                <span className="ml-1 text-xs font-normal text-[var(--aurora-muted)]">un</span>
                            </span>
                            <span className={styles.kpiHint}>
                                {formatNumber(item.carton_quantity, 0)} ctn · {formatNumber(item.total_cbm, 2)} m³ ({formatPercent(item.cbm_percent)})
                            </span>
                        </div>
                    </div>

                    {/* ── 3. Abas ── */}
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full gap-0">
                        <div className={styles.tabs} role="tablist" aria-label="Seções da memória de cálculo">
                            {[
                                { id: 'marketplaces', label: 'Marketplaces', icon: ShoppingBag },
                                { id: 'impostos', label: 'Impostos & DI', icon: Landmark },
                                { id: 'logistica', label: 'Embalagem & CBM', icon: Truck },
                                { id: 'auditoria', label: 'Auditoria (95 Linhas)', icon: FileSpreadsheet },
                            ].map(tab => {
                                const isActive = activeTab === tab.id;
                                const Icon = tab.icon;
                                return (
                                    <BareButton
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        id={`product-tab-${tab.id}`}
                                        aria-selected={isActive}
                                        aria-controls={`product-tabpanel-${tab.id}`}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={cn(styles.tab, isActive && styles.tabActive)}
                                    >
                                        <Icon size={14} />
                                        <span>{tab.label}</span>
                                    </BareButton>
                                );
                            })}
                        </div>

                        {/* ── TAB 1: MARKETPLACES & CANAIS ── */}
                        <TabsContent
                            value="marketplaces"
                            id="product-tabpanel-marketplaces"
                            aria-labelledby="product-tab-marketplaces"
                            className={cn(styles.tabPanel, "mt-4 space-y-4 outline-none")}
                        >
                            {item.channel_metrics && Object.keys(item.channel_metrics).length > 0 ? (
                                <div className={cn(styles.panel, "overflow-hidden")}>
                                    <div className="flex items-center gap-2.5 border-b border-[var(--aurora-line)] px-4 py-3.5">
                                        <span className={styles.sectionIcon}>
                                            <ShoppingBag size={13} />
                                        </span>
                                        <div>
                                            <h4 className="font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                                Simulação Comparativa por Canal
                                            </h4>
                                            <p className="mt-0.5 text-[11px] text-[var(--aurora-muted)]">
                                                Performance unitária considerando frete de plataforma, comissões e impostos de venda
                                            </p>
                                        </div>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <Table className="w-full border-collapse text-left font-sans text-xs">
                                            <TableHeader className={styles.tableHead}>
                                                <TableRow className={styles.headerRow}>
                                                    <TableHead className={cn(styles.textMuted, "px-3.5 py-2.5 text-[11px] font-medium")}>Canal</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-center text-[11px] font-medium")}>Share</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-right text-[11px] font-medium")}>Comissão</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-right text-[11px] font-medium")}>Cupom/Subsídio</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-right text-[11px] font-medium")}>Frete Canal</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-right text-[11px] font-medium")}>Custo Fixo</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-right text-[11px] font-medium")}>Total Canal</TableHead>
                                                    <TableHead className={cn(styles.textInk, "px-2 py-2.5 text-right text-[11px] font-semibold")}>Custo Final</TableHead>
                                                    <TableHead className={cn(styles.textMuted, "px-2 py-2.5 text-right text-[11px] font-medium")}>Markup</TableHead>
                                                    <TableHead className={cn(styles.textInk, "px-2 py-2.5 text-center text-[11px] font-semibold")}>MC % com Difal</TableHead>
                                                    <TableHead className={cn(styles.textInk, "px-2 py-2.5 text-center text-[11px] font-semibold")}>MC % sem Difal 2</TableHead>
                                                    <TableHead className={cn(styles.textInk, "px-2 py-2.5 text-center text-[11px] font-semibold")}>MC % CBM SEM DIFAL</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody className="font-mono text-xs tabular-nums">
                                                {['ponderado', 'shopee', 'mercado_livre', 'amazon', 'magalu', 'site'].map(ckey => {
                                                    const m = item.channel_metrics?.[ckey];
                                                    if (!m) return null;
                                                    const isPonderado = ckey === 'ponderado';
                                                    return (
                                                        <TableRow
                                                            key={ckey}
                                                            className={cn(
                                                                styles.bodyRow,
                                                                "transition-colors",
                                                                isPonderado && styles.highlightRow
                                                            )}
                                                        >
                                                            <TableCell className={cn(styles.textInk, "flex items-center gap-2 px-3.5 py-2.5 font-sans")}>
                                                                <span className={cn(
                                                                    "h-2 w-2 rounded-full",
                                                                    ckey === 'ponderado' ? "bg-[var(--aurora-purple)]" :
                                                                    ckey === 'shopee' ? "bg-[#ee7a3f]" :
                                                                    ckey === 'mercado_livre' ? "bg-[#e6b33c]" :
                                                                    ckey === 'amazon' ? "bg-[#5a9bc2]" :
                                                                    ckey === 'magalu' ? "bg-[#6577d6]" : "bg-[var(--aurora-green)]"
                                                                )} />
                                                                <span className={cn(isPonderado && "font-semibold")}>{m.channel_name}</span>
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textMuted, "px-2 py-2.5 text-center")}>
                                                                {isPonderado ? 'Mix Geral' : `${(m.share * 100).toFixed(0)}%`}
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textMuted, "px-2 py-2.5 text-right")}>
                                                                {formatBRL(m.commission_cost)} <span className={cn(styles.textSoft, "text-[10px]")}>({formatPercent(m.commission_rate)})</span>
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textMuted, "px-2 py-2.5 text-right")}>
                                                                {formatBRL(m.coupon_cost)} <span className={cn(styles.textSoft, "text-[10px]")}>({formatPercent(m.coupon_rate)})</span>
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textMuted, "px-2 py-2.5 text-right")}>
                                                                {formatBRL(m.freight_cost)}
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textMuted, "px-2 py-2.5 text-right")}>
                                                                {formatBRL(m.fixed_cost)}
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textInk, "px-2 py-2.5 text-right font-medium")}>
                                                                {formatBRL(m.total_channel_cost)}
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textInk, "px-2 py-2.5 text-right font-bold")}>
                                                                {formatBRL(m.unit_final_cost)}
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textMuted, "px-2 py-2.5 text-right")}>
                                                                {formatNumber(m.markup, 2)}x
                                                            </TableCell>
                                                            <TableCell className="px-2 py-2.5 text-center">
                                                                <span className={cn(styles.badge, styles.badgeMono, badgeTone(m.margin_net_percent))}>
                                                                    {formatPercent(m.margin_net_percent)}
                                                                </span>
                                                            </TableCell>
                                                            <TableCell className={cn("px-2 py-2.5 text-center font-semibold", textTone(m.margin_no_difal_percent))}>
                                                                {formatPercent(m.margin_no_difal_percent)}
                                                            </TableCell>
                                                            <TableCell className={cn("px-2 py-2.5 text-center font-semibold", textTone(m.mc_cbm_sem_difal_percent ?? item.mc_cbm_sem_difal_percent))}>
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
                                <div className="rounded-[14px] border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-8 text-center text-xs text-[var(--aurora-muted)]">
                                    Simulação de canais não disponível para este item.
                                </div>
                            )}

                            {/* Market Links and Competitor Pricing */}
                            <div className={cn(styles.panel, "space-y-3 p-4")}>
                                <div className="flex flex-col gap-1.5 border-b border-[var(--aurora-line)] pb-2.5 sm:flex-row sm:items-center sm:justify-between">
                                    <span className="flex items-center gap-2 font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                        <span className={styles.sectionIcon}>
                                            <ExternalLink size={13} />
                                        </span>
                                        Pesquisa de Mercado &amp; Benchmark Concorrencial
                                    </span>
                                    {item.market_price_comp ? (
                                        <span className="font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">
                                            Preço Médio Concorrente: <strong className="font-semibold text-[var(--aurora-ink)]">{formatBRL(item.market_price_comp)}</strong>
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
                                                className={cn(
                                                    styles.linkChip,
                                                    "inline-flex items-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--aurora-ink)] transition-colors hover:bg-[var(--aurora-hover)]"
                                                )}
                                            >
                                                <span>{link.label}</span>
                                                <ArrowUpRight size={12} className="text-[var(--aurora-muted)]" />
                                            </a>
                                        ) : null
                                    ))}
                                    {!item.ml_link_1 && !item.ml_link_2 && !item.ml_link_3 && (
                                        <span className="text-xs text-[var(--aurora-muted)]">Nenhum link de benchmark cadastrado.</span>
                                    )}
                                </div>
                            </div>
                        </TabsContent>

                        {/* ── TAB 2: IMPOSTOS & DI ── */}
                        <TabsContent
                            value="impostos"
                            id="product-tabpanel-impostos"
                            aria-labelledby="product-tab-impostos"
                            className={cn(styles.tabPanel, "mt-4 space-y-4 outline-none")}
                        >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

                                {/* Card A: Tributos Federais & SISCOMEX */}
                                <div className={cn(styles.panel, "space-y-3 p-4")}>
                                    <div className="flex items-center justify-between gap-2 border-b border-[var(--aurora-line)] pb-2.5">
                                        <span className="flex items-center gap-2 font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                            <span className={styles.sectionIcon}>
                                                <Landmark size={13} />
                                            </span>
                                            Tributos Federais (DI)
                                        </span>
                                        <span className={cn(styles.badge, styles.badgeMono, styles.badgeNeutral)}>DI</span>
                                    </div>
                                    <div className="space-y-2 font-mono text-xs tabular-nums">
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">II ({formatPercent(item.ii_tax_rate)}):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.ii_value)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">IPI ({formatPercent(item.ipi_tax_rate)}):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.ipi_value)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">PIS ({formatPercent(item.pis_tax_rate)}):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.pis_value)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">COFINS ({formatPercent(item.cofins_tax_rate)}):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.cofins_value)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Taxa SISCOMEX:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.siscomex_value)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3 border-t border-[var(--aurora-line)] pt-2 font-bold">
                                            <span className="font-sans text-[var(--aurora-ink)]">Total Impostos DI:</span>
                                            <span className={styles.toneNegative}>{formatBRL(item.di_taxes_value)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Card B: Base Aduaneira & Logística Internacional */}
                                <div className={cn(styles.panel, "space-y-3 p-4")}>
                                    <div className="flex items-center justify-between gap-2 border-b border-[var(--aurora-line)] pb-2.5">
                                        <span className="flex items-center gap-2 font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                            <span className={styles.sectionIcon}>
                                                <ShieldCheck size={13} />
                                            </span>
                                            Base Aduaneira &amp; Frete
                                        </span>
                                        <span className={cn(styles.badge, styles.badgeMono, styles.badgeNeutral)}>CIF</span>
                                    </div>
                                    <div className="space-y-2 font-mono text-xs tabular-nums">
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">FOB Total:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatUSD(item.total_fob)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Frete Internacional:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.freight_cost)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Frete DI:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.freight_di)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Seguro Internacional:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.insurance_cost)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Acréscimo THC:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.thc_cost)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3 border-t border-[var(--aurora-line)] pt-2 font-bold">
                                            <span className="font-sans text-[var(--aurora-ink)]">Valor Aduaneiro:</span>
                                            <span className={styles.toneAccent}>{formatBRL(item.customs_value)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Card C: Nacionalização & Custos Locais */}
                                <div className={cn(styles.panel, "space-y-3 p-4")}>
                                    <div className="flex items-center justify-between gap-2 border-b border-[var(--aurora-line)] pb-2.5">
                                        <span className="flex items-center gap-2 font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                            <span className={styles.sectionIcon}>
                                                <Layers size={13} />
                                            </span>
                                            Nacionalização &amp; Handling
                                        </span>
                                        <span className={cn(styles.badge, styles.badgeMono, styles.badgeNeutral)}>Local</span>
                                    </div>
                                    <div className="space-y-2 font-mono text-xs tabular-nums">
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">ICMS Importação:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.icms_value)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Enter Invoice:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.enter_invoice)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Handling (Brazil Man):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.handling_cost)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Assessoria / Coaching:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.coaching_cost)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Custos Extras (Inland/FCA):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatBRL(item.total_extra_cost)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3 border-t border-[var(--aurora-line)] pt-2 font-bold">
                                            <span className="font-sans text-[var(--aurora-ink)]">Total Custo Importação:</span>
                                            <span className={styles.toneWarm}>{formatBRL(item.total_import_cost)}</span>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </TabsContent>

                        {/* ── TAB 3: EMBALAGEM & CBM ── */}
                        <TabsContent
                            value="logistica"
                            id="product-tabpanel-logistica"
                            aria-labelledby="product-tab-logistica"
                            className={cn(styles.tabPanel, "mt-4 space-y-4 outline-none")}
                        >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

                                {/* Box Specs */}
                                <div className={cn(styles.panel, "space-y-3 p-4")}>
                                    <div className="flex items-center gap-2 border-b border-[var(--aurora-line)] pb-2.5">
                                        <span className={styles.sectionIcon}>
                                            <Box size={13} />
                                        </span>
                                        <h4 className="font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                            Master Carton &amp; Cubagem
                                        </h4>
                                    </div>
                                    <div className="space-y-2 font-mono text-xs tabular-nums">
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Dimensões da Caixa (L x W x H):</span>
                                            <span className="font-semibold text-[var(--aurora-ink)]">{item.carton_length} × {item.carton_width} × {item.carton_height} cm</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Volume por Caixa (CBM):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatNumber(item.carton_cbm, 4)} m³</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Quantidade por Caixa:</span>
                                            <span className="text-[var(--aurora-ink)]">{item.quantity_per_carton} un/caixa</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Total de Caixas (CTN):</span>
                                            <span className="font-semibold text-[var(--aurora-ink)]">{item.carton_quantity} caixas</span>
                                        </div>
                                        <div className="flex justify-between gap-3 border-t border-[var(--aurora-line)] pt-2 font-bold">
                                            <span className="font-sans text-[var(--aurora-ink)]">Volume Total (CBM):</span>
                                            <span className={styles.toneAccent}>{formatNumber(item.total_cbm, 3)} m³ ({formatPercent(item.cbm_percent)})</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Weight Specs */}
                                <div className={cn(styles.panel, "space-y-3 p-4")}>
                                    <div className="flex items-center gap-2 border-b border-[var(--aurora-line)] pb-2.5">
                                        <span className={styles.sectionIcon}>
                                            <Scale size={13} />
                                        </span>
                                        <h4 className="font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                            Balança &amp; Pesos
                                        </h4>
                                    </div>
                                    <div className="space-y-2 font-mono text-xs tabular-nums">
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Peso Líquido Unitário:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatNumber(item.unit_net_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Peso Bruto Unitário:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatNumber(item.unit_gross_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Peso Líquido Caixa:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatNumber(item.carton_net_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span className="font-sans text-[var(--aurora-muted)]">Peso Bruto Caixa:</span>
                                            <span className="text-[var(--aurora-ink)]">{formatNumber(item.carton_gross_weight, 2)} kg</span>
                                        </div>
                                        <div className="flex justify-between gap-3 border-t border-[var(--aurora-line)] pt-2 font-bold">
                                            <span className="font-sans text-[var(--aurora-ink)]">Peso Bruto Total (G.W.):</span>
                                            <span className="text-[var(--aurora-ink)]">{formatNumber(item.total_gross_weight, 1)} kg</span>
                                        </div>
                                    </div>
                                </div>

                            </div>

                            {/* CBM 2026 Simulation Card */}
                            <div className={cn(styles.panel, "space-y-3 p-4")}>
                                <div className="flex items-center justify-between border-b border-[var(--aurora-line)] pb-2.5">
                                    <span className="flex items-center gap-2 font-display text-xs font-semibold text-[var(--aurora-ink)]">
                                        <span className={styles.sectionIcon}>
                                            <Calculator size={13} />
                                        </span>
                                        Simulação Analítica CBM (Planilha 2026)
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums sm:grid-cols-3 md:grid-cols-6">
                                    <div className={cn(styles.insetPanel, "space-y-1 p-2.5")}>
                                        <span className="block font-sans text-[10px] text-[var(--aurora-muted)]">% Enter Inv. CBM</span>
                                        <span className="block font-bold text-[var(--aurora-ink)]">{formatPercent(item.enter_invoice_cbm_percent)}</span>
                                    </div>
                                    <div className={cn(styles.insetPanel, "space-y-1 p-2.5")}>
                                        <span className="block font-sans text-[10px] text-[var(--aurora-muted)]">Custo Imp. Unit CBM</span>
                                        <span className="block font-bold text-[var(--aurora-ink)]">{formatBRL(item.unit_import_cost_cbm)}</span>
                                    </div>
                                    <div className={cn(styles.insetPanel, "space-y-1 p-2.5")}>
                                        <span className="block font-sans text-[10px] text-[var(--aurora-muted)]">Recup. Imp. CBM</span>
                                        <span className="block font-bold text-[var(--aurora-ink)]">{formatBRL(item.recup_impostos_cbm)}</span>
                                    </div>
                                    <div className={cn(styles.insetPanel, "space-y-1 p-2.5")}>
                                        <span className="block font-sans text-[10px] text-[var(--aurora-muted)]">MC % CBM c/ Difal</span>
                                        <span className={cn("block font-bold", textTone(item.mc_cbm_com_difal_percent))}>{formatPercent(item.mc_cbm_com_difal_percent)}</span>
                                    </div>
                                    <div className={cn(styles.insetPanel, "space-y-1 p-2.5")}>
                                        <span className="block font-sans text-[10px] text-[var(--aurora-muted)]">MC % CBM s/ Difal</span>
                                        <span className={cn("block font-bold", textTone(item.mc_cbm_sem_difal_percent))}>{formatPercent(item.mc_cbm_sem_difal_percent)}</span>
                                    </div>
                                    <div className={cn(styles.insetPanel, "space-y-1 p-2.5")}>
                                        <span className="block font-sans text-[10px] text-[var(--aurora-muted)]">MC % Sem Prejuízo</span>
                                        <span className={cn("block font-bold", styles.toneAccent)}>{formatPercent(item.mc_sem_prejuizo_percent)}</span>
                                    </div>
                                </div>
                            </div>
                        </TabsContent>

                        {/* ── TAB 4: AUDITORIA COMPLETA (95 LINHAS) ── */}
                        <TabsContent
                            value="auditoria"
                            id="product-tabpanel-auditoria"
                            aria-labelledby="product-tab-auditoria"
                            className={cn(styles.tabPanel, "mt-4 space-y-3 outline-none")}
                        >
                            {/* Marketplace Channel Selector for Audit */}
                            <div className={cn(styles.panel, "flex flex-col items-start justify-between gap-2 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center")}>
                                <span className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-wider text-[var(--aurora-muted)]">
                                    <ShoppingBag size={14} className="text-[var(--aurora-purple)]" />
                                    Canal Ativo na Auditoria:
                                </span>
                                <div className="flex w-full items-center gap-1 overflow-x-auto pb-0.5 sm:w-auto sm:pb-0">
                                    {[
                                        { id: 'shopee', label: 'Shopee (Novos Produtos)' },
                                        { id: 'ponderado', label: 'Mix Ponderado' },
                                        { id: 'mercado_livre', label: 'Mercado Livre' },
                                        { id: 'amazon', label: 'Amazon' },
                                        { id: 'magalu', label: 'Magalu' },
                                        { id: 'site', label: 'Site Próprio' },
                                    ].map(c => (
                                        <BareButton
                                            key={c.id}
                                            type="button"
                                            onClick={() => setAuditChannel(c.id as any)}
                                            className={cn(styles.chip, auditChannel === c.id && styles.chipActive)}
                                        >
                                            {c.label}
                                        </BareButton>
                                    ))}
                                </div>
                            </div>

                            {/* Filter and Search Bar */}
                            <div className="flex flex-col items-center justify-between gap-2.5 pb-1 sm:flex-row">
                                <div className="relative w-full sm:w-72">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--aurora-muted)]" />
                                    <Input
                                        placeholder="Buscar por linha ou valor..."
                                        value={auditSearch}
                                        onChange={(e) => setAuditSearch(e.target.value)}
                                        className={cn(styles.searchInput, "h-8 rounded-lg pl-8.5 text-xs")}
                                    />
                                </div>
                                <div className="flex w-full items-center gap-1 overflow-x-auto pb-0.5 sm:w-auto sm:pb-0">
                                    {[
                                        { id: 'all', label: 'Todos' },
                                        { id: 'basicas', label: 'Básicas' },
                                        { id: 'di', label: 'DI' },
                                        { id: 'nacionalizacao', label: 'Nacionalização' },
                                        { id: 'venda', label: 'Venda' },
                                        { id: 'viabilidade', label: 'Viabilidade' },
                                        { id: 'cbm', label: 'CBM' },
                                    ].map(cat => (
                                        <BareButton
                                            key={cat.id}
                                            type="button"
                                            onClick={() => setAuditCategory(cat.id)}
                                            className={cn(styles.chip, auditCategory === cat.id && styles.chipActive)}
                                        >
                                            {cat.label}
                                        </BareButton>
                                    ))}
                                </div>
                            </div>

                            {/* Full Table */}
                            <div className={cn(styles.panel, "overflow-hidden")}>
                                <div className="max-h-[380px] overflow-y-auto">
                                    <Table className="w-full border-collapse text-left text-xs">
                                        <TableHeader className={cn(styles.tableHead, "sticky top-0 z-10")}>
                                            <TableRow className={styles.headerRow}>
                                                <TableHead className={cn(styles.textMuted, "w-12 px-3.5 py-2 text-center text-[11px] font-medium")}>#</TableHead>
                                                <TableHead className={cn(styles.textMuted, "px-3 py-2 text-[11px] font-medium")}>Identificação do Campo</TableHead>
                                                <TableHead className={cn(styles.textMuted, "w-28 px-3 py-2 text-center text-[11px] font-medium")}>Tipo</TableHead>
                                                <TableHead className={cn(styles.textMuted, "px-4 py-2 text-right text-[11px] font-medium")}>Valor Registrado</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody className="font-mono text-xs tabular-nums">
                                            {filteredAuditRows.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={4} className={cn(styles.textMuted, "py-8 text-center font-sans text-xs")}>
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
                                                            <a href={hrefStr} target="_blank" rel="noopener noreferrer" className={cn(styles.inlineLink, "inline-flex items-center gap-1 text-[var(--aurora-purple)] hover:underline")}>
                                                                <span className="max-w-[200px] truncate">{hrefStr}</span>
                                                                <ExternalLink className="h-3 w-3 shrink-0" />
                                                            </a>
                                                        );
                                                    }

                                                    return (
                                                        <TableRow
                                                            key={row.id}
                                                            className={cn(
                                                                styles.bodyRow,
                                                                "transition-colors",
                                                                row.highlight && cn(styles.highlightRow, "font-semibold"),
                                                                row.type === 'editable' && styles.editableRow
                                                            )}
                                                        >
                                                            <TableCell className={cn(styles.textMuted, "px-3.5 py-2 text-center text-[10px]")}>
                                                                {row.id}
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textInk, "px-3 py-2 font-sans font-medium")}>
                                                                {row.label}
                                                            </TableCell>
                                                            <TableCell className="px-3 py-2 text-center">
                                                                <span className={cn(
                                                                    styles.badge,
                                                                    styles.badgeMono,
                                                                    "h-5 px-2 text-[10px] uppercase",
                                                                    row.type === 'editable' && styles.badgeAccent
                                                                )}>
                                                                    {row.type === 'editable' ? 'Editável' : row.type}
                                                                </span>
                                                            </TableCell>
                                                            <TableCell className={cn(styles.textInk, "px-4 py-2 text-right font-bold tabular-nums")}>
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

                {/* ── 4. Rodapé ── */}
                <div className={cn(styles.footer, "flex shrink-0 flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6")}>
                    <div className="font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">
                        Item ID #{item.id} · Container #{item.order_id || item.operation_id || 'N/A'}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        className={cn(styles.footerButton, "h-8 rounded-lg px-4 text-xs font-medium shadow-none")}
                    >
                        Fechar
                    </Button>
                </div>

            </DialogContent>
        </Dialog>
    );
}
