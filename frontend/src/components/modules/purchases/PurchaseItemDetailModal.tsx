import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from 'react';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle
} from '@/components/ui/dialog';
import { PurchaseItem } from '@/api/purchase';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { MarginBadge } from '@/components/ui/margin-badge';
import { UnderlineTabs } from '@/components/ui/tabs';
import { Package, Truck, ShieldCheck, DollarSign, TrendingUp, ShoppingCart } from 'lucide-react';

interface PurchaseItemDetailModalProps {
    item: PurchaseItem | null;
    open: boolean;
    onClose: () => void;
}

export default function PurchaseItemDetailModal({ item, open, onClose }: PurchaseItemDetailModalProps) {
    const [activeTab, setActiveTab] = useState<'custos' | 'tributos' | 'mercado'>('custos');

    if (!item) return null;

    // Helper formatting
    const fmtBRL = (val: number) => val?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) || 'R$ 0,00';
    const fmtUSD = (val: number) => val?.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) || '$0.00';
    const fmtPct = (val: number) => `${(val * 100).toFixed(2)}%`;
    const fmtNum = (val: number, dec: number = 2) => val?.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) || '0';

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto bg-zinc-50 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 p-0 gap-0">

                {/* Header */}
                <div className="bg-white dark:bg-[#131316] p-6 border-b border-zinc-200/80 dark:border-zinc-800/80 sticky top-0 z-10">
                    <DialogHeader>
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex items-center gap-4">
                                <div className="h-16 w-16 bg-zinc-100 dark:bg-[#18181b] rounded-lg flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden shrink-0">
                                    {item.photo_url ? (
                                        <img src={item.photo_url} alt="Product" className="h-full w-full object-cover" />
                                    ) : (
                                        <Package className="text-muted-foreground/50" size={28} />
                                    )}
                                </div>
                                <div>
                                    <Badge variant="outline" className="mb-2 bg-zinc-50/70 dark:bg-[#18181b] text-muted-foreground border-zinc-200/80 dark:border-zinc-800/80 font-mono text-[10px]">
                                        {item.ncm_code}
                                    </Badge>
                                    <DialogTitle className="text-lg font-semibold text-foreground">{item.product_name}</DialogTitle>
                                    <div className="flex gap-2 text-xs text-muted-foreground mt-1 font-mono tabular-nums">
                                        <span>Qtd: <strong className="text-foreground">{item.quantity}</strong></span>
                                        <span>·</span>
                                        <span>Caixas: <strong className="text-foreground">{item.carton_quantity}</strong></span>
                                        <span>·</span>
                                        <span>CBM Total: <strong className="text-foreground">{fmtNum(item.total_cbm, 4)} m³</strong></span>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right flex flex-col items-end gap-1 shrink-0">
                                <MarginBadge value={item.margin_net_percent * 100}>
                                    Margem Líq: {fmtPct(item.margin_net_percent)}
                                </MarginBadge>
                                <div className="text-[11px] font-medium text-muted-foreground mt-1">Custo Final Unitário</div>
                                <div className="text-2xl font-bold font-mono tabular-nums text-foreground">{fmtBRL(item.unit_final_cost)}</div>
                            </div>
                        </div>
                    </DialogHeader>
                </div>

                <div className="p-6 space-y-5">
                    <UnderlineTabs
                        layoutId="purchase-item-detail-tabs"
                        activeTab={activeTab}
                        onTabChange={(id) => setActiveTab(id as 'custos' | 'tributos' | 'mercado')}
                        tabs={[
                            { id: 'custos', label: 'Estrutura de Custos', icon: DollarSign },
                            { id: 'tributos', label: 'Detalhamento Tributário', icon: ShieldCheck },
                            { id: 'mercado', label: 'Análise de Mercado & Venda', icon: TrendingUp },
                        ]}
                    />

                    {/* --- TAB 1: CUSTOS --- */}
                    {activeTab === 'custos' && (
                        <div className="space-y-5">
                            {/* Base Costs */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs space-y-4">
                                    <h4 className="font-semibold text-foreground flex items-center gap-2 text-xs">
                                        <DollarSign size={15} className="text-muted-foreground" /> Valor FOB & Pagamento
                                    </h4>
                                    <div className="space-y-2 text-xs">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">Unitário FOB</span>
                                            <span className="font-mono tabular-nums font-semibold text-foreground">{fmtUSD(item.unit_fob)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">Total FOB</span>
                                            <span className="font-mono tabular-nums font-semibold text-foreground">{fmtUSD(item.total_fob)}</span>
                                        </div>
                                        <Separator />
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">30% Adiantamento</span>
                                            <span className="font-mono tabular-nums text-foreground">{fmtUSD(item.fob_30_percent)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">70% Saldo</span>
                                            <span className="font-mono tabular-nums text-foreground">{fmtUSD(item.fob_70_percent)}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs space-y-4">
                                    <h4 className="font-semibold text-foreground flex items-center gap-2 text-xs">
                                        <Truck size={15} className="text-muted-foreground" /> Logística Internacional
                                    </h4>
                                    <div className="space-y-2 text-xs">
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">Frete Marítimo ({fmtPct(item.cbm_percent)} CBM)</span>
                                            <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">+ {fmtBRL(item.freight_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">Seguro Internacional</span>
                                            <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">+ {fmtBRL(item.insurance_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">Acréscimo</span>
                                            <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">+ {fmtBRL(item.thc_cost)}</span>
                                        </div>
                                        <div className="bg-zinc-50/70 dark:bg-[#18181b] p-2.5 rounded-lg flex justify-between font-semibold border border-zinc-200/80 dark:border-zinc-800/80 mt-2">
                                            <span className="text-foreground">Valor Aduaneiro Total</span>
                                            <span className="font-mono tabular-nums text-foreground">{fmtBRL(item.customs_value)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Local Costs */}
                            <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs space-y-4">
                                <h4 className="font-semibold text-foreground flex items-center gap-2 text-xs">
                                    <ShieldCheck size={15} className="text-muted-foreground" /> Custos Nacionais & Extras
                                </h4>
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-xs">
                                    <div className="space-y-1">
                                        <div className="text-[11px] text-muted-foreground">Manuseio (Handling)</div>
                                        <div className="font-semibold font-mono tabular-nums text-foreground">{fmtBRL(item.handling_cost)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-[11px] text-muted-foreground">Entrada Nota</div>
                                        <div className="font-semibold font-mono tabular-nums text-foreground">{fmtBRL(item.enter_invoice)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-[11px] text-muted-foreground">Armazenagem/Extras</div>
                                        <div className="font-semibold font-mono tabular-nums text-foreground">{fmtBRL(item.extra_cost)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-[11px] text-muted-foreground">Frete Nacional (Inland)</div>
                                        <div className="font-semibold font-mono tabular-nums text-foreground">{fmtBRL(item.inland_cost)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-[11px] text-muted-foreground">FCA / Coaching</div>
                                        <div className="font-semibold font-mono tabular-nums text-foreground">{fmtBRL(item.fca_cost + item.coaching_cost)}</div>
                                    </div>
                                </div>
                            </div>

                            {/* Summary Footer */}
                            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 p-5 rounded-xl shadow-xs flex flex-col md:flex-row justify-between items-center gap-6">
                                <div className="space-y-1 text-center md:text-left">
                                    <div className="text-muted-foreground text-[11px] font-medium">Custo Total de Importação</div>
                                    <div className="text-2xl font-bold font-mono tabular-nums text-foreground">{fmtBRL(item.total_import_cost)}</div>
                                    <div className="text-[11px] text-muted-foreground">Soma de Impostos + Logística + Despesas</div>
                                </div>
                                <div className="h-10 w-px bg-zinc-200/80 dark:bg-zinc-800/80 hidden md:block" />
                                <div className="space-y-1 text-center md:text-right">
                                    <div className="text-muted-foreground text-[11px] font-medium">Custo Final Total</div>
                                    <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">{fmtBRL(item.final_total_cost)}</div>
                                    <div className="text-[11px] text-muted-foreground">FOB + Importação + Extras</div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* --- TAB 2: TRIBUTOS --- */}
                    {activeTab === 'tributos' && (
                        <div className="bg-white dark:bg-[#131316] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs overflow-hidden">
                            <Table className="w-full text-xs">
                                <TableHeader className="bg-zinc-50/70 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400 font-medium border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px]">
                                    <TableRow>
                                        <TableHead className="px-5 py-2.5 text-left font-medium">Imposto</TableHead>
                                        <TableHead className="px-5 py-2.5 text-right font-medium">Base de Cálculo</TableHead>
                                        <TableHead className="px-5 py-2.5 text-right font-medium">Alíquota</TableHead>
                                        <TableHead className="px-5 py-2.5 text-right font-medium">Valor (R$)</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60 font-mono tabular-nums">
                                    <TableRow>
                                        <TableCell className="px-5 py-3 font-sans font-medium text-foreground">II</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtBRL(item.customs_value)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtPct(item.ii_tax_rate)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">{fmtBRL(item.ii_value)}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="px-5 py-3 font-sans font-medium text-foreground">IPI</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtBRL(item.customs_value + item.ii_value)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtPct(item.ipi_tax_rate)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">{fmtBRL(item.ipi_value)}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="px-5 py-3 font-sans font-medium text-foreground">PIS</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtBRL(item.customs_value)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtPct(item.pis_tax_rate)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">{fmtBRL(item.pis_value)}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="px-5 py-3 font-sans font-medium text-foreground">COFINS</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtBRL(item.customs_value)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtPct(item.cofins_tax_rate)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">{fmtBRL(item.cofins_value)}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="px-5 py-3 font-sans font-medium text-foreground">SISCOMEX</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">-</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">-</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">{fmtBRL(item.siscomex_value)}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="px-5 py-3 font-sans font-medium text-foreground">ICMS Importação</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-sans text-muted-foreground">(Base Expandida)</TableCell>
                                        <TableCell className="px-5 py-3 text-right text-muted-foreground">{fmtPct(item.icms_rate)}</TableCell>
                                        <TableCell className="px-5 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">{fmtBRL(item.icms_value)}</TableCell>
                                    </TableRow>
                                    <TableRow className="bg-rose-500/10">
                                        <TableCell className="px-5 py-3.5 font-sans font-semibold text-rose-700 dark:text-rose-300" colSpan={3}>Total Tributos na Importação</TableCell>
                                        <TableCell className="px-5 py-3.5 text-right font-bold text-rose-700 dark:text-rose-300">{fmtBRL(item.di_taxes_value)}</TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </div>
                    )}

                    {/* --- TAB 3: MERCADO & VENDA --- */}
                    {activeTab === 'mercado' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {/* Sales Price Construction */}
                                <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs space-y-4">
                                    <h4 className="font-semibold text-foreground flex items-center gap-2 text-xs">
                                        <ShoppingCart size={15} className="text-muted-foreground" /> Preço e Venda
                                    </h4>
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center bg-zinc-50/70 dark:bg-[#18181b] p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
                                            <span className="text-xs font-medium text-foreground">Preço de Venda (Sugerido)</span>
                                            <span className="text-lg font-bold font-mono tabular-nums text-foreground">{fmtBRL(item.sale_price)}</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4 text-xs">
                                            <div className="space-y-1">
                                                <span className="text-muted-foreground block">Preço de Mercado</span>
                                                <span className="font-mono tabular-nums font-semibold block text-foreground">{fmtBRL(item.market_price_comp)}</span>
                                            </div>
                                            <div className="space-y-1 text-right">
                                                <span className="text-muted-foreground block">Markup Real</span>
                                                <span className="font-mono tabular-nums font-semibold block text-blue-600 dark:text-blue-400">{fmtPct(item.markup)}</span>
                                            </div>
                                        </div>
                                        <Separator />
                                        <div className="space-y-2 text-xs">
                                            <p className="font-medium text-[11px] text-muted-foreground">Deduções de Venda</p>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">ICMS Venda</span>
                                                <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">{fmtBRL(item.icms_venda_cost)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">PIS/COFINS Venda</span>
                                                <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">{fmtBRL(item.pis_cofins_venda_cost)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">Shopee + Comissões</span>
                                                <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">{fmtBRL(item.shopee_cost + item.other_sales_cost)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Profitability */}
                                <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs space-y-4">
                                    <h4 className="font-semibold text-foreground flex items-center gap-2 text-xs">
                                        <TrendingUp size={15} className="text-muted-foreground" /> Rentabilidade
                                    </h4>

                                    <div className="space-y-4">
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between text-xs">
                                                <span className="font-medium text-foreground">Margem de Contribuição</span>
                                                <span className="font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">{fmtBRL(item.margin_contribution)}</span>
                                            </div>
                                            <div className="h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                <div className="h-full bg-emerald-500" style={{ width: `${Math.min(item.margin_contribution_percent * 100, 100)}%` }} />
                                            </div>
                                            <div className="text-right text-[11px] font-mono tabular-nums text-muted-foreground">{fmtPct(item.margin_contribution_percent)}</div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <div className="flex justify-between text-xs">
                                                <span className="font-medium text-foreground">Margem Líquida (Final)</span>
                                                <span className={`font-bold font-mono tabular-nums ${item.margin_net > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{fmtBRL(item.margin_net)}</span>
                                            </div>
                                            <div className="h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                <div className={`h-full ${item.margin_net > 0 ? 'bg-emerald-600' : 'bg-rose-500'}`} style={{ width: `${Math.min(Math.abs(item.margin_net_percent * 100), 100)}%` }} />
                                            </div>
                                            <div className="text-right text-[11px] font-mono tabular-nums text-muted-foreground">{fmtPct(item.margin_net_percent)}</div>
                                        </div>

                                        <div className="bg-indigo-500/10 border border-indigo-500/20 p-3 rounded-lg text-xs space-y-1.5 mt-4">
                                            <div className="font-semibold text-indigo-700 dark:text-indigo-300 pb-1 border-b border-indigo-500/20 flex justify-between">
                                                <span>Simulação CBM (Planilha 2026)</span>
                                                <span className="text-[10px] font-mono tabular-nums text-indigo-600 dark:text-indigo-400">Enter Inv: {fmtPct(item.enter_invoice_cbm_percent || 0)}</span>
                                            </div>
                                            <div className="flex justify-between font-medium">
                                                <span className="text-muted-foreground">MC % CBM C/ Difal</span>
                                                <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">{fmtPct(item.mc_cbm_com_difal_percent || 0)}</span>
                                            </div>
                                            <div className="flex justify-between font-medium">
                                                <span className="text-muted-foreground">MC % CBM S/ Difal</span>
                                                <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">{fmtPct(item.mc_cbm_sem_difal_percent || 0)}</span>
                                            </div>
                                            <div className="flex justify-between font-medium">
                                                <span className="text-muted-foreground">MC % S/ Prejuízo</span>
                                                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">{fmtPct(item.mc_sem_prejuizo_percent || 0)}</span>
                                            </div>
                                        </div>

                                        <div className="bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 p-3 rounded-lg text-xs space-y-1 mt-2">
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">DIFAL Venda</span>
                                                <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{fmtBRL(item.difal_venda_cost)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">Impostos Acre (Est.)</span>
                                                <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{fmtBRL(item.icms_acre_cost + item.ipi_acre_cost)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
