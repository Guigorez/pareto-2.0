'use client';

import { Textarea } from "@/components/ui/textarea"
import { BareButton } from "@/components/ui/button"
import React from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { RotateCcw } from 'lucide-react';

export interface ShippingTabProps {
    docType: 'proforma' | 'commercial-invoice' | 'packing-list' | 'mold';
    invoiceNumber: string;
    setInvoiceNumber: (v: string) => void;
    buyerReference: string;
    setBuyerReference: (v: string) => void;
    issueDate: string;
    setIssueDate: (v: string) => void;
    dueDate: string;
    setDueDate: (v: string) => void;
    // Mold specific
    installmentLabel: string;
    setInstallmentLabel: (v: string) => void;
    contractValue: number | '';
    setContractValue: (v: number | '') => void;
    customPaymentText: string;
    setCustomPaymentText: (v: string) => void;
    defaultMoldPaymentText: string;
    additionalInfoText: string;
    setAdditionalInfoText: (v: string) => void;
    defaultMoldAdditionalInfo: string;
    // Non-mold specific
    portOfLoading: string;
    setPortOfLoading: (v: string) => void;
    portOfDischarge: string;
    setPortOfDischarge: (v: string) => void;
    methodOfDispatch: string;
    setMethodOfDispatch: (v: string) => void;
    typeOfShipment: string;
    setTypeOfShipment: (v: string) => void;
    incoterm: string;
    setIncoterm: (v: string) => void;
    leadTime: string;
    setLeadTime: (v: string) => void;
    deliveryDate: string;
    setDeliveryDate: (v: string) => void;
    totalAmount: number;
    pctPrimeiro: number;
    setPctPrimeiro: (v: number) => void;
    pctSegundo: number;
    setPctSegundo: (v: number) => void;
    formattedPaymentText: string;
}

export function ShippingTab({
    docType,
    invoiceNumber,
    setInvoiceNumber,
    buyerReference,
    setBuyerReference,
    issueDate,
    setIssueDate,
    dueDate,
    setDueDate,
    installmentLabel,
    setInstallmentLabel,
    contractValue,
    setContractValue,
    customPaymentText,
    setCustomPaymentText,
    defaultMoldPaymentText,
    additionalInfoText,
    setAdditionalInfoText,
    defaultMoldAdditionalInfo,
    portOfLoading,
    setPortOfLoading,
    portOfDischarge,
    setPortOfDischarge,
    methodOfDispatch,
    setMethodOfDispatch,
    typeOfShipment,
    setTypeOfShipment,
    incoterm,
    setIncoterm,
    leadTime,
    setLeadTime,
    deliveryDate,
    setDeliveryDate,
    totalAmount,
    pctPrimeiro,
    setPctPrimeiro,
    pctSegundo,
    setPctSegundo,
    formattedPaymentText,
}: ShippingTabProps) {
    return (
        <div className="space-y-4 origin-top motion-safe:animate-enter-smooth">
            {docType === 'mold' ? (
                <div className="space-y-4">
                    <div className="space-y-3">
                        <div className="font-semibold text-foreground text-xs">Identificação do Contrato de Moldes</div>
                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="inv_num" className="text-[11px]">Invoice Number (Nº Fatura)</Label>
                                <Input
                                    id="inv_num"
                                    value={invoiceNumber}
                                    onChange={e => setInvoiceNumber(e.target.value)}
                                    placeholder="AO200826/03"
                                    className="h-8 text-xs font-mono font-bold motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="buy_ref" className="text-[11px]">Buyer Reference</Label>
                                <Input
                                    id="buy_ref"
                                    value={buyerReference}
                                    onChange={e => setBuyerReference(e.target.value)}
                                    placeholder="Vazio ou Ref do Comprador"
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="issue_dt" className="text-[11px]">Issue Date (Emissão)</Label>
                                <Input
                                    id="issue_dt"
                                    type="date"
                                    value={issueDate}
                                    onChange={e => setIssueDate(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="due_dt" className="text-[11px]">Due Date (Vencimento)</Label>
                                <Input
                                    id="due_dt"
                                    type="date"
                                    value={dueDate}
                                    onChange={e => setDueDate(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-2 border-t space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="font-semibold text-foreground text-xs">Condições de Pagamento / Parcelamento</div>
                            <BareButton
                                type="button"
                                onClick={() => setCustomPaymentText('')}
                                className="group text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium motion-safe:transition-[color,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97]"
                            >
                                <RotateCcw className="w-2.5 h-2.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45" />
                                Restaurar texto padrão
                            </BareButton>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="inst_label" className="text-[11px]">Identificação da Parcela</Label>
                                <Input
                                    id="inst_label"
                                    value={installmentLabel}
                                    onChange={e => setInstallmentLabel(e.target.value)}
                                    placeholder="SECOND INSTALLMENT"
                                    className="h-8 text-xs font-semibold motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="cont_val" className="text-[11px]">Valor Total Contrato USD</Label>
                                <Input
                                    id="cont_val"
                                    type="number"
                                    step="0.01"
                                    value={contractValue}
                                    onChange={e => setContractValue(e.target.value ? parseFloat(e.target.value) : '')}
                                    placeholder="144364.40"
                                    className="h-8 text-xs font-mono font-semibold motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="pay_custom" className="text-[11px]">Terms / Method of Payment (Texto na Folha)</Label>
                            <Textarea
                                id="pay_custom"
                                rows={4}
                                placeholder={defaultMoldPaymentText}
                                value={customPaymentText}
                                onChange={e => setCustomPaymentText(e.target.value)}
                                className="w-full text-xs p-2 rounded-md border border-input bg-transparent resize-none font-mono leading-relaxed motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                            />
                        </div>
                    </div>

                    <div className="pt-2 border-t space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="font-semibold text-foreground text-xs">Informações Adicionais (Additional Info)</div>
                            <BareButton
                                type="button"
                                onClick={() => setAdditionalInfoText('')}
                                className="group text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium motion-safe:transition-[color,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97]"
                            >
                                <RotateCcw className="w-2.5 h-2.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45" />
                                Restaurar texto padrão
                            </BareButton>
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="add_info_custom" className="text-[11px]">Additional Info / Amendment (Texto na Folha)</Label>
                            <Textarea
                                id="add_info_custom"
                                rows={3}
                                placeholder={defaultMoldAdditionalInfo}
                                value={additionalInfoText}
                                onChange={e => setAdditionalInfoText(e.target.value)}
                                className="w-full text-xs p-2 rounded-md border border-input bg-transparent resize-none font-mono leading-relaxed motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                            />
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="space-y-3">
                        <div className="font-semibold text-foreground text-xs">Identificação do Documento</div>
                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="inv_num" className="text-[11px]">Invoice Number (Nº Fatura)</Label>
                                <Input
                                    id="inv_num"
                                    value={invoiceNumber}
                                    onChange={e => setInvoiceNumber(e.target.value)}
                                    placeholder="Vazio (preenchido pela fábrica)"
                                    className="h-8 text-xs font-mono font-bold motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="buy_ref" className="text-[11px]">Buyer Reference</Label>
                                <Input
                                    id="buy_ref"
                                    value={buyerReference}
                                    onChange={e => setBuyerReference(e.target.value)}
                                    placeholder="Vazio (preenchido pela fábrica)"
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="issue_dt" className="text-[11px]">Issue Date (Emissão)</Label>
                                <Input
                                    id="issue_dt"
                                    type="date"
                                    value={issueDate}
                                    onChange={e => setIssueDate(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="due_dt" className="text-[11px]">Due Date (Vencimento)</Label>
                                <Input
                                    id="due_dt"
                                    type="date"
                                    value={dueDate}
                                    onChange={e => setDueDate(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-2 border-t space-y-3">
                        <div className="font-semibold text-foreground text-xs">Rota Logística & Prazos</div>
                        
                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="pol" className="text-[11px]">Port of Loading (Origem)</Label>
                                <Input
                                    id="pol"
                                    value={portOfLoading}
                                    onChange={e => setPortOfLoading(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="pod" className="text-[11px]">Port of Discharge (Destino BR)</Label>
                                <Input
                                    id="pod"
                                    value={portOfDischarge}
                                    onChange={e => setPortOfDischarge(e.target.value)}
                                    className="h-8 text-xs font-semibold motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="dispatch_method" className="text-[11px]">Method</Label>
                                <Input
                                    id="dispatch_method"
                                    value={methodOfDispatch}
                                    onChange={e => setMethodOfDispatch(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="ship_type" className="text-[11px]">Type</Label>
                                <Input
                                    id="ship_type"
                                    value={typeOfShipment}
                                    onChange={e => setTypeOfShipment(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="incoterm_in" className="text-[11px]">Incoterm</Label>
                                <Input
                                    id="incoterm_in"
                                    value={incoterm}
                                    onChange={e => setIncoterm(e.target.value)}
                                    className="h-8 text-xs font-bold motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="lead_time_in" className="text-[11px]">Lead Time</Label>
                                <Input
                                    id="lead_time_in"
                                    value={leadTime}
                                    onChange={e => setLeadTime(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="delivery_dt" className="text-[11px]">Delivery Date</Label>
                                <Input
                                    id="delivery_dt"
                                    value={deliveryDate}
                                    onChange={e => setDeliveryDate(e.target.value)}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-2 border-t space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="font-semibold text-foreground text-xs">Condições de Pagamento</div>
                            <span className="text-[10px] text-muted-foreground">Total: USD {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="pct1" className="text-[11px]">% Primeiro (Sinal)</Label>
                                <Input
                                    id="pct1"
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={pctPrimeiro}
                                    onChange={e => {
                                        const val = Number(e.target.value);
                                        setPctPrimeiro(val);
                                        if (!isNaN(val) && val >= 0 && val <= 100) {
                                            setPctSegundo(100 - val);
                                        }
                                    }}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="pct2" className="text-[11px]">% Segundo (Saldo)</Label>
                                <Input
                                    id="pct2"
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={pctSegundo}
                                    onChange={e => {
                                        const val = Number(e.target.value);
                                        setPctSegundo(val);
                                        if (!isNaN(val) && val >= 0 && val <= 100) {
                                            setPctPrimeiro(100 - val);
                                        }
                                    }}
                                    className="h-8 text-xs motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="pay_custom" className="text-[11px]">Texto do Pagamento (Override Manual)</Label>
                            <Textarea
                                id="pay_custom"
                                rows={2}
                                placeholder={formattedPaymentText}
                                value={customPaymentText}
                                onChange={e => setCustomPaymentText(e.target.value)}
                                className="w-full text-xs p-2 rounded-md border border-input bg-transparent resize-none font-mono motion-safe:transition-[border-color,box-shadow,background-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-foreground/25"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
