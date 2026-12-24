'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { amountToWordsUSD, moldAmountToWordsUSD, formatMoldFullDate } from './types_and_helpers';

export interface ProformaSheetProps {
    beneficiaryAccount: string;
    beneficiaryAddress: string;
    beneficiaryBank: string;
    beneficiaryBankAddress: string;
    beneficiaryName: string;
    buyerData: any;
    buyerReference: string;
    currency: string;
    deliveryDate: string;
    dueDate: string;
    formatEnglishDate: any;
    formattedPaymentText: any;
    incoterm: string;
    invoiceNumber: string;
    issueDate: string;
    items: any[];
    leadTime: string;
    methodOfDispatch: string;
    mfgAddress: string;
    mfgEmail: string;
    mfgName: string;
    modelGroups: any[];
    portOfDischarge: string;
    portOfLoading: string;
    shipperAddress: string;
    shipperContact: string;
    shipperEmail: string;
    shipperName: string;
    signatory1: string;
    signatory2: string;
    signatoryCompany: string;
    swiftCode: string;
    totalAmount: any;
    totalQuantity: any;
    typeOfShipment: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
export function ProformaSheet({
    beneficiaryAccount,
    beneficiaryAddress,
    beneficiaryBank,
    beneficiaryBankAddress,
    beneficiaryName,
    buyerData,
    buyerReference,
    currency,
    deliveryDate,
    dueDate,
    formatEnglishDate,
    formattedPaymentText,
    incoterm,
    invoiceNumber,
    issueDate,
    items,
    leadTime,
    methodOfDispatch,
    mfgAddress,
    mfgEmail,
    mfgName,
    modelGroups,
    portOfDischarge,
    portOfLoading,
    shipperAddress,
    shipperContact,
    shipperEmail,
    shipperName,
    signatory1,
    signatory2,
    signatoryCompany,
    swiftCode,
    totalAmount,
    totalQuantity,
    typeOfShipment,
}: ProformaSheetProps) {
    return (
                                <div className="w-full max-w-[880px] origin-top bg-white text-zinc-900 shadow-xl border border-zinc-300 dark:border-zinc-700 rounded-sm p-6 sm:p-8 text-[11px] font-sans shrink-0 motion-safe:animate-enter-smooth motion-safe:transition-[box-shadow,transform] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:hover:shadow-2xl motion-reduce:transition-none motion-reduce:transform-none">
                                    
                                    {/* Document Title */}
                                    <div className="text-center font-bold text-[16px] tracking-wider text-zinc-950 mb-3 uppercase motion-safe:animate-enter-smooth [animation-delay:60ms]">
                                        PROFORMA INVOICE
                                    </div>

                                    {/* ── Header Section ── */}
                                    <div className="grid grid-cols-12 border border-zinc-900 divide-x divide-zinc-900 mb-0">
                                        {/* Left: Shipper Details (Cols 1-7) */}
                                        <div className="col-span-7 p-3 bg-zinc-50/50 motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-100/60">
                                            <div className="font-bold text-[12px] text-red-600 mb-1 leading-tight">
                                                Shipper: {shipperName || '—'}
                                            </div>
                                            <div className="text-[10px] text-red-600 leading-snug space-y-0.5">
                                                <div><span className="font-semibold">ADD:</span> {shipperAddress || '—'}</div>
                                                <div><span className="font-semibold">Contact:</span> {shipperContact || '—'}</div>
                                                <div><span className="font-semibold">Mail:</span> {shipperEmail || '—'}</div>
                                            </div>
                                        </div>

                                        {/* Right: Invoice Meta & Date (Cols 8-12) */}
                                        <div className="col-span-5 flex flex-col justify-between">
                                            <div className="flex flex-col items-end px-3 py-1 border-b border-zinc-900 text-[10px]">
                                                <span className="text-zinc-600 font-normal">Pages</span>
                                                <span className="font-bold text-zinc-950">1 of 1</span>
                                            </div>
                                            <div className="grid grid-cols-2 divide-x divide-zinc-900 border-b border-zinc-900 text-[10px]">
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Invoice Number</div>
                                                    <div className="font-bold text-red-600 font-mono truncate min-h-[15px]">{invoiceNumber}</div>
                                                </div>
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Issue Date</div>
                                                    <div className="font-bold text-red-600">
                                                        {issueDate ? formatEnglishDate(issueDate) : ''}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 divide-x divide-zinc-900 text-[10px]">
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Buyer Reference</div>
                                                    <div className="font-bold text-zinc-950 truncate min-h-[15px]">{buyerReference}</div>
                                                </div>
                                                <div className="p-2">
                                                    <div className="text-[10px] text-zinc-800 font-normal">Due Date</div>
                                                    <div className="font-bold text-red-600">
                                                        {dueDate ? formatEnglishDate(dueDate) : ''}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 2: Consignee & Buyer ── */}
                                    <div className="grid grid-cols-2 border-x border-b border-zinc-900 divide-x divide-zinc-900 text-[10px]">
                                        {/* Consignee */}
                                        <div className="p-3 bg-white space-y-0.5">
                                            <div className="text-[10px] text-zinc-800 font-normal mb-1">Consignee</div>
                                            <div className="font-bold text-zinc-950 leading-tight">{buyerData.company_name}</div>
                                            <div className="font-bold text-zinc-950">Tax ID: CNPJ: {buyerData.tax_id}</div>
                                            <div className="font-bold text-zinc-950">{buyerData.address_line1}</div>
                                            <div className="font-bold text-zinc-950">{buyerData.address_line2}</div>
                                            <div className="font-bold text-blue-600 underline cursor-pointer">Tel: {buyerData.phone}</div>
                                            <div className="font-bold text-blue-600 underline cursor-pointer">{buyerData.email}</div>
                                        </div>

                                        {/* Buyer */}
                                        <div className="p-3 bg-white space-y-0.5">
                                            <div className="text-[10px] text-zinc-800 font-normal mb-1">Buyer</div>
                                            <div className="font-bold text-zinc-950 leading-tight">{buyerData.company_name}</div>
                                            <div className="font-bold text-zinc-950">Tax ID: CNPJ: {buyerData.tax_id}</div>
                                            <div className="font-bold text-zinc-950">{buyerData.address_line1}</div>
                                            <div className="font-bold text-zinc-950">{buyerData.address_line2}</div>
                                            <div className="font-bold text-blue-600 underline cursor-pointer">Tel: {buyerData.phone}</div>
                                            <div className="font-bold text-blue-600 underline cursor-pointer">{buyerData.email}</div>
                                        </div>
                                    </div>

                                    {/* ── Section 3: Shipping Details ── */}
                                    <div className="border-x border-b border-zinc-900 text-[10px]">
                                        {/* Row 1 */}
                                        <div className="grid grid-cols-4 divide-x divide-zinc-900 border-b border-zinc-900">
                                            <div className="p-2">
                                                <div className="text-[10px] text-zinc-800 font-normal">Method of Dispatch</div>
                                                <div className="font-bold text-zinc-950">{methodOfDispatch}</div>
                                            </div>
                                            <div className="p-2">
                                                <div className="text-[10px] text-zinc-800 font-normal">Type of Shipment</div>
                                                <div className="font-bold text-zinc-950">{typeOfShipment}</div>
                                            </div>
                                            <div className="p-2 row-span-2 col-span-1 bg-white">
                                                <div className="text-[10px] text-zinc-800 font-normal">Terms / Method of Payment</div>
                                                <div className="font-bold text-zinc-950 whitespace-pre-line text-[9.5px] mt-0.5 leading-snug">
                                                    {formattedPaymentText}
                                                </div>
                                            </div>
                                            <div className="p-2">
                                                <div className="text-[10px] text-zinc-800 font-normal">Lead Time</div>
                                                <div className="font-bold text-zinc-950">{leadTime}</div>
                                            </div>
                                        </div>

                                        {/* Row 2 */}
                                        <div className="grid grid-cols-4 divide-x divide-zinc-900">
                                            <div className="p-2">
                                                <div className="text-[10px] text-zinc-800 font-normal">Port of Loanding</div>
                                                <div className="font-bold text-zinc-950">{portOfLoading}</div>
                                            </div>
                                            <div className="p-2">
                                                <div className="text-[10px] text-zinc-800 font-normal">Port of Discharge</div>
                                                <div className="font-bold text-zinc-950">{portOfDischarge}</div>
                                            </div>
                                            <div className="p-0 border-none">
                                                {/* Spacer for row-span payment above */}
                                            </div>
                                            <div className="p-2">
                                                <div className="text-[10px] text-zinc-800 font-normal">Delivery Date</div>
                                                <div className="font-bold text-red-600">
                                                    {deliveryDate ? formatEnglishDate(deliveryDate) : ''}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 4: Product Table ── */}
                                    <div className="border-x border-b border-zinc-900">
                                        {/* Table Headers */}
                                        <div className="grid grid-cols-[12%_14%_44%_7%_7%_8%_8%] bg-white text-zinc-800 font-normal text-[10px] border-b border-zinc-900 divide-x divide-zinc-900 text-center py-1 motion-safe:animate-enter-smooth [animation-delay:90ms]">
                                            <div>Product Code</div>
                                            <div>Reference Photos</div>
                                            <div>Goods Description</div>
                                            <div></div>
                                            <div>Unit Type</div>
                                            <div>Price</div>
                                            <div>Amount</div>
                                        </div>

                                        {/* Model Groups */}
                                        <div className="divide-y divide-zinc-900">
                                            {modelGroups.map((group, groupIdx) => {
                                                const numRows = Math.max(group.variants.length, 2);
                                                return (
                                                    <div key={group.productCode} className="group/model grid grid-cols-[12%_14%_74%] divide-x divide-zinc-900 items-stretch motion-safe:animate-enter-smooth motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80" style={{ animationDelay: `${Math.min(groupIdx, 8) * 35 + 120}ms` }}>
                                                        {/* Product Code */}
                                                        <div className="flex items-center justify-center p-2 font-bold text-zinc-950 text-center text-[10px]">
                                                            {group.productCode}
                                                        </div>

                                                        {/* Reference Photos */}
                                                        <div className="flex items-center justify-center p-1 bg-white">
                                                            {group.photoUrl ? (
                                                                <img
                                                                    src={group.photoUrl}
                                                                    alt={group.productCode}
                                                                    className="max-h-[85px] max-w-[95px] object-contain motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/model:scale-[1.04]"
                                                                    onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                                                />
                                                            ) : (
                                                                <span className="text-zinc-400 text-[10px]">—</span>
                                                            )}
                                                        </div>

                                                        {/* Variants Column */}
                                                        <div className="flex flex-col divide-y divide-zinc-900">
                                                            {Array.from({ length: numRows }).map((_, idx) => {
                                                                const v = group.variants[idx];
                                                                return (
                                                                  <div key={idx} className="grid grid-cols-[59.45%_9.45%_9.45%_10.8%_10.8%] divide-x divide-zinc-900 min-h-[46px] items-stretch text-[10px] motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80">
                                                                      {/* Goods Description */}
                                                                      <div className="p-2 text-center flex items-center justify-center text-[9px] text-zinc-900 leading-tight">
                                                                          {v ? v.description : ''}
                                                                      </div>

                                                                      {/* Qty */}
                                                                      <div className="p-2 text-center flex items-center justify-center font-normal text-zinc-950 text-[10px]">
                                                                          {v ? v.quantity : ''}
                                                                      </div>

                                                                      {/* Unit Type */}
                                                                      <div className="p-2 text-center flex items-center justify-center text-zinc-800 text-[10px]">
                                                                          {v ? 'pcs' : ''}
                                                                      </div>

                                                                      {/* Price */}
                                                                      <div className="p-2 flex items-center justify-between font-mono text-zinc-950 text-[10px] px-2">
                                                                          {v ? (
                                                                              <>
                                                                                  <span>$</span>
                                                                                  <span>{v.unitPrice.toFixed(2)}</span>
                                                                              </>
                                                                          ) : null}
                                                                      </div>

                                                                      {/* Amount */}
                                                                      <div className="p-2 flex items-center justify-between font-mono text-zinc-950 text-[10px] px-2">
                                                                          {v ? (
                                                                              <>
                                                                                  <span>$</span>
                                                                                  <span>{v.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                                              </>
                                                                          ) : null}
                                                                      </div>
                                                                  </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {/* Totals Rows */}
                                            <div className="grid grid-cols-[70%_7%_7%_8%_8%] divide-x divide-zinc-900 bg-white border-t border-zinc-900 py-1 text-[10px] motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80">
                                                <div className="px-3 text-left font-normal text-zinc-800 flex items-center">Total This Page</div>
                                                <div className="text-center font-normal text-zinc-950 flex items-center justify-center">{totalQuantity}</div>
                                                <div></div>
                                                <div></div>
                                                <div className="text-center font-mono font-normal text-zinc-950 flex items-center justify-between px-2">
                                                    <span>$</span>
                                                    <span>{totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-[92%_8%] divide-x divide-zinc-900 bg-white py-1 text-[10px] motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80">
                                                <div className="px-3 text-left font-normal text-zinc-800 flex items-center">Consignment Total</div>
                                                <div className="text-center font-mono font-normal text-zinc-950 flex items-center justify-between px-2">
                                                    <span>$</span>
                                                    <span>{totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 5: Manufacturer & TOTAL:, Words, Incoterms ── */}
                                    <div className="grid grid-cols-12 border-x border-b border-zinc-900 divide-x divide-zinc-900 text-[10px]">
                                        {/* Left: Manufacturer Header + Details (Cols 1-6) */}
                                        <div className="col-span-6 flex flex-col justify-between">
                                            <div className="px-3 py-1 bg-white border-b border-zinc-900 text-zinc-800 font-normal">
                                                Manufacturer
                                            </div>
                                            <div className="p-3 bg-white space-y-0.5 text-[10px]">
                                                <div className="font-bold text-zinc-950">Name: {mfgName || shipperName || '—'}</div>
                                                <div className="font-bold text-zinc-950">Email: {mfgEmail || shipperEmail || '—'}</div>
                                                <div className="font-bold text-zinc-950">Adress: {mfgAddress || shipperAddress || '—'}</div>
                                            </div>
                                        </div>

                                        {/* Right: TOTAL: row + Words + Incoterms (Cols 7-12) */}
                                        <div className="col-span-6 flex flex-col justify-between">
                                            {/* Row with TOTAL: and amount */}
                                            <div className="flex items-center justify-between px-3 py-1 bg-white border-b border-zinc-900 motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80">
                                                <span className="font-bold text-zinc-950 text-[10px]">TOTAL:</span>
                                                <span className="font-mono font-bold text-zinc-950 text-[10px]">
                                                    $ {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>

                                            {/* SAY US DOLLARS Words Box */}
                                            <div className="p-2.5 border-b border-zinc-900 bg-white min-h-[46px] flex items-center">
                                                <div className="font-bold text-zinc-950 text-[9.5px] uppercase leading-snug font-sans">
                                                    {amountToWordsUSD(totalAmount)}
                                                </div>
                                            </div>

                                            {/* Incoterms & Currency (2-row grid) */}
                                            <div className="grid grid-cols-2 divide-x divide-zinc-900 text-[10px] bg-white">
                                                <div className="p-1.5 text-left">
                                                    <div className="text-zinc-800 font-normal">Incoterms® 2020</div>
                                                    <div className="font-bold text-zinc-950">{incoterm}</div>
                                                </div>
                                                <div className="p-1.5 text-left">
                                                    <div className="text-zinc-800 font-normal">Currency</div>
                                                    <div className="font-bold text-zinc-950">{currency}</div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── Section 6: Bank Details & Signatory ── */}
                                    <div className="grid grid-cols-12 border-x border-b border-zinc-900 divide-x divide-zinc-900 text-[10px]">
                                        {/* Bank Details (Cols 1-6) */}
                                        <div className="col-span-6 p-3 bg-white">
                                            <div className="text-zinc-800 font-normal mb-1.5">Bank Details</div>
                                            <div className="space-y-0.5 text-[9.5px] text-red-600 font-bold leading-relaxed">
                                                <div>Beneficiary Name:&nbsp;&nbsp;{beneficiaryName || '—'}</div>
                                                <div>Beneficiary Address:&nbsp;&nbsp;{beneficiaryAddress || '—'}</div>
                                                <div>Beneficiary Account Number:&nbsp;&nbsp;{beneficiaryAccount || '—'}</div>
                                                <div>Swift Code:&nbsp;&nbsp;{swiftCode || '—'}</div>
                                                <div>Beneficiary Bank:&nbsp;&nbsp;{beneficiaryBank || '—'}</div>
                                                <div>Beneficiary Bank Address:&nbsp;&nbsp;{beneficiaryBankAddress || '—'}</div>
                                            </div>
                                        </div>

                                        {/* Signatory & Stamp Box (Cols 7-12) */}
                                        <div className="col-span-6 flex flex-col justify-between">
                                            <div>
                                                <div className="p-2 border-b border-zinc-900">
                                                    <div className="text-zinc-800 font-normal">Signatory Company</div>
                                                    <div className="font-bold text-zinc-950 truncate min-h-[16px]">{signatoryCompany || shipperName || '—'}</div>
                                                </div>

                                                <div className="p-2 border-b border-zinc-900">
                                                    <div className="text-zinc-800 font-normal">Name of Authorized Signatory</div>
                                                    <div className="grid grid-cols-2 font-bold text-zinc-950">
                                                        <div>{signatory1 || '—'}</div>
                                                        <div className="text-right pr-2">{signatory2 || '—'}</div>
                                                    </div>
                                                </div>

                                                <div className="p-2 border-b border-zinc-900">
                                                    <div className="text-zinc-800 font-normal">Signature</div>
                                                </div>
                                            </div>

                                            {/* Physical Stamp Box */}
                                            <div className="p-3 min-h-[70px] flex items-center justify-center text-center bg-white">
                                                <div className="border border-dashed border-zinc-400 rounded-xs w-full h-12 flex items-center justify-center text-[8.5px] text-zinc-400 font-bold uppercase tracking-wider">
                                                    YOUR SIGNATURE AND COMPANY STAMP HERE
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                </div>
    );
}
