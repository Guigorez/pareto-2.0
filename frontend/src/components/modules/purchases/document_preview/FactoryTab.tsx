'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from '@/components/ui/badge';
import { Wrench, ExternalLink, Factory, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MoldFactory, SupplierFactory } from '@/api/factory';

export interface FactoryTabProps {
    docType: 'proforma' | 'commercial-invoice' | 'packing-list' | 'mold';
    availableMoldFactories: MoldFactory[];
    selectedMoldFactoryId: number | string | null;
    applyMoldFactory: (mf: MoldFactory) => void;
    availableFactories: SupplierFactory[];
    selectedFactoryId: number | string | null;
    applySupplierFactory: (f: SupplierFactory) => void;
    shipperName: string;
    setShipperName: (v: string) => void;
    moldLogoUrl: string;
    setMoldLogoUrl: (v: string) => void;
    effectiveMoldLogo: string;
    shipperAddress: string;
    setShipperAddress: (v: string) => void;
    shipperContact: string;
    setShipperContact: (v: string) => void;
    shipperEmail: string;
    setShipperEmail: (v: string) => void;
    beneficiaryName: string;
    setBeneficiaryName: (v: string) => void;
    beneficiaryAddress: string;
    setBeneficiaryAddress: (v: string) => void;
    beneficiaryAccount: string;
    setBeneficiaryAccount: (v: string) => void;
    swiftCode: string;
    setSwiftCode: (v: string) => void;
    beneficiaryBank: string;
    setBeneficiaryBank: (v: string) => void;
    beneficiaryBankAddress: string;
    setBeneficiaryBankAddress: (v: string) => void;
    bankCode: string;
    setBankCode: (v: string) => void;
    branchCode: string;
    setBranchCode: (v: string) => void;
    signatoryCompany: string;
    setSignatoryCompany: (v: string) => void;
    signatory1: string;
    setSignatory1: (v: string) => void;
    signatory2: string;
    setSignatory2: (v: string) => void;
    handleSaveFactoryTemplate: () => void;
}

export function FactoryTab({
    docType,
    availableMoldFactories,
    selectedMoldFactoryId,
    applyMoldFactory,
    availableFactories,
    selectedFactoryId,
    applySupplierFactory,
    shipperName,
    setShipperName,
    moldLogoUrl,
    setMoldLogoUrl,
    effectiveMoldLogo,
    shipperAddress,
    setShipperAddress,
    shipperContact,
    setShipperContact,
    shipperEmail,
    setShipperEmail,
    beneficiaryName,
    setBeneficiaryName,
    beneficiaryAddress,
    setBeneficiaryAddress,
    beneficiaryAccount,
    setBeneficiaryAccount,
    swiftCode,
    setSwiftCode,
    beneficiaryBank,
    setBeneficiaryBank,
    beneficiaryBankAddress,
    setBeneficiaryBankAddress,
    bankCode,
    setBankCode,
    branchCode,
    setBranchCode,
    signatoryCompany,
    setSignatoryCompany,
    signatory1,
    setSignatory1,
    signatory2,
    setSignatory2,
    handleSaveFactoryTemplate,
}: FactoryTabProps) {
    return (
        <div className="space-y-4 motion-safe:animate-enter-smooth">
            {/* Mold Factory Selector from Catalog */}
            {docType === 'mold' ? (
                <div className="space-y-2 pb-3 border-b">
                    <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Wrench className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                            Fornecedor de Moldes (Catálogo)
                        </Label>
                        <span className="text-[10px] text-muted-foreground font-medium">
                            {availableMoldFactories.length} cadastrada(s)
                        </span>
                    </div>

                    {availableMoldFactories.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2">
                            {availableMoldFactories.map(mf => {
                                const isSelected = selectedMoldFactoryId === mf.id || shipperName === mf.seller_name || shipperName === mf.name;
                                return (
                                    <BareButton
                                        key={mf.id}
                                        type="button"
                                        onClick={() => applyMoldFactory(mf)}
                                        className={cn(
                                            "p-2 rounded-lg border text-left cursor-pointer flex items-center justify-between gap-2.5 motion-safe:transition-[background-color,border-color,color,box-shadow,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]",
                                            isSelected
                                                ? "border-purple-500 bg-purple-50/60 dark:bg-purple-950/40 text-purple-950 dark:text-purple-100 ring-1 ring-purple-500 shadow-xs"
                                                : "border-border bg-card hover:bg-muted hover:border-foreground/20 text-muted-foreground"
                                        )}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-10 h-8 rounded border border-border/80 bg-white flex items-center justify-center p-0.5 shrink-0 overflow-hidden shadow-2xs">
                                                {mf.logo_url ? (
                                                    <img src={mf.logo_url} alt="" className="max-h-full max-w-full object-contain" />
                                                ) : (
                                                    <span className="font-bold text-[10px] text-purple-700">{(mf.name || 'M').charAt(0).toUpperCase()}</span>
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-[11px] truncate flex items-center gap-1.5">
                                                    <span className="truncate">{mf.name}</span>
                                                    {isSelected && (
                                                        <Badge variant="success" size="xs" className="uppercase tracking-wider">
                                                            Ativo
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-[10px] opacity-80 truncate">
                                                    Seller: {mf.seller_name || '—'}
                                                </div>
                                                {mf.beneficiary_bank && (
                                                    <div className="text-[10px] opacity-70 truncate font-mono">
                                                        {mf.beneficiary_bank} {mf.swift_code ? `· ${mf.swift_code}` : ''}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </BareButton>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="p-3 border rounded-lg bg-muted/30 text-center text-[11px] text-muted-foreground">
                            Nenhuma fábrica de molde cadastrada no catálogo.
                        </div>
                    )}

                    <div className="pt-1 flex items-center justify-between text-[11px]">
                        <a
                            href="/compras/fabricas?tab=moldes"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group text-purple-600 hover:text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-1 font-medium motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                            <ExternalLink className="w-3 h-3" />
                            Gerenciar ou cadastrar ferramentarias na página de Moldes
                        </a>
                    </div>
                </div>
            ) : (
                /* Supplier Factory Selector from Catalog */
                availableFactories.length > 0 && (
                    <div className="space-y-2 pb-3 border-b">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Factory className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                Fábrica do Fornecedor (Catálogo)
                            </Label>
                            <span className="text-[10px] text-muted-foreground font-medium">
                                {availableFactories.length} cadastrada(s)
                            </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {availableFactories.map(f => {
                                const isSelected = selectedFactoryId === f.id || shipperName === f.shipper_name || shipperName === f.name;
                                return (
                                    <BareButton
                                        key={f.id}
                                        type="button"
                                        onClick={() => applySupplierFactory(f)}
                                        className={cn(
                                            "p-2.5 rounded-lg border text-left cursor-pointer flex flex-col justify-between motion-safe:transition-[background-color,border-color,color,box-shadow,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]",
                                            isSelected
                                                ? "border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 ring-1 ring-blue-500 shadow-xs"
                                                : "border-border bg-card hover:bg-muted hover:border-foreground/20 text-muted-foreground"
                                        )}
                                    >
                                        <div className="font-bold text-[11px] truncate flex items-center justify-between">
                                            <span className="truncate">{f.name}</span>
                                            {isSelected && (
                                                <Badge variant="info" size="xs" className="uppercase tracking-wider">
                                                    Ativo
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="text-[10px] opacity-80 mt-1 truncate">
                                            Shipper: {f.shipper_name || '—'}
                                        </div>
                                        {f.shipper_contact && (
                                            <div className="text-[10px] opacity-70 mt-0.5 truncate">
                                                Tel: {f.shipper_contact}
                                            </div>
                                        )}
                                    </BareButton>
                                );
                            })}
                        </div>
                    </div>
                )
            )}

            <div className="space-y-3">
                <div className="font-semibold text-foreground text-xs">
                    {docType === 'mold' ? 'Seller de Moldes (Vendedor)' : 'Shipper (Remetente)'}
                </div>
                <div className="space-y-1">
                    <Label htmlFor="ship_name" className="text-[11px]">
                        {docType === 'mold' ? 'Seller Name (Vendedor de Moldes)' : 'Nome da Empresa (Shipper)'}
                    </Label>
                    <Input
                        id="ship_name"
                        value={shipperName}
                        onChange={e => setShipperName(e.target.value)}
                        className="h-8 text-xs font-semibold"
                    />
                </div>
                {docType === 'mold' && (
                    <div className="space-y-1 bg-muted/20 p-2.5 rounded-lg border border-border/70">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="mold_logo_in" className="text-[11px] font-medium flex items-center gap-1.5">
                                <Sparkles className="w-3 h-3 text-amber-600" />
                                Selo da Empresa (Logo)
                            </Label>
                            <div className="flex items-center gap-1.5">
                                <BareButton
                                    type="button"
                                    onClick={() => setMoldLogoUrl('/logos/aoja_logo.png')}
                                    className="text-[10px] text-purple-600 hover:text-purple-700 dark:text-purple-400 hover:underline font-medium cursor-pointer"
                                >
                                    Selo AOJA
                                </BareButton>
                                {moldLogoUrl && (
                                    <BareButton
                                        type="button"
                                        onClick={() => setMoldLogoUrl('')}
                                        className="text-[10px] text-muted-foreground hover:text-rose-600 cursor-pointer"
                                    >
                                        Limpar
                                    </BareButton>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Input
                                id="mold_logo_in"
                                value={moldLogoUrl}
                                onChange={e => setMoldLogoUrl(e.target.value)}
                                placeholder="/logos/aoja_logo.png ou https://..."
                                className="h-8 text-xs font-mono"
                            />
                            {effectiveMoldLogo && (
                                <div className="w-12 h-8 rounded border border-border/80 bg-white p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                                    <img src={effectiveMoldLogo} alt="Selo" className="max-h-full max-w-full object-contain" />
                                </div>
                            )}
                        </div>
                    </div>
                )}
                <div className="space-y-1">
                    <Label htmlFor="ship_addr" className="text-[11px]">Endereço (ADD)</Label>
                    <Input
                        id="ship_addr"
                        value={shipperAddress}
                        onChange={e => setShipperAddress(e.target.value)}
                        className="h-8 text-xs"
                    />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                        <Label htmlFor="ship_contact" className="text-[11px]">Contato</Label>
                        <Input
                            id="ship_contact"
                            value={shipperContact}
                            onChange={e => setShipperContact(e.target.value)}
                            className="h-8 text-xs"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="ship_mail" className="text-[11px]">E-mail</Label>
                        <Input
                            id="ship_mail"
                            value={shipperEmail}
                            onChange={e => setShipperEmail(e.target.value)}
                            className="h-8 text-xs"
                        />
                    </div>
                </div>
            </div>

            <div className="pt-2 border-t space-y-3">
                <div className="font-semibold text-foreground text-xs">Dados Bancários para Câmbio</div>
                <div className="space-y-1">
                    <Label htmlFor="bank_ben" className="text-[11px]">Beneficiary Name</Label>
                    <Input
                        id="bank_ben"
                        value={beneficiaryName}
                        onChange={e => setBeneficiaryName(e.target.value)}
                        className="h-8 text-xs font-mono font-bold"
                    />
                </div>
                <div className="space-y-1">
                    <Label htmlFor="bank_ben_addr" className="text-[11px]">Beneficiary Address</Label>
                    <Input
                        id="bank_ben_addr"
                        value={beneficiaryAddress}
                        onChange={e => setBeneficiaryAddress(e.target.value)}
                        className="h-8 text-xs"
                    />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                        <Label htmlFor="bank_acc" className="text-[11px]">Account Number (Conta)</Label>
                        <Input
                            id="bank_acc"
                            value={beneficiaryAccount}
                            onChange={e => setBeneficiaryAccount(e.target.value)}
                            className="h-8 text-xs font-mono"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="bank_swift" className="text-[11px]">Swift Code</Label>
                        <Input
                            id="bank_swift"
                            value={swiftCode}
                            onChange={e => setSwiftCode(e.target.value)}
                            className="h-8 text-xs font-mono font-bold"
                        />
                    </div>
                </div>
                <div className="space-y-1">
                    <Label htmlFor="bank_name" className="text-[11px]">Beneficiary Bank (Banco)</Label>
                    <Input
                        id="bank_name"
                        value={beneficiaryBank}
                        onChange={e => setBeneficiaryBank(e.target.value)}
                        className="h-8 text-xs"
                    />
                </div>
                <div className="space-y-1">
                    <Label htmlFor="bank_addr" className="text-[11px]">Beneficiary Bank Address</Label>
                    <Input
                        id="bank_addr"
                        value={beneficiaryBankAddress}
                        onChange={e => setBeneficiaryBankAddress(e.target.value)}
                        className="h-8 text-xs"
                    />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                        <Label htmlFor="bank_code_in" className="text-[11px]">Bank Code</Label>
                        <Input
                            id="bank_code_in"
                            value={bankCode}
                            onChange={e => setBankCode(e.target.value)}
                            placeholder="016"
                            className="h-8 text-xs font-mono font-bold"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="branch_code_in" className="text-[11px]">Branch Code</Label>
                        <Input
                            id="branch_code_in"
                            value={branchCode}
                            onChange={e => setBranchCode(e.target.value)}
                            placeholder="478"
                            className="h-8 text-xs font-mono font-bold"
                        />
                    </div>
                </div>
            </div>

            <div className="pt-2 border-t space-y-3">
                <div className="font-semibold text-foreground text-xs">Signatários & Assinatura</div>
                <div className="space-y-1">
                    <Label htmlFor="sig_comp" className="text-[11px]">Signatory Company</Label>
                    <Input
                        id="sig_comp"
                        value={signatoryCompany}
                        onChange={e => setSignatoryCompany(e.target.value)}
                        className="h-8 text-xs"
                    />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                        <Label htmlFor="sig_1" className="text-[11px]">Signatário 1</Label>
                        <Input
                            id="sig_1"
                            value={signatory1}
                            onChange={e => setSignatory1(e.target.value)}
                            className="h-8 text-xs"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="sig_2" className="text-[11px]">Signatário 2</Label>
                        <Input
                            id="sig_2"
                            value={signatory2}
                            onChange={e => setSignatory2(e.target.value)}
                            className="h-8 text-xs"
                        />
                    </div>
                </div>

                {/* Save as Factory Template Button */}
                <div className="pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSaveFactoryTemplate}
                        className="w-full text-xs gap-1.5 border-dashed hover:bg-muted font-medium cursor-pointer motion-safe:transition-[background-color,border-color,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99]"
                    >
                        <Factory className="w-3.5 h-3.5 text-primary" />
                        {docType === 'mold' ? 'Salvar Dados como Template do Molde' : 'Salvar Dados como Template da Fábrica'}
                    </Button>
                </div>
            </div>
        </div>
    );
}
