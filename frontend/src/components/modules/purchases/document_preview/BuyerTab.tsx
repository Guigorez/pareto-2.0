'use client';

import { BareButton } from "@/components/ui/button"
import React from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BuyerProfile, BUYER_PRESETS } from './types_and_helpers';

export interface BuyerTabProps {
    docType: 'proforma' | 'commercial-invoice' | 'packing-list' | 'mold';
    buyerData: BuyerProfile;
    setBuyerData: React.Dispatch<React.SetStateAction<BuyerProfile>>;
}

export function BuyerTab({ docType, buyerData, setBuyerData }: BuyerTabProps) {
    return (
        <div className="space-y-4 motion-safe:animate-enter-smooth">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Empresa Compradora (Buyer / Consignee)
                </Label>
                <BareButton
                    type="button"
                    onClick={() => setBuyerData(docType === 'mold' ? { ...BUYER_PRESETS[1] } : { ...BUYER_PRESETS[0] })}
                    className="group text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97]"
                    title="Restaurar valores padrão"
                >
                    <RotateCcw className="w-3 h-3 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45" />
                    Restaurar padrão
                </BareButton>
            </div>

            {/* Presets Grid */}
            <div className="grid grid-cols-2 gap-2">
                {BUYER_PRESETS.map(p => (
                    <BareButton
                        key={p.id}
                        type="button"
                        onClick={() => setBuyerData({ ...p })}
                        className={cn(
                            "p-2.5 rounded-lg border text-left cursor-pointer flex flex-col justify-between motion-safe:transition-[background-color,border-color,color,box-shadow,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]",
                            buyerData.tax_id === p.tax_id
                                ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 text-blue-950 dark:text-blue-100 ring-1 ring-blue-500 shadow-xs"
                                : "border-border bg-card hover:bg-muted hover:border-foreground/20 text-muted-foreground"
                        )}
                    >
                        <div className="font-bold text-[11px] truncate">{p.label}</div>
                        <div className="text-[10px] opacity-80 mt-1">CNPJ: {p.tax_id}</div>
                    </BareButton>
                ))}
            </div>

            <div className="pt-2 border-t space-y-3">
                <div className="font-semibold text-foreground text-xs">Campos Editáveis do Comprador</div>
                
                <div className="space-y-1">
                    <Label htmlFor="buyer_company" className="text-[11px]">Razão Social</Label>
                    <Input
                        id="buyer_company"
                        value={buyerData.company_name}
                        onChange={e => setBuyerData({ ...buyerData, company_name: e.target.value })}
                        className="h-8 text-xs"
                    />
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                        <Label htmlFor="buyer_tax" className="text-[11px]">CNPJ / Tax ID</Label>
                        <Input
                            id="buyer_tax"
                            value={buyerData.tax_id}
                            onChange={e => setBuyerData({ ...buyerData, tax_id: e.target.value })}
                            className="h-8 text-xs"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="buyer_phone" className="text-[11px]">Telefone</Label>
                        <Input
                            id="buyer_phone"
                            value={buyerData.phone}
                            onChange={e => setBuyerData({ ...buyerData, phone: e.target.value })}
                            className="h-8 text-xs"
                        />
                    </div>
                </div>

                <div className="space-y-1">
                    <Label htmlFor="buyer_email" className="text-[11px]">E-mail</Label>
                    <Input
                        id="buyer_email"
                        value={buyerData.email}
                        onChange={e => setBuyerData({ ...buyerData, email: e.target.value })}
                        className="h-8 text-xs"
                    />
                </div>

                <div className="space-y-1">
                    <Label htmlFor="buyer_add1" className="text-[11px]">Endereço (Rua, Número, Sala)</Label>
                    <Input
                        id="buyer_add1"
                        value={buyerData.address_line1}
                        onChange={e => setBuyerData({ ...buyerData, address_line1: e.target.value })}
                        className="h-8 text-xs"
                    />
                </div>

                <div className="space-y-1">
                    <Label htmlFor="buyer_add2" className="text-[11px]">Cidade, Estado, País, CEP</Label>
                    <Input
                        id="buyer_add2"
                        value={buyerData.address_line2}
                        onChange={e => setBuyerData({ ...buyerData, address_line2: e.target.value })}
                        className="h-8 text-xs"
                    />
                </div>
            </div>
        </div>
    );
}
