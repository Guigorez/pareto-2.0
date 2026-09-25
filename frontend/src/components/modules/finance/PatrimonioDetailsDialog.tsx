"use client";

import React from "react";
import { Layers, Building2, Package, Truck, ShoppingCart, Users, CreditCard, Landmark, CheckCircle2 } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
    showBalances,
}: PatrimonioDetailsDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[540px] text-foreground max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                        <Layers className="size-4 text-primary" />
                        <span>Balanço Patrimonial Gerencial</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Demonstrativo analítico de origem e aplicação do capital operacional.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-3 space-y-4 text-xs">
                    {/* ── Grupo A: ATIVOS ── */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            <span>1. Ativos da Empresa</span>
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
                                    <div className="text-[11px] text-muted-foreground">{accountsCount} contas bancárias ativas</div>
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
                                    <div className="text-[11px] text-muted-foreground">Fábricas na China e contêineres no mar</div>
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
                                    <div className="font-semibold text-foreground">Estoque Ativo Físico</div>
                                    <div className="text-[11px] text-muted-foreground">Mercadoria no galpão para pronta entrega</div>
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
