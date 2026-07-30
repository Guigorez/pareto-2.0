'use client';

import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PurchaseItem, updateOperationItem, updateItem } from "@/api/purchase";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

interface ProductDetailModalProps {
    item: PurchaseItem | null;
    exchangeRate: number;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

export function ProductDetailModal({ item, exchangeRate, open, onOpenChange, onSuccess }: ProductDetailModalProps) {
    if (!item) return null;

    const formatUSD = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val || 0);
    const formatBRL = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
    const formatPercent = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(val || 0);
    const formatNumber = (val: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(val || 0);

    const handleSaveField = async (field: string, newValue: number) => {
        if (!item) return;
        try {
            const payload = { [field]: newValue };
            if (item.operation_id) {
                await updateOperationItem(item.operation_id, item.id, payload);
            } else if (item.order_id) {
                await updateItem(item.order_id, item.id, payload);
            }
            toast.success("Campo atualizado com sucesso!");
            onSuccess?.();
        } catch (err) {
            console.error(err);
            toast.error("Erro ao salvar alteração");
        }
    };

    const EditableDataRow = ({ label, field, defaultValue }: { label: string, field: string, defaultValue: number }) => {
        const [value, setValue] = useState<string>(defaultValue !== undefined ? Number(defaultValue).toFixed(2) : '0.00');
        const [isFocused, setIsFocused] = useState(false);

        useEffect(() => {
            if (!isFocused) {
                setValue(defaultValue !== undefined ? Number(defaultValue).toFixed(2) : '0.00');
            }
        }, [defaultValue, isFocused]);

        const handleBlur = () => {
            setIsFocused(false);
            const num = Number(value) || 0;
            setValue(num.toFixed(2));
            if (Math.abs(num - (defaultValue || 0)) > 0.001) {
                handleSaveField(field, num);
            }
        };

        return (
            <TableRow className="bg-amber-50/50 hover:bg-amber-100/40 border-y border-amber-200/50">
                <TableCell className="py-2 text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
                    {label}
                    <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded uppercase tracking-wider">Editável</span>
                </TableCell>
                <TableCell className="py-1 text-right font-mono">
                    <div className="flex items-center justify-end gap-1.5">
                        <span className="text-xs text-slate-500 font-sans font-semibold">R$</span>
                        <Input
                            type="number"
                            step="0.01"
                            value={value}
                            onFocus={() => setIsFocused(true)}
                            onChange={(e) => setValue(e.target.value)}
                            onBlur={handleBlur}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleBlur(); }}
                            className="h-7 w-28 text-right font-mono text-xs bg-white border-amber-300 focus:border-amber-500 focus:ring-amber-500 shadow-xs font-bold text-slate-900"
                        />
                    </div>
                </TableCell>
            </TableRow>
        );
    };

    const DataRow = ({ label, value, type = 'text', highlight = false }: { label: string, value: any, type?: 'usd' | 'brl' | 'percent' | 'number' | 'text', highlight?: boolean }) => (
        <TableRow className={highlight ? "bg-primary/5 font-bold" : ""}>
            <TableCell className="py-2 text-xs font-semibold text-muted-foreground uppercase">{label}</TableCell>
            <TableCell className="py-2 text-right font-mono">
                {type === 'usd' ? formatUSD(value) :
                    type === 'brl' ? formatBRL(value) :
                        type === 'percent' ? formatPercent(value) :
                            type === 'number' ? formatNumber(value) :
                                value || '-'}
            </TableCell>
        </TableRow>
    );

    const SectionHeader = ({ title }: { title: string }) => (
        <TableRow className="bg-slate-50 border-y border-slate-200 hover:bg-slate-50">
            <TableCell colSpan={2} className="py-2 px-3">
                <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                    {title}
                </span>
            </TableCell>
        </TableRow>
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0">
                <DialogHeader className="p-6 pb-2 sticky top-0 bg-background z-10 border-b">
                    <DialogTitle className="flex items-center justify-between">
                        <span className="text-xl font-bold">Memória de Cálculo Detalhada</span>
                        <Badge variant="outline">Câmbio: {formatBRL(exchangeRate)}</Badge>
                    </DialogTitle>
                </DialogHeader>

                <div className="p-6 pt-2">
                    <Table>
                        <TableBody>
                            <SectionHeader title="Informações Básicas" />
                            <DataRow label="01. PRODUCT" value={item.product_name} highlight />
                            <DataRow label="02. PHOTO" value={item.photo_url ? "Sim" : "Não"} />
                            <DataRow label="03. NCM" value={item.ncm_code} />
                            <DataRow label="04. DESCRIPTION" value={item.description} />
                            <DataRow label="05. EXPORTER" value={item.exporter || item.supplier} />
                            <DataRow label="06. QTT" value={item.quantity} type="number" />
                            <DataRow label="07. UNIT EXW" value={item.unit_exw} type="usd" />
                            <DataRow label="08. UNIT FOB" value={item.unit_fob} type="usd" />
                            <DataRow label="09. QTT /CTN" value={item.quantity_per_carton} type="number" />
                            <DataRow label="10. CTN QTT" value={item.carton_quantity} type="number" />
                            <DataRow label="11. TTL EXW" value={item.total_exw} type="usd" />
                            <DataRow label="12. TTL FOB" value={item.total_fob} type="usd" />
                            <DataRow label="13. 30% TTL FOB" value={item.fob_30_percent} type="usd" />
                            <DataRow label="14. 70% TTL FOB" value={item.fob_70_percent} type="usd" />
                            <DataRow label="15. CTN L" value={item.carton_length} type="number" />
                            <DataRow label="16. CTN W" value={item.carton_width} type="number" />
                            <DataRow label="17. CTN H" value={item.carton_height} type="number" />
                            <DataRow label="18. CTN CBM" value={item.carton_cbm} type="number" />
                            <DataRow label="19. TTL CBM" value={item.total_cbm} type="number" />
                            <DataRow label="20. % CBM /TTL" value={item.cbm_percent} type="percent" highlight />
                            <DataRow label="21. CTN N.W." value={item.carton_net_weight} type="number" />
                            <DataRow label="22. CTN G.W." value={item.carton_gross_weight} type="number" />
                            <DataRow label="23. UNIT N.W." value={item.unit_net_weight} type="number" />
                            <DataRow label="24. UNIT G.W." value={item.unit_gross_weight} type="number" />
                            <DataRow label="25. TTL N.W." value={item.total_net_weight} type="number" />
                            <DataRow label="26. TTL G.W." value={item.total_gross_weight} type="number" />
                            <DataRow label="27. % TTL N.W." value={item.net_weight_percent} type="percent" />
                            <SectionHeader title="Pagamento" />
                            <DataRow label="28. PYMT EXW" value={item.payment_exw} type="usd" />
                            <DataRow label="29. PYMT EST" value={item.payment_est} type="usd" />
                            <DataRow label="30. PYMT 100% USD" value={item.payment_100_usd} type="usd" />
                            <DataRow label="31. TTL PYMT" value={item.total_payment} type="brl" highlight />
                            <DataRow label="32. % PYMT" value={item.payment_percent} type="percent" />
                            <SectionHeader title="Declaração de Importação" />
                            <DataRow label="33. FREIGHT" value={item.freight_cost} type="brl" />
                            <DataRow label="34. FREIGHT DI" value={item.freight_di} type="brl" />
                            <DataRow label="35. Acréscimo" value={item.thc_cost} type="brl" />
                            <DataRow label="36. INSURANCE" value={item.insurance_cost} type="brl" />
                            <DataRow label="37. INSURANCE DI" value={item.insurance_di} type="brl" />
                            <DataRow label="38. CUSTOM VALUE" value={item.customs_value} type="brl" highlight />
                            <DataRow label="39. % CSTM VALUE" value={item.customs_value_percent} type="percent" />
                            <DataRow label="40. % II" value={item.ii_tax_rate} type="percent" />
                            <DataRow label="41. II" value={item.ii_value} type="brl" />
                            <DataRow label="42. % IPI" value={item.ipi_tax_rate} type="percent" />
                            <DataRow label="43. IPI" value={item.ipi_value} type="brl" />
                            <DataRow label="44. % PIS" value={item.pis_tax_rate} type="percent" />
                            <DataRow label="45. PIS" value={item.pis_value} type="brl" />
                            <DataRow label="46. % COFINS" value={item.cofins_tax_rate} type="percent" />
                            <DataRow label="47. COFINS" value={item.cofins_value} type="brl" />
                            <DataRow label="48. SISCOMEX" value={item.siscomex_value} type="brl" />
                            <DataRow label="49. DI TAXES" value={item.di_taxes_value} type="brl" highlight />
                            <SectionHeader title="Nacionalização" />
                            <DataRow label="50. BRAZIL MAN" value={item.handling_cost} type="brl" />
                            <DataRow label="51. ENTER INVOICE" value={item.enter_invoice} type="brl" />
                            <DataRow label="52. PRODUCTS VALUE" value={item.products_value_brl} type="brl" />
                            <DataRow label="53. ICMS" value={item.icms_value} type="brl" />
                            <DataRow label="54. % ENTER INVOICE" value={item.enter_invoice_percent} type="percent" />
                            <DataRow label="55. COACHING" value={item.coaching_cost} type="brl" />
                            <DataRow label="56. TTL IMPORT COST" value={item.total_import_cost} type="brl" highlight />
                            <SectionHeader title="Custos Extras" />
                            <DataRow label="57. INLAND COST" value={item.inland_cost} type="brl" />
                            <DataRow label="58. FCA COST" value={item.fca_cost} type="brl" />
                            <DataRow label="59. EXTRA COST" value={item.extra_cost} type="brl" />
                            <DataRow label="60. TTL EXTRA COST" value={item.total_extra_cost} type="brl" />
                            <SectionHeader title="Custo da Importação" />
                            <DataRow label="61. REAL TTL IMPORT COST" value={item.real_total_import_cost} type="brl" />
                            <DataRow label="62. FINAL TTL COST" value={item.final_total_cost} type="brl" highlight />
                            <SectionHeader title="Pesquisa de Venda" />
                            <DataRow label="63. SALE PRICE" value={item.sale_price} type="brl" />
                            <DataRow label="64. OUR PRICE" value={item.our_price} type="brl" />
                            <DataRow label="65. ML LINK 1" value={item.ml_link_1} />
                            <DataRow label="66. ML LINK 2" value={item.ml_link_2} />
                            <DataRow label="67. ML LINK 3" value={item.ml_link_3} />
                            <DataRow label="68. ML PRICE (COMP.)" value={item.market_price_comp} type="brl" />
                            <DataRow label="69. UNIT COST IMPORT" value={item.unit_import_cost} type="brl" />
                            <SectionHeader title="Custo de Venda" />
                            <DataRow label="70. DIFAL VENDA" value={item.difal_venda_cost} type="brl" />
                            <DataRow label="71. ICMS VENDA" value={item.icms_venda_cost} type="brl" />
                            <DataRow label="72. PIS/COFINS VENDA" value={item.pis_cofins_venda_cost} type="brl" />
                            <EditableDataRow label="73. C.SHOPEE" field="shopee_cost" defaultValue={item.shopee_cost || 0} />
                            <EditableDataRow label="74. CUPOM SHOPEE" field="shopee_coupon_cost" defaultValue={item.shopee_coupon_cost || 0} />
                            <EditableDataRow label="75. OUTROS" field="other_sales_cost" defaultValue={item.other_sales_cost || 0} />
                            <DataRow label="76. UNIT COST FINAL" value={item.unit_final_cost} type="brl" highlight />
                            <DataRow label="77. MARKUP" value={item.markup} type="percent" highlight />
                            <DataRow label="78. MC" value={item.margin_contribution} type="brl" />
                            <DataRow label="79. % MC" value={item.margin_contribution_percent} type="percent" />
                            <DataRow label="80. ICMS ACRE" value={item.icms_acre_cost} type="brl" />
                            <DataRow label="81. PIS/COFINS ACRE" value={item.pis_cofins_acre_cost} type="brl" />
                            <DataRow label="82. PIS/COFINS Venda Shopee" value={item.pis_cofins_shopee_cost} type="brl" />
                            <DataRow label="83. Frete Interno" value={item.inland_freight_cost} type="brl" />
                            <SectionHeader title="Viabilidade" />
                            <DataRow label="84. IPI ACRE" value={item.ipi_acre_cost} type="brl" />
                            <DataRow label="85. MC NETO" value={item.margin_net} type="brl" highlight />
                            <DataRow label="86. % MC NETO" value={item.margin_net_percent} type="percent" highlight />
                            <DataRow label="87. DIFAL" value={item.difal_cost} type="brl" />
                            <DataRow label="88. MC Sem Difal" value={item.margin_no_difal} type="brl" />
                            <DataRow label="89. MC % sem Difal" value={item.margin_no_difal_percent} type="percent" />
                            <SectionHeader title="Simulação CBM (Planilha 2026)" />
                            <DataRow label="90. % Enter Inv. CBM" value={item.enter_invoice_cbm_percent} type="percent" />
                            <DataRow label="91. Custo Imp. Unit CBM" value={item.unit_import_cost_cbm} type="brl" />
                            <DataRow label="92. Recup. Imp. CBM" value={item.recup_impostos_cbm} type="brl" />
                            <DataRow label="93. MC % CBM Com Difal" value={item.mc_cbm_com_difal_percent} type="percent" highlight />
                            <DataRow label="94. MC % CBM Sem Difal" value={item.mc_cbm_sem_difal_percent} type="percent" highlight />
                            <DataRow label="95. MC % Sem Prejuízo" value={item.mc_sem_prejuizo_percent} type="percent" highlight />
                        </TableBody>
                    </Table>
                </div>
            </DialogContent>
        </Dialog>
    );
}
