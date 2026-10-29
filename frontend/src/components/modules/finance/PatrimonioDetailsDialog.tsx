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
import { formatCurrency, cn } from "@/lib/utils";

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
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[560px] text-foreground max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                        <Layers className="size-4 text-primary" />
                        <span>Balanço Patrimonial & Conciliação de Capital</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Demonstrativo analítico de origem, aplicação do capital operacional e auditoria de alocação de recursos da Novoon.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-3 space-y-4 text-xs">
                    {/* ── Grupo A: ATIVOS ── */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            <span>1. Ativos da Empresa (Capital Alocado)</span>
                            <span className="font-mono">{showBalances ? formatCurrency(totalAtivos) : "••••"}</span>
                        </div>

                        {/* Banco */}
                        <div className="p-3 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                                    <Building2 className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground">Saldo em Bancos (Liquidez Imediata)</div>
                                    <div className="text-[11px] text-muted-foreground">{accountsCount} contas bancárias ativas no caixa</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-foreground">
                                {showBalances ? formatCurrency(finalBankBalance) : "••••"}
                            </span>
                        </div>

                        {/* Fábrica / Trânsito */}
                        <div className="p-3 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-cyan-500/10 text-cyan-500 flex items-center justify-center shrink-0">
                                    <Truck className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground">Compras em Andamento & Trânsito Marítimo</div>
                                    <div className="text-[11px] text-muted-foreground">Fábricas internacionais e contêineres no mar</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-foreground">
                                {showBalances ? formatCurrency(finalContainersValue) : "••••"}
                            </span>
                        </div>

                        {/* Estoque */}
                        <div className="p-3 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                                    <Package className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground flex items-center gap-1.5">
                                        <span>Estoque Ativo em Galpão</span>
                                        <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-medium">
                                            Ambar x Custo Real
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">Calculado diariamente: unidades no Ambar x custo unitário real</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-foreground">
                                {showBalances ? formatCurrency(finalStockValue) : "••••"}
                            </span>
                        </div>

                        {/* Marketplaces */}
                        <div className="p-3 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                                    <ShoppingCart className="size-3.5" />
                                </div>
                                <div>
                                    <div className="font-semibold text-foreground">Recebíveis de Marketplaces</div>
                                    <div className="text-[11px] text-muted-foreground">Vendas realizadas a liberar (ML, Amazon, etc.)</div>
                                </div>
                            </div>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {showBalances ? formatCurrency(finalMarketplaceReceivables) : "••••"}
                            </span>
                        </div>

                        {/* Devedores */}
                        <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20 space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="size-7 rounded-lg bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0">
                                        <Users className="size-3.5" />
                                    </div>
                                    <div>
                                        <div className="font-semibold text-purple-600 dark:text-purple-400">
                                            Devedores (Créditos a Receber)
                                        </div>
                                        <div className="text-[11px] text-muted-foreground">Partes relacionadas e mútuos a receber</div>
                                    </div>
                                </div>
                                <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                                    {showBalances ? formatCurrency(finalDevedoresTotal) : "••••"}
                                </span>
                            </div>

                            <div className="pl-9 space-y-1 text-[11px] border-t border-purple-500/20 pt-2 text-muted-foreground font-mono">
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
                    <div className="space-y-2.5 pt-2 border-t border-border">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            <span>2. Passivos & Dívidas Estruturadas</span>
                            <span className="font-mono">
                                {showBalances ? (totalDividas > 0 ? `- ${formatCurrency(totalDividas)}` : "R$ 0,00") : "••••"}
                            </span>
                        </div>

                        {totalDividas > 0 ? (
                            <div className="space-y-2">
                                {finalDebtSocioAngelo > 0 && (
                                    <div className="p-3 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <div className="size-7 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                                                <CreditCard className="size-3.5" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-foreground">Mútuo com Sócio (Ângelo)</div>
                                                <div className="text-[11px] text-muted-foreground">Empréstimo com taxa subsidiada / quase zero</div>
                                            </div>
                                        </div>
                                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                            {showBalances ? `- ${formatCurrency(finalDebtSocioAngelo)}` : "••••"}
                                        </span>
                                    </div>
                                )}

                                {finalDebtFinimp > 0 && (
                                    <div className="p-3 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <div className="size-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center shrink-0">
                                                <Landmark className="size-3.5" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-foreground">FINIMP Bancário (Financiamento à Importação)</div>
                                                <div className="text-[11px] text-muted-foreground">Linha bancária de comércio exterior</div>
                                            </div>
                                        </div>
                                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                            {showBalances ? `- ${formatCurrency(finalDebtFinimp)}` : "••••"}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="p-3 rounded-lg bg-muted/20 border border-border flex items-center justify-between">
                                <div className="flex items-center gap-2 text-muted-foreground">
                                    <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                                    <span>Nenhuma dívida bancária ou mútuo contratado até o momento</span>
                                </div>
                                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                                    100% Capital Próprio
                                </span>
                            </div>
                        )}
                    </div>

                    {/* ── Grupo C: CONCILIAÇÃO HISTÓRICA DE CAPITAL ("Dinheiro Sumido") ── */}
                    <div className="space-y-2.5 pt-2 border-t border-border">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-primary">
                            <span className="flex items-center gap-1.5">
                                <Scale className="size-3.5" />
                                <span>3. Auditoria de Capital & Conciliação ("Dinheiro Sumido")</span>
                            </span>
                            <span className="font-mono font-semibold">
                                {showBalances ? formatCurrency(totalCapitalHistorico) : "••••"}
                            </span>
                        </div>

                        <div className="p-3 rounded-xl bg-muted/20 border border-border space-y-2">
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                                <strong>Fórmula de Alocação:</strong> Compara todo o capital entrado e gerado pela empresa <em>(Total Aporte Histórico + Lucro Histórico)</em> contra o <em>Total de Ativos</em> (caixa, estoque galpão, mar, recebíveis, créditos). Quanto mais próximo de zero, mais você sabe onde cada centavo da Novoon está alocado.
                            </p>

                            <div className="grid grid-cols-2 gap-2 p-2 rounded-lg bg-background border border-border font-mono text-[11px]">
                                <div>
                                    <span className="text-[10px] text-muted-foreground block">Aporte Histórico:</span>
                                    <span className="font-semibold text-foreground">{showBalances ? formatCurrency(finalAporteHistorico) : "••••"}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-muted-foreground block">(+) Lucro Histórico:</span>
                                    <span className="font-semibold text-foreground">{showBalances ? formatCurrency(finalLucroHistorico) : "••••"}</span>
                                </div>
                                <div className="col-span-2 pt-1 border-t border-border/40 flex justify-between">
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
                                <div className="p-2.5 rounded-lg bg-muted/40 border border-dashed border-border text-center text-muted-foreground">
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
                                            <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                                {showBalances ? `- ${formatCurrency(Math.abs(capitalAllocationDiff))}` : "••••"}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-rose-600/90 dark:text-rose-400/90">
                                            Há {showBalances ? formatCurrency(Math.abs(capitalAllocationDiff)) : "valores"} originados de aportes e lucros que não constam alocados nos ativos mapeados da empresa.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-start gap-2">
                                    <TrendingUp className="size-4 text-cyan-500 shrink-0 mt-0.5" />
                                    <div className="w-full">
                                        <div className="flex justify-between items-center">
                                            <span className="font-bold text-cyan-700 dark:text-cyan-300 text-xs">
                                                Superávit de Ativos sobre Capital Histórico
                                            </span>
                                            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">
                                                {showBalances ? `+ ${formatCurrency(capitalAllocationDiff)}` : "••••"}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-cyan-600/90 dark:text-cyan-400/90">
                                            Os ativos identificados superam o capital registrado em {showBalances ? formatCurrency(capitalAllocationDiff) : "••••"}.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Consolidação Final ── */}
                    <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground">Patrimônio Líquido Real</div>
                            <div className="text-[11px] text-muted-foreground">
                                Ativos Totais ({showBalances ? formatCurrency(totalAtivos) : "••••"}) menos Dívidas ({showBalances ? (totalDividas > 0 ? formatCurrency(totalDividas) : "R$ 0,00") : "••••"})
                            </div>
                        </div>
                        <span className="font-mono font-black text-base text-emerald-600 dark:text-emerald-400">
                            {showBalances ? formatCurrency(patrimonioLiquido) : "••••"}
                        </span>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        size="sm"
                        className="h-8 px-4 text-xs font-semibold rounded-lg cursor-pointer"
                        onClick={onClose}
                    >
                        Fechar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
