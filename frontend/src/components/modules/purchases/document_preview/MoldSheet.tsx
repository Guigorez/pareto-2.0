'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { MoldItemState, amountToWordsUSD, moldAmountToWordsUSD, formatMoldFullDate } from './types_and_helpers';

export interface MoldSheetProps {
    additionalInfoText: string;
    availableMoldFactories: any[];
    bankCode: string;
    beneficiaryAccount: string;
    beneficiaryAddress: string;
    beneficiaryBank: string;
    beneficiaryBankAddress: string;
    beneficiaryName: string;
    branchCode: string;
    buyerData: any;
    buyerReference: string;
    currency: string;
    customPaymentText: string;
    defaultMoldAdditionalInfo: any;
    defaultMoldPaymentText: any;
    dueDate: string;
    effectiveMoldLogo: any;
    invoiceNumber: string;
    issueDate: string;
    items: any[];
    moldItems: MoldItemState[];
    selectedMoldFactoryId: any;
    shipperAddress: string;
    shipperContact: string;
    shipperName: string;
    signatory1: string;
    signatory2: string;
    signatoryCompany: string;
    swiftCode: string;
    totalMoldAmount: any;
}

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
export function MoldSheet({
    additionalInfoText,
    availableMoldFactories,
    bankCode,
    beneficiaryAccount,
    beneficiaryAddress,
    beneficiaryBank,
    beneficiaryBankAddress,
    beneficiaryName,
    branchCode,
    buyerData,
    buyerReference,
    currency,
    customPaymentText,
    defaultMoldAdditionalInfo,
    defaultMoldPaymentText,
    dueDate,
    effectiveMoldLogo,
    invoiceNumber,
    issueDate,
    items,
    moldItems,
    selectedMoldFactoryId,
    shipperAddress,
    shipperContact,
    shipperName,
    signatory1,
    signatory2,
    signatoryCompany,
    swiftCode,
    totalMoldAmount,
}: MoldSheetProps) {
    return (
                                <div className="w-full max-w-[880px] origin-top bg-white text-zinc-900 shadow-xl border border-zinc-300 dark:border-zinc-700 rounded-sm p-6 sm:p-8 text-[11px] font-sans shrink-0 motion-safe:animate-enter-smooth motion-safe:transition-[box-shadow,transform] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:hover:shadow-2xl motion-reduce:transition-none motion-reduce:transform-none">
                                    {/* Document Title */}
                                    <div className="text-center font-bold text-[16px] tracking-wider text-zinc-950 mb-3 uppercase motion-safe:animate-enter-smooth [animation-delay:60ms]">
                                        PROFORMA INVOICE
                                    </div>

                                    {/* ── Header Section (Seller, Logo, Invoice Meta) ── */}
                                    <div className="grid grid-cols-12 border border-zinc-900 divide-x divide-zinc-900 mb-0">
                                        {/* Left: Seller Details (Cols 1-6) */}
                                        <div className="col-span-6 p-3 bg-white text-[10px] space-y-0.5 leading-snug motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/70">
                                            <div className="font-bold text-zinc-950">
                                                Seller: {shipperName || '—'}
                                            </div>
                                            <div className="text-zinc-950 whitespace-pre-line">
                                                Addres: {shipperAddress || '—'}
                                            </div>
                                            <div className="text-zinc-950">
                                                Tel/Mobile: {shipperContact || '—'}
                                            </div>
                                        </div>

                                        {/* Center: Seller Logo (Cols 7-8) */}
                                        <div className="col-span-2 flex items-center justify-center p-2 bg-white">
                                            {effectiveMoldLogo ? (
                                                <img
                                                    src={effectiveMoldLogo}
                                                    alt="Logo"
                                                    className="max-h-[50px] max-w-[95px] object-contain"
                                                    onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                                />
                                            ) : shipperName ? (
                                                <div className="text-center font-bold text-[10px] tracking-wider text-zinc-700 uppercase border border-zinc-300 rounded px-2 py-1">
                                                    {availableMoldFactories.find(f => f.id === selectedMoldFactoryId)?.name || shipperName}
                                                </div>
                                            ) : null}
                                        </div>

                                        {/* Right: Invoice Meta & Date (Cols 9-12) */}
                                        <div className="col-span-4 flex flex-col justify-between">
                                            <div className="flex flex-col items-end px-3 py-1 border-b border-zinc-900 text-[10px]">
                                                <span className="text-zinc-600 font-normal">Page</span>
                                                <span className="font-bold text-zinc-950">1 of 1</span>
                                            </div>
                                            <div className="grid grid-cols-2 divide-x divide-zinc-900 border-b border-zinc-900 text-[10px]">
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Invoice Number</div>
                                                    <div className="font-bold text-zinc-950 font-mono truncate min-h-[15px]">{invoiceNumber || '—'}</div>
                                                </div>
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Issue Date</div>
                                                    <div className="font-bold text-zinc-950">
                                                        {issueDate ? formatMoldFullDate(issueDate) : '—'}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 divide-x divide-zinc-900 text-[10px]">
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Buyer Reference</div>
                                                    <div className="font-bold text-zinc-950 truncate min-h-[15px]">{buyerReference || '—'}</div>
                                                </div>
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Due Date</div>
                                                    <div className="font-bold text-zinc-950">
                                                        {dueDate ? formatMoldFullDate(dueDate) : '—'}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 2: Buyer & Terms / Method of Payment ── */}
                                    <div className="grid grid-cols-12 border-x border-b border-zinc-900 divide-x divide-zinc-900 text-[10px]">
                                        {/* Buyer (Cols 1-6) */}
                                        <div className="col-span-6 p-3 bg-white space-y-0.5 text-[9.5px]">
                                            <div className="text-zinc-950 font-normal underline font-[Tahoma,sans-serif]">
                                                Buyer
                                            </div>
                                            <div className="font-bold text-zinc-950 underline leading-snug font-['Trebuchet_MS',sans-serif]">
                                                {buyerData.company_name} Tax ID: CNPJ: {buyerData.tax_id}
                                            </div>
                                            <div className="font-bold text-zinc-950 underline leading-snug font-['Trebuchet_MS',sans-serif]">
                                                {buyerData.address_line1}{buyerData.address_line2 ? ` ${buyerData.address_line2}` : ''}
                                            </div>
                                            <a
                                                href={buyerData.email ? `mailto:${buyerData.email}` : undefined}
                                                className="text-[#0562c1] underline font-normal leading-snug font-[Tahoma,sans-serif] block cursor-pointer motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#044ea0]"
                                            >
                                                Tel: {buyerData.phone ? (buyerData.phone.includes('Bruno') ? buyerData.phone.replace(/^Tel:\s*/i, '') : `Bruno Pena ${buyerData.phone.replace(/^Tel:\s*/i, '')}`) : 'Bruno Pena +55 71 9132-0839'}{buyerData.email ? `/${buyerData.email}` : ''}
                                            </a>
                                        </div>

                                        {/* Terms / Method of Payment (Cols 7-12) */}
                                        <div className="col-span-6 p-3 bg-white">
                                            <div className="text-[10px] text-zinc-800 font-normal mb-1">Terms / Method of Payment</div>
                                            <div className="font-bold text-zinc-950 whitespace-pre-line text-[9.5px] leading-relaxed">
                                                {customPaymentText || defaultMoldPaymentText}
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 3: Mold Product Table ── */}
                                    <div className="border-x border-b border-zinc-900">
                                        {/* Table Headers */}
                                        <div className="grid grid-cols-[12%_15%_41%_8%_8%_8%_8%] bg-white text-zinc-800 font-normal text-[10px] border-b border-zinc-900 divide-x divide-zinc-900 text-center py-1 motion-safe:animate-enter-smooth [animation-delay:90ms]">
                                            <div>Product Code</div>
                                            <div>Reference Photos</div>
                                            <div>Goods Description</div>
                                            <div>Unit Quantity</div>
                                            <div>Unit Type</div>
                                            <div>Price</div>
                                            <div>Amount</div>
                                        </div>

                                        {/* Items */}
                                        <div className="divide-y divide-zinc-900">
                                            {moldItems.map((item, idx) => (
                                                <div key={item.id || idx} className="group/row grid grid-cols-[12%_15%_41%_8%_8%_8%_8%] divide-x divide-zinc-900 items-stretch min-h-[55px] text-[10px] motion-safe:animate-enter-smooth motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80" style={{ animationDelay: `${Math.min(idx, 8) * 30 + 120}ms` }}>
                                                    <div className="flex items-center justify-center p-2 font-bold text-zinc-950 text-center">
                                                        {item.product_code || ''}
                                                    </div>
                                                    <div className="flex items-center justify-center p-1 bg-white">
                                                        <img
                                                            src="/logos/mold_tool_photo.png"
                                                            alt="Mold Tool"
                                                            className="max-h-[50px] max-w-[75px] object-contain motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/row:scale-[1.04]"
                                                            onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                                        />
                                                    </div>
                                                    <div className="p-2 text-center flex items-center justify-center text-[9.5px] text-zinc-950 leading-tight">
                                                        {item.description}
                                                    </div>
                                                    <div className="p-2 text-center flex items-center justify-center font-normal text-zinc-950">
                                                        {item.quantity}
                                                    </div>
                                                    <div className="p-2 text-center flex items-center justify-center text-zinc-800">
                                                        {item.unit_type || 'mold'}
                                                    </div>
                                                    <div className="p-2 flex items-center justify-between font-mono text-zinc-950 px-2">
                                                        <span>$</span>
                                                        <span>{item.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                    </div>
                                                    <div className="p-2 flex items-center justify-between font-mono text-zinc-950 px-2">
                                                        <span>$</span>
                                                        <span>{item.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                    </div>
                                                </div>
                                            ))}

                                            {/* 3 Filler Rows */}
                                            {Array.from({ length: 3 }).map((_, fIdx) => (
                                                <div key={`filler-${fIdx}`} className="grid grid-cols-[12%_15%_41%_8%_8%_8%_8%] divide-x divide-zinc-900 items-stretch h-[24px] text-[10px]">
                                                    <div></div>
                                                    <div></div>
                                                    <div></div>
                                                    <div></div>
                                                    <div></div>
                                                    <div></div>
                                                    <div className="flex items-center justify-between font-mono text-zinc-950 px-2">
                                                        <span>$</span>
                                                        <span>-</span>
                                                    </div>
                                                </div>
                                            ))}

                                            {/* Total This Page */}
                                            <div className="grid grid-cols-[92%_8%] divide-x divide-zinc-900 bg-white border-t border-zinc-900 py-1 text-[10px] motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80">
                                                <div className="px-3 text-left font-normal text-zinc-900 flex items-center justify-start font-[Tahoma,sans-serif]">Total This Page</div>
                                                <div className="text-right font-mono font-bold text-zinc-950 flex items-center justify-between px-2">
                                                    <span>$</span>
                                                    <span>{totalMoldAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                </div>
                                            </div>

                                            {/* Consignment Total */}
                                            <div className="grid grid-cols-[92%_8%] divide-x divide-zinc-900 bg-white border-t border-zinc-900 py-1 text-[10px] motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80">
                                                <div className="px-3 text-left font-normal text-zinc-900 flex items-center justify-start font-[Tahoma,sans-serif]">Consignment Total</div>
                                                <div className="text-right font-mono font-bold text-zinc-950 flex items-center justify-between px-2">
                                                    <span>$</span>
                                                    <span>{totalMoldAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 4: Additional Info & TOTAL / Words / Currency ── */}
                                    <div className="grid grid-cols-12 border-x border-b border-zinc-900 divide-x divide-zinc-900 text-[10px]">
                                        {/* Left: Additional Info (Cols 1-6) */}
                                        <div className="col-span-6 p-3 bg-white space-y-1">
                                            <div className="text-zinc-900 font-normal font-[Tahoma,sans-serif]">Additional Info</div>
                                            <div className="whitespace-pre-line text-[9.5px] leading-relaxed text-zinc-950 font-[Tahoma,sans-serif]">
                                                {additionalInfoText || defaultMoldAdditionalInfo}
                                            </div>
                                        </div>

                                        {/* Right: TOTAL, Words, Currency (Cols 7-12) */}
                                        <div className="col-span-6 flex flex-col justify-between">
                                            {/* TOTAL */}
                                            <div className="grid grid-cols-[1fr_auto] divide-x divide-zinc-900 border-b border-zinc-900 bg-white">
                                                <span className="px-3 py-1 font-bold text-zinc-950 text-[10px] font-['Trebuchet_MS',sans-serif]">TOTAL:</span>
                                                <span className="px-3 py-1 text-right font-mono font-bold text-zinc-950 text-[10px] min-w-[100px]">
                                                    $ {totalMoldAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>

                                            {/* Words */}
                                            <div className="p-2.5 border-b border-zinc-900 bg-white min-h-[40px] flex items-center">
                                                <div className="font-bold text-zinc-950 text-[9px] uppercase leading-snug font-['Trebuchet_MS',sans-serif]">
                                                    {moldAmountToWordsUSD(totalMoldAmount)}
                                                </div>
                                            </div>

                                            {/* Currency */}
                                            <div className="p-2 bg-white">
                                                <div className="text-zinc-900 font-normal font-[Tahoma,sans-serif]">Currency</div>
                                                <div className="font-bold text-zinc-950 font-['Trebuchet_MS',sans-serif]">{currency}</div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 5: Bank Details & Signatory ── */}
                                    <div className="grid grid-cols-12 border-x border-b border-zinc-900 divide-x divide-zinc-900 text-[10px]">
                                        {/* Left: Bank Details (Cols 1-6) */}
                                        <div className="col-span-6 p-3 bg-white space-y-1">
                                            <div className="text-zinc-900 font-normal mb-1 font-[Tahoma,sans-serif]">Bank Details</div>
                                            <div className="space-y-0.5 text-[9.5px] text-zinc-950 font-bold leading-relaxed font-sans">
                                                <div>Beneficiar Name : {beneficiaryName || shipperName || '—'}</div>
                                                <div>Beneficiary Account No.: {beneficiaryAccount || '—'}</div>
                                                <div>Beneficiary Address: {beneficiaryAddress || shipperAddress || '—'}</div>
                                                <div>Swift Code: {swiftCode || '—'}</div>
                                                <div>Beneficiary Bank: {beneficiaryBank || '—'}</div>
                                                <div>Beneficiary Bank&apos;s Address: {beneficiaryBankAddress || '—'}{bankCode ? ` Bank Code: ${bankCode}` : ''}</div>
                                                <div>Branch Code: {branchCode || '—'}</div>
                                            </div>
                                        </div>

                                        {/* Right: Signatory & Stamp Box (Cols 7-12) */}
                                        <div className="col-span-6 flex flex-col justify-between">
                                            <div>
                                                <div className="p-2 border-b border-zinc-900">
                                                    <div className="text-zinc-900 font-normal font-[Tahoma,sans-serif]">Signatory Company</div>
                                                    <div className="font-bold text-zinc-950 truncate min-h-[16px] font-['Trebuchet_MS',sans-serif]">{signatoryCompany || shipperName || '—'}</div>
                                                </div>

                                                <div className="p-2 border-b border-zinc-900">
                                                    <div className="text-zinc-900 font-normal font-[Tahoma,sans-serif]">Name of Authorized Signatory</div>
                                                    <div className="grid grid-cols-2 font-bold text-zinc-950 font-['Trebuchet_MS',sans-serif]">
                                                        <div>{signatory1 || '—'}</div>
                                                        <div className="text-right pr-6">{signatory2 || ''}</div>
                                                    </div>
                                                </div>

                                                <div className="p-2">
                                                    <div className="text-zinc-900 font-normal font-[Tahoma,sans-serif]">Signature</div>
                                                </div>
                                            </div>

                                            {/* Physical Stamp Box (clean blank space matching real template) */}
                                            <div className="min-h-[70px] bg-white"></div>
                                        </div>
                                    </div>
                                </div>
    );
}
