"use client";

import React, { useState } from "react";
import { Store, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { formatCurrency, parsePtBrNumber, cn } from "@/lib/utils";
import {
    ANIMOSHOP_PORTFOLIO_FIELDS,
    SPEC_ANIMOSHOP_PORTFOLIO,
    computeAnimoshopView,
    type AnimoshopPortfolio,
} from "@/lib/finance/patrimonio";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    portfolio: AnimoshopPortfolio;
    onSave: (portfolio: AnimoshopPortfolio) => void;
}

type FormState = Record<keyof AnimoshopPortfolio, string>;

const toForm = (p: AnimoshopPortfolio): FormState =>
    Object.fromEntries(ANIMOSHOP_PORTFOLIO_FIELDS.map((f) => [f.key, String(p[f.key])])) as FormState;

const fromForm = (f: FormState): AnimoshopPortfolio =>
    Object.fromEntries(ANIMOSHOP_PORTFOLIO_FIELDS.map((d) => [d.key, parsePtBrNumber(f[d.key])])) as unknown as AnimoshopPortfolio;

function PortfolioForm({ onClose, portfolio, onSave }: Omit<Props, "isOpen">) {
    const [form, setForm] = useState<FormState>(() => toForm(portfolio));
    const preview = computeAnimoshopView(fromForm(form));
    const groups = Array.from(new Set(ANIMOSHOP_PORTFOLIO_FIELDS.map((f) => f.group)));

    return (
        <>
            <DialogHeader>
                <DialogTitle className="text-base font-bold font-display flex items-center gap-2">
                    <Store className="size-4 text-primary" /> Carteira Novoon na AnimoShop
                </DialogTitle>
                <DialogDescription className="text-xs">
                    Crédito intercompany = vendas − frete interno − repasses devolvidos. PL = aporte − devolvido − perdas.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 py-2 max-h-[60vh] overflow-y-auto pr-1">
                {groups.map((group) => (
                    <div key={group} className="space-y-2 p-3 rounded-lg bg-muted/30 border border-border">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{group}</span>
                        {ANIMOSHOP_PORTFOLIO_FIELDS.filter((f) => f.group === group).map((f) => (
                            <div key={f.key} className="space-y-1">
                                <Label htmlFor={`animo-${f.key}`} className="text-[10px] font-semibold text-foreground">
                                    {f.label}
                                </Label>
                                <Input
                                    id={`animo-${f.key}`}
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0,00"
                                    value={form[f.key]}
                                    onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                                    className="font-mono text-xs h-8"
                                />
                            </div>
                        ))}
                    </div>
                ))}

                <div className="p-2.5 rounded-lg bg-background border border-border space-y-1 text-[11px] font-mono">
                    <div className="flex justify-between text-muted-foreground">
                        <span>Ativos na AnimoShop:</span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(preview.totalAssets)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                        <span>PL remanescente esperado:</span>
                        <span className="font-semibold text-foreground">{formatCurrency(preview.expectedEquity)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-border/50 font-bold text-xs">
                        <span>Diferença:</span>
                        <span
                            className={cn(
                                Math.abs(preview.reconciliationDiff) < 1
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400",
                            )}
                        >
                            {formatCurrency(preview.reconciliationDiff)}
                        </span>
                    </div>
                </div>
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between w-full pt-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 text-xs text-muted-foreground"
                    onClick={() => setForm(toForm(SPEC_ANIMOSHOP_PORTFOLIO))}
                >
                    <RotateCcw className="size-3 mr-1" /> Valores da especificação
                </Button>
                <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        className="h-8 px-4 text-xs font-semibold"
                        onClick={() => {
                            onSave(fromForm(form));
                            onClose();
                        }}
                    >
                        Salvar carteira
                    </Button>
                </div>
            </DialogFooter>
        </>
    );
}

export function EditAnimoshopPortfolioDialog(props: Props) {
    if (!props.isOpen) return null;
    return (
        <Dialog open={props.isOpen} onOpenChange={(o) => !o && props.onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[520px] text-foreground">
                <PortfolioForm {...props} />
            </DialogContent>
        </Dialog>
    );
}
