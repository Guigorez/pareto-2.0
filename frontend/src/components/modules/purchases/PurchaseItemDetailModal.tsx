import React from 'react';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle
} from '@/components/ui/dialog';
import { PurchaseItem } from '@/api/purchase';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Package, Truck, ShieldCheck, Scale, Calculator, DollarSign, TrendingUp, ShoppingCart } from 'lucide-react';

interface PurchaseItemDetailModalProps {
    item: PurchaseItem | null;
    open: boolean;
    onClose: () => void;
}

export default function PurchaseItemDetailModal({ item, open, onClose }: PurchaseItemDetailModalProps) {
    if (!item) return null;

    // Helper formatting
    const fmtBRL = (val: number) => val?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) || 'R$ 0,00';
    const fmtUSD = (val: number) => val?.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) || '$0.00';
    const fmtPct = (val: number) => `${(val * 100).toFixed(2)}%`;
    const fmtNum = (val: number, dec: number = 2) => val?.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) || '0';

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto bg-slate-50 p-0 gap-0">

                {/* Header */}
                <div className="bg-white p-6 border-b border-slate-100 sticky top-0 z-10">
                    <DialogHeader>
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex items-center gap-4">
                                <div className="h-16 w-16 bg-slate-100 rounded-lg flex items-center justify-center border border-slate-200 overflow-hidden">
                                    {item.photo_url ? (
                                        <img src={item.photo_url} alt="Product" className="h-full w-full object-cover" />
                                    ) : (
                                        <Package className="text-slate-300" size={32} />
                                    )}
                                </div>
                                <div>
                                    <Badge variant="outline" className="mb-2 bg-slate-50 text-slate-500 font-mono text-[10px]">{item.ncm_code}</Badge>
                                    <DialogTitle className="text-xl font-bold text-slate-800">{item.product_name}</DialogTitle>
                                    <div className="flex gap-2 text-xs text-slate-500 mt-1">
                                        <span>Qtd: <strong>{item.quantity}</strong></span>
                                        <span>•</span>
                                        <span>Caixas: <strong>{item.carton_quantity}</strong></span>
                                        <span>•</span>
                                        <span>CBM Total: <strong>{fmtNum(item.total_cbm, 4)} m³</strong></span>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right flex flex-col items-end gap-1">
                                <Badge className={item.margin_net > 0 ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-red-100 text-red-700 hover:bg-red-200"}>
                                    Margem Líq: {fmtPct(item.margin_net_percent)}
                                </Badge>
                                <div className="text-[10px] font-bold uppercase text-slate-400 mt-1">Custo Final Unitário</div>
                                <div className="text-2xl font-extrabold text-violet-600">{fmtBRL(item.unit_final_cost)}</div>
                            </div>
                        </div>
                    </DialogHeader>
                </div>

                <div className="p-6">
                    <Tabs defaultValue="custos" className="w-full">
                        <TabsList className="grid w-full grid-cols-3 mb-6">
                            <TabsTrigger value="custos">Estrutura de Custos</TabsTrigger>
                            <TabsTrigger value="tributos">Detalhamento Tributário</TabsTrigger>
                            <TabsTrigger value="mercado">Análise de Mercado & Venda</TabsTrigger>
                        </TabsList>

                        {/* --- TAB 1: CUSTOS --- */}
                        <TabsContent value="custos" className="space-y-6">

                            {/* Base Costs */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                                    <h4 className="font-bold text-slate-700 flex items-center gap-2 text-sm uppercase"><DollarSign size={16} /> Valor FOB & Pagamento</h4>
                                    <div className="space-y-2 text-sm">
                                        <div className="flex justify-between">
                                            <span className="text-slate-500">Unitário FOB</span>
                                            <span className="font-mono font-bold">{fmtUSD(item.unit_fob)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500">Total FOB</span>
                                            <span className="font-mono font-bold text-slate-900">{fmtUSD(item.total_fob)}</span>
                                        </div>
                                        <Separator />
                                        <div className="flex justify-between text-xs">
                                            <span className="text-slate-500">30% Adiantamento</span>
                                            <span className="font-mono text-slate-700">{fmtUSD(item.fob_30_percent)}</span>
                                        </div>
                                        <div className="flex justify-between text-xs">
                                            <span className="text-slate-500">70% Saldo</span>
                                            <span className="font-mono text-slate-700">{fmtUSD(item.fob_70_percent)}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                                    <h4 className="font-bold text-slate-700 flex items-center gap-2 text-sm uppercase"><Truck size={16} /> Logística Internacional</h4>
                                    <div className="space-y-2 text-sm">
                                        <div className="flex justify-between">
                                            <span className="text-slate-500">Frete Marítimo ({fmtPct(item.cbm_percent)} CBM)</span>
                                            <span className="font-mono font-bold text-orange-600">+ {fmtBRL(item.freight_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500">Seguro Internacional</span>
                                            <span className="font-mono font-bold text-orange-600">+ {fmtBRL(item.insurance_cost)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500">Acréscimo</span>
                                            <span className="font-mono font-bold text-orange-600">+ {fmtBRL(item.thc_cost)}</span>
                                        </div>
                                        <div className="bg-slate-50 p-2 rounded flex justify-between font-bold border-t border-slate-200 mt-2">
                                            <span>Valor Aduaneiro Total</span>
                                            <span>{fmtBRL(item.customs_value)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Local Costs */}
                            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                                <h4 className="font-bold text-slate-700 flex items-center gap-2 text-sm uppercase"><ShieldCheck size={16} /> Custos Nacionais & Extras</h4>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                    <div className="space-y-1">
                                        <div className="text-xs text-slate-500">Manuseio (Handling)</div>
                                        <div className="font-bold">{fmtBRL(item.handling_cost)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-xs text-slate-500">Entrada Nota</div>
                                        <div className="font-bold">{fmtBRL(item.enter_invoice)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-xs text-slate-500">Armazenagem/Extras</div>
                                        <div className="font-bold">{fmtBRL(item.extra_cost)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-xs text-slate-500">Frete Nacional (Inland)</div>
                                        <div className="font-bold">{fmtBRL(item.inland_cost)}</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-xs text-slate-500">FCA / Coaching</div>
                                        <div className="font-bold">{fmtBRL(item.fca_cost + item.coaching_cost)}</div>
                                    </div>
                                </div>
                            </div>

                            {/* Summary Footer */}
                            <div className="bg-slate-900 text-white p-6 rounded-xl flex flex-col md:flex-row justify-between items-center gap-6">
                                <div className="space-y-1 text-center md:text-left">
                                    <div className="text-slate-400 text-xs uppercase font-bold">Custo Total de Importação</div>
                                    <div className="text-2xl font-bold">{fmtBRL(item.total_import_cost)}</div>
                                    <div className="text-xs text-slate-500">Soma de Impostos + Logística + Despesas</div>
                                </div>
                                <div className="h-10 w-px bg-slate-700 hidden md:block"></div>
                                <div className="space-y-1 text-center md:text-right">
                                    <div className="text-slate-400 text-xs uppercase font-bold">Custo Final Total</div>
                                    <div className="text-3xl font-extrabold text-green-400">{fmtBRL(item.final_total_cost)}</div>
                                    <div className="text-xs text-slate-500">FOB + Importação + Extras</div>
                                </div>
                            </div>

                        </TabsContent>

                        {/* --- TAB 2: TRIBUTOS --- */}
                        <TabsContent value="tributos">
                            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                                <table className="w-full text-sm">
                                    <thead className="bg-slate-50 text-slate-500 font-medium">
                                        <tr>
                                            <th className="px-6 py-3 text-left">Imposto</th>
                                            <th className="px-6 py-3 text-right">Base de Cálculo</th>
                                            <th className="px-6 py-3 text-right">Alíquota</th>
                                            <th className="px-6 py-3 text-right">Valor (R$)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        <tr>
                                            <td className="px-6 py-3 font-medium text-slate-700">II</td>
                                            <td className="px-6 py-3 text-right text-slate-500">{fmtBRL(item.customs_value)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600">{fmtPct(item.ii_tax_rate)}</td>
                                            <td className="px-6 py-3 text-right font-bold text-red-600">{fmtBRL(item.ii_value)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-3 font-medium text-slate-700">IPI</td>
                                            <td className="px-6 py-3 text-right text-slate-500">{fmtBRL(item.customs_value + item.ii_value)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600">{fmtPct(item.ipi_tax_rate)}</td>
                                            <td className="px-6 py-3 text-right font-bold text-red-600">{fmtBRL(item.ipi_value)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-3 font-medium text-slate-700">PIS</td>
                                            <td className="px-6 py-3 text-right text-slate-500">{fmtBRL(item.customs_value)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600">{fmtPct(item.pis_tax_rate)}</td>
                                            <td className="px-6 py-3 text-right font-bold text-red-600">{fmtBRL(item.pis_value)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-3 font-medium text-slate-700">COFINS</td>
                                            <td className="px-6 py-3 text-right text-slate-500">{fmtBRL(item.customs_value)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600">{fmtPct(item.cofins_tax_rate)}</td>
                                            <td className="px-6 py-3 text-right font-bold text-red-600">{fmtBRL(item.cofins_value)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-3 font-medium text-slate-700">SISCOMEX</td>
                                            <td className="px-6 py-3 text-right text-slate-500">-</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600">-</td>
                                            <td className="px-6 py-3 text-right font-bold text-red-600">{fmtBRL(item.siscomex_value)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-3 font-medium text-slate-700">ICMS Importação</td>
                                            <td className="px-6 py-3 text-right text-slate-500 text-xs">(Base Expandida)</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600">{fmtPct(item.icms_rate)}</td>
                                            <td className="px-6 py-3 text-right font-bold text-red-600">{fmtBRL(item.icms_value)}</td>
                                        </tr>
                                        <tr className="bg-red-50/50">
                                            <td className="px-6 py-4 font-bold text-red-800" colSpan={3}>Total Tributos na Importação</td>
                                            <td className="px-6 py-4 text-right font-extrabold text-red-800">{fmtBRL(item.di_taxes_value)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </TabsContent>

                        {/* --- TAB 3: MERCADO & VENDA --- */}
                        <TabsContent value="mercado" className="space-y-6">

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Sales Price Construction */}
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                                    <h4 className="font-bold text-slate-700 flex items-center gap-2 text-sm uppercase"><ShoppingCart size={16} /> Preço e Venda</h4>
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center bg-slate-50 p-3 rounded-lg border border-slate-100">
                                            <span className="text-slate-700 font-bold">Preço de Venda (Sugerido)</span>
                                            <span className="text-xl font-bold text-slate-900">{fmtBRL(item.sale_price)}</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4 text-xs">
                                            <div className="space-y-1">
                                                <span className="text-slate-500 block">Preço de Mercado</span>
                                                <span className="font-mono font-bold block">{fmtBRL(item.market_price_comp)}</span>
                                            </div>
                                            <div className="space-y-1 text-right">
                                                <span className="text-slate-500 block">Markup Real</span>
                                                <span className="font-mono font-bold block text-blue-600">{fmtPct(item.markup)}</span>
                                            </div>
                                        </div>
                                        <Separator />
                                        <div className="space-y-2 text-sm">
                                            <p className="font-bold text-xs text-slate-400 uppercase">Deduções de Venda</p>
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">ICMS Venda</span>
                                                <span className="text-red-500">{fmtBRL(item.icms_venda_cost)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">PIS/COFINS Venda</span>
                                                <span className="text-red-500">{fmtBRL(item.pis_cofins_venda_cost)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">Shopee + Comissões</span>
                                                <span className="text-red-500">{fmtBRL(item.shopee_cost + item.other_sales_cost)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Profitability */}
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                                    <h4 className="font-bold text-slate-700 flex items-center gap-2 text-sm uppercase"><TrendingUp size={16} /> Rentabilidade</h4>

                                    <div className="space-y-4">
                                        <div className="space-y-2">
                                            <div className="flex justify-between text-sm">
                                                <span className="font-medium text-slate-700">Margem de Contribuição</span>
                                                <span className="font-bold text-green-600">{fmtBRL(item.margin_contribution)}</span>
                                            </div>
                                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-green-500" style={{ width: `${Math.min(item.margin_contribution_percent * 100, 100)}%` }}></div>
                                            </div>
                                            <div className="text-right text-xs font-mono text-slate-500">{fmtPct(item.margin_contribution_percent)}</div>
                                        </div>

                                        <div className="space-y-2">
                                            <div className="flex justify-between text-sm">
                                                <span className="font-medium text-slate-700">Margem Líquida (Final)</span>
                                                <span className={`font-bold ${item.margin_net > 0 ? 'text-green-600' : 'text-red-600'}`}>{fmtBRL(item.margin_net)}</span>
                                            </div>
                                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                                <div className={`h-full ${item.margin_net > 0 ? 'bg-green-600' : 'bg-red-500'}`} style={{ width: `${Math.min(Math.abs(item.margin_net_percent * 100), 100)}%` }}></div>
                                            </div>
                                            <div className="text-right text-xs font-mono text-slate-500">{fmtPct(item.margin_net_percent)}</div>
                                        </div>

                                        <div className="bg-indigo-50/50 border border-indigo-100 p-3 rounded-lg text-xs space-y-1.5 mt-4">
                                            <div className="font-bold text-indigo-900 pb-1 border-b border-indigo-100 flex justify-between">
                                                <span>Simulação CBM (Planilha 2026)</span>
                                                <span className="text-[10px] font-mono text-indigo-600">Enter Inv: {fmtPct(item.enter_invoice_cbm_percent || 0)}</span>
                                            </div>
                                            <div className="flex justify-between font-semibold">
                                                <span className="text-slate-600">MC % CBM C/ Difal</span>
                                                <span className="text-indigo-700">{fmtPct(item.mc_cbm_com_difal_percent || 0)}</span>
                                            </div>
                                            <div className="flex justify-between font-semibold">
                                                <span className="text-slate-600">MC % CBM S/ Difal</span>
                                                <span className="text-blue-700">{fmtPct(item.mc_cbm_sem_difal_percent || 0)}</span>
                                            </div>
                                            <div className="flex justify-between font-semibold">
                                                <span className="text-slate-600">MC % S/ Prejuízo</span>
                                                <span className="text-emerald-700">{fmtPct(item.mc_sem_prejuizo_percent || 0)}</span>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50 p-3 rounded text-xs space-y-1 mt-2">
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">DIFAL Venda</span>
                                                <span className="text-orange-600">{fmtBRL(item.difal_venda_cost)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">Impostos Acre (Est.)</span>
                                                <span className="text-orange-600">{fmtBRL(item.icms_acre_cost + item.ipi_acre_cost)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </TabsContent>
                    </Tabs>
                </div>
            </DialogContent>
        </Dialog>
    );
}
