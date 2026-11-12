"use client";

import React from "react";
import {
    Layers,
    Building2,
    Package,
    Truck,
    ShoppingCart,
    Users,
    CreditCard,
    Landmark,
    CheckCircle2,
    Scale,
    AlertTriangle,
    TrendingUp,
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";

interface PatrimonioDetailsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    accountsCount: number;
    finalBankBalance: number;
    finalContainersValue: number;
    finalStockValue: number;
    finalMarketplaceReceivables: number;
    finalDevedoresTotal: number;
    finalDevedoresAnimoshop?: number;
    finalDevedoresSocio?: number;
    finalDebtSocioAngelo?: number;
    finalDebtFinimp?: number;
    totalAtivos: number;
    totalDividas?: number;
    patrimonioLiquido: number;
    // Conciliação Histórica de Capital ("Dinheiro Sumido")
    finalAporteHistorico?: number;
    finalLucroHistorico?: number;
    totalCapitalHistorico?: number;
    capitalAllocationDiff?: number;
    showBalances: boolean;
    // Compatibilidade com chamadas legadas
    finalFutureReceivables?: number;
    finalOverdueReceivables?: number;
    patrimonioTotal?: number;
}

export function PatrimonioDetailsDialog({
    isOpen,
    onClose,
    accountsCount,
    finalBankBalance,
    finalContainersValue,
    finalStockValue,
    finalMarketplaceReceivables,
    finalDevedoresTotal,
    finalDevedoresAnimoshop = 600000,
    finalDevedoresSocio = 70000,
    finalDebtSocioAngelo = 0,
    finalDebtFinimp = 0,
    totalAtivos,
    totalDividas = 0,
    patrimonioLiquido,
    finalAporteHistorico = 0,
    finalLucroHistorico = 0,
    totalCapitalHistorico = 0,
    capitalAllocationDiff = 0,
    showBalances,
}: PatrimonioDetailsDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl sm:max-w-xl text-foreground max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                        <Layers className="size-4 text-indigo-500" />
                        <span>Balanço Patrimonial & Conciliação de Capital</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Demonstrativo analítico de origem, aplicação do capital operacional e auditoria de alocação de recursos da Novoon.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-3 space-y-4 text-xs">
                    {/* ── Grupo A: ATIVOS ── */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            <span>1. Ativos da empresa (capital alocado)</span>
                            <span className="font-mono font-semibold tabular-nums">{showBalances ? formatCurrency(totalAtivos) : "••••"}</span>
                        </div>

                        {/* Banco */}
                        <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                                    <Building2 className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground">Saldo em Bancos (Liquidez Imediata)</div>
                                    <div className="text-[11px] text-muted-foreground">{accountsCount} contas bancárias ativas no caixa</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-foreground tabular-nums">
                                {showBalances ? formatCurrency(finalBankBalance) : "••••"}
                            </span>
                        </div>

                        {/* Fábrica / Trânsito */}
                        <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0">
                                    <Truck className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground">Compras em Andamento & Trânsito Marítimo</div>
                                    <div className="text-[11px] text-muted-foreground">Fábricas internacionais e contêineres no mar</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-foreground tabular-nums">
                                {showBalances ? formatCurrency(finalContainersValue) : "••••"}
                            </span>
                        </div>

                        {/* Estoque */}
                        <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                                    <Package className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground flex items-center gap-1.5">
                                        <span>Estoque Ativo em Galpão</span>
                                        <Badge variant="warning" size="xs">
                                            Ambar x Custo Real
                                        </Badge>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">Calculado diariamente: unidades no Ambar x custo unitário real</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-foreground tabular-nums">
                                {showBalances ? formatCurrency(finalStockValue) : "••••"}
                            </span>
                        </div>

                        {/* Marketplaces */}
                        <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                                    <ShoppingCart className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground">Recebíveis de Marketplaces</div>
                                    <div className="text-[11px] text-muted-foreground">Vendas realizadas a liberar (ML, Amazon, etc.)</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {showBalances ? formatCurrency(finalMarketplaceReceivables) : "••••"}
                            </span>
                        </div>

                        {/* Devedores */}
                        <div className="p-3 rounded-lg bg-indigo-500/5 border border-indigo-500/20 space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="size-7 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                                        <Users className="size-3.5" />
                                    </div>
                                    <div>
                                        <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                                            Devedores (Créditos a Receber)
                                        </div>
                                        <div className="text-[11px] text-muted-foreground">Partes relacionadas e mútuos a receber</div>
                                    </div>
                                </div>
                                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                    {showBalances ? formatCurrency(finalDevedoresTotal) : "••••"}
                                </span>
                            </div>

                            <div className="pl-9 space-y-1 text-[11px] border-t border-indigo-500/20 pt-2 text-muted-foreground font-mono tabular-nums">
                                <div className="flex justify-between">
                                    <span>• Animoshop (Intercompany):</span>
                                    <span className="font-semibold text-foreground">{showBalances ? formatCurrency(finalDevedoresAnimoshop) : "••••"}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span>• Sócio Investidor (Mútuo a receber):</span>
                                    <span className="font-semibold text-foreground">{showBalances ? formatCurrency(finalDevedoresSocio) : "••••"}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Grupo B: PASSIVOS E DÍVIDAS ── */}
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                        <div className="flex items-center justify-between text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            <span>2. Passivos & dívidas estruturadas</span>
                            <span className="font-mono font-semibold tabular-nums">
                                {showBalances ? (totalDividas > 0 ? `- ${formatCurrency(totalDividas)}` : "R$ 0,00") : "••••"}
                            </span>
                        </div>

                        {totalDividas > 0 ? (
                            <div className="space-y-2">
                                {finalDebtSocioAngelo > 0 && (
                                    <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <div className="size-7 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                                                <CreditCard className="size-3.5" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-foreground">Mútuo com Sócio (Ângelo)</div>
                                                <div className="text-[11px] text-muted-foreground">Empréstimo com taxa subsidiada / quase zero</div>
                                            </div>
                                        </div>
                                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                            {showBalances ? `- ${formatCurrency(finalDebtSocioAngelo)}` : "••••"}
                                        </span>
                                    </div>
                                )}

                                {finalDebtFinimp > 0 && (
                                    <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <div className="size-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center shrink-0">
                                                <Landmark className="size-3.5" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-foreground">FINIMP Bancário (Financiamento à Importação)</div>
                                                <div className="text-[11px] text-muted-foreground">Linha bancária de comércio exterior</div>
                                            </div>
                                        </div>
                                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                            {showBalances ? `- ${formatCurrency(finalDebtFinimp)}` : "••••"}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                                <div className="flex items-center gap-2 text-muted-foreground">
                                    <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                                    <span>Nenhuma dívida bancária ou mútuo contratado até o momento</span>
                                </div>
                                <Badge variant="success" size="xs">
                                    100% Capital Próprio
                                </Badge>
                            </div>
                        )}
                    </div>

                    {/* ── Grupo C: CONCILIAÇÃO HISTÓRICA DE CAPITAL ("Dinheiro Sumido") ── */}
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                        <div className="flex items-center justify-between text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                            <span className="flex items-center gap-1.5">
                                <Scale className="size-3.5" />
                                <span>3. Auditoria de capital & conciliação (&quot;Dinheiro Sumido&quot;)</span>
                            </span>
                            <span className="font-mono font-semibold tabular-nums">
                                {showBalances ? formatCurrency(totalCapitalHistorico) : "••••"}
                            </span>
                        </div>

                        <div className="card-surface-elevated p-3 rounded-xl bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                                <strong>Fórmula de Alocação:</strong> Compara todo o capital entrado e gerado pela empresa <em>(Total Aporte Histórico + Lucro Histórico)</em> contra o <em>Total de Ativos</em> (caixa, estoque galpão, mar, recebíveis, créditos). Quanto mais próximo de zero, mais você sabe onde cada centavo da Novoon está alocado.
                            </p>

                            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 font-mono text-[11px] tabular-nums">
                                <div>
                                    <span className="text-[10px] text-muted-foreground block">Aporte Histórico:</span>
                                    <span className="font-semibold text-foreground">{showBalances ? formatCurrency(finalAporteHistorico) : "••••"}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-muted-foreground block">(+) Lucro Histórico:</span>
                                    <span className="font-semibold text-foreground">{showBalances ? formatCurrency(finalLucroHistorico) : "••••"}</span>
                                </div>
                                <div className="col-span-2 pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60 flex justify-between">
                                    <span className="text-muted-foreground">(=) Total Origem de Recursos:</span>
                                    <span className="font-bold text-foreground">{showBalances ? formatCurrency(totalCapitalHistorico) : "••••"}</span>
                                </div>
                                <div className="col-span-2 flex justify-between">
                                    <span className="text-muted-foreground">(-) Total Ativos Identificados:</span>
                                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{showBalances ? formatCurrency(totalAtivos) : "••••"}</span>
                                </div>
                            </div>

                            {/* Status Card */}
                            {totalCapitalHistorico === 0 && finalAporteHistorico === 0 ? (
                                <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-dashed border-zinc-200/80 dark:border-zinc-800/80 text-center text-muted-foreground">
                                    Ainda não foi configurado o aporte histórico inicial da Novoon.
                                </div>
                            ) : Math.abs(capitalAllocationDiff) < 1 ? (
                                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2">
                                    <CheckCircle2 className="size-4 text-emerald-500 shrink-0 mt-0.5" />
                                    <div>
                                        <div className="font-bold text-emerald-700 dark:text-emerald-300 text-xs">
                                            Conciliação Perfeita (Diferença R$ 0,00)
                                        </div>
                                        <p className="text-[10px] text-emerald-600/90 dark:text-emerald-400/90">
                                            100% do capital histórico da Novoon está identificado e alocado entre liquidez bancária, estoques, contêineres e recebíveis.
                                        </p>
                                    </div>
                                </div>
                            ) : capitalAllocationDiff < 0 ? (
                                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-start gap-2">
                                    <AlertTriangle className="size-4 text-rose-500 shrink-0 mt-0.5" />
                                    <div className="w-full">
                                        <div className="flex justify-between items-center">
                                            <span className="font-bold text-rose-700 dark:text-rose-300 text-xs">
                                                Capital Não Alocado / Sumido
                                            </span>
                                            <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                                {showBalances ? `- ${formatCurrency(Math.abs(capitalAllocationDiff))}` : "••••"}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-rose-600/90 dark:text-rose-400/90">
                                            Há {showBalances ? formatCurrency(Math.abs(capitalAllocationDiff)) : "valores"} originados de aportes e lucros que não constam alocados nos ativos mapeados da empresa.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-start gap-2">
                                    <TrendingUp className="size-4 text-indigo-500 shrink-0 mt-0.5" />
                                    <div className="w-full">
                                        <div className="flex justify-between items-center">
                                            <span className="font-bold text-indigo-700 dark:text-indigo-300 text-xs">
                                                Superávit de Ativos sobre Capital Histórico
                                            </span>
                                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                                {showBalances ? `+ ${formatCurrency(capitalAllocationDiff)}` : "••••"}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-indigo-600/90 dark:text-indigo-400/90">
                                            Os ativos identificados superam o capital registrado em {showBalances ? formatCurrency(capitalAllocationDiff) : "••••"}.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Consolidação Final ── */}
                    <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground">Patrimônio Líquido Real</div>
                            <div className="text-[11px] text-muted-foreground">
                                Ativos Totais ({showBalances ? formatCurrency(totalAtivos) : "••••"}) menos Dívidas ({showBalances ? (totalDividas > 0 ? formatCurrency(totalDividas) : "R$ 0,00") : "••••"})
                            </div>
                        </div>
                        <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {showBalances ? formatCurrency(patrimonioLiquido) : "••••"}
                        </span>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        size="sm"
                        onClick={onClose}
                    >
                        Fechar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
