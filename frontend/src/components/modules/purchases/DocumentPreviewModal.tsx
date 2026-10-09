'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
    FileSpreadsheet,
    Download,
    Eye,
    Edit3,
    Building2,
    Factory,
    Truck,
    CreditCard,
    Package,
    Loader2,
    RotateCcw,
    CheckCircle2,
    Info,
    ChevronRight,
    ExternalLink,
    Save,
    Database,
    FileCode2,
    Wrench,
    Trash2,
    Plus,
    Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '@/services/api';
import { ImportOperation, PurchaseOrder, PurchaseItem } from '@/api/purchase';
import { MoldFactory, SupplierFactory } from '@/api/factory';
import { cn } from '@/lib/utils';

interface DocumentPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    operation: ImportOperation | null;
    containers: PurchaseOrder[];
    docType?: 'proforma' | 'commercial-invoice' | 'packing-list' | 'mold';
    onUpdated?: () => void;
}

interface BuyerProfile {
    id: string;
    label: string;
    company_name: string;
    tax_id: string;
    address_line1: string;
    address_line2: string;
    phone: string;
    email: string;
}

export interface MoldItemState {
    id: string;
    product_code: string;
    description: string;
    quantity: number;
    unit_type: string;
    price: number;
    amount: number;
}

const BUYER_PRESETS: BuyerProfile[] = [
    {
        id: 'novoon_itajai',
        label: 'Novoon - Itajaí/SC Filial (PI Container)',
        company_name: 'NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA',
        tax_id: '55842202/0002-53',
        address_line1: 'Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102',
        address_line2: 'Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000',
        phone: '+55 71 9132-0839',
        email: 'bruno.pena@animoshop.com.br',
    },
    {
        id: 'novoon_mold',
        label: 'Novoon - Itajaí/SC Matriz ARMZ G3 (Mold Padrão)',
        company_name: 'NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA',
        tax_id: '55842202/0001-72',
        address_line1: 'Rodovia Deputado Antonio Heil, 1001. Km: 01 ARMZ: G3 Sala: 91',
        address_line2: 'Itajaí / SC',
        phone: 'Bruno Pena +55 71 9132-0839',
        email: 'bruno.pena@animoshop.com.br',
    },
];

// Helper: Convert USD Amount to Words in English
function amountToWordsUSD(amount: number): string {
    if (!amount || amount <= 0) return 'SAY US DOLLARS ZERO ONLY';

    const units = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN',
        'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

    function numToWords(n: number, isTop = true): string {
        if (n === 0) return '';
        const words: string[] = [];

        if (n >= 1000000) {
            const m = Math.floor(n / 1000000);
            words.push(numToWords(m, false) + ' MILLION');
            n %= 1000000;
            if (n > 0) words.push(',');
        }

        if (n >= 1000) {
            const t = Math.floor(n / 1000);
            words.push(numToWords(t, false) + ' THOUSAND');
            n %= 1000;
            if (n > 0) words.push(',');
        }

        if (n >= 100) {
            const h = Math.floor(n / 100);
            words.push(units[h] + ' HUNDRED');
            n %= 100;
            if (n > 0) words.push('AND');
        } else if (isTop && n > 0 && words.length > 0) {
            words.push('AND');
        }

        if (n > 0) {
            if (n < 20) {
                words.push(units[n]);
            } else {
                const t = Math.floor(n / 10);
                const u = n % 10;
                words.push(u > 0 ? `${tens[t]}-${units[u]}` : tens[t]);
            }
        }

        return words.join(' ').trim();
    }

    try {
        const dollars = Math.floor(amount);
        const cents = Math.round((amount - dollars) * 100);

        const dollarPart = numToWords(dollars) || 'ZERO';
        let res = `SAY US DOLLARS ${dollarPart}`;
        if (cents > 0) {
            const centPart = numToWords(cents, false);
            res += ` AND ${centPart} CENTS`;
        }
        res += ' ONLY';
        return res.replace(/\s+/g, ' ').replace(' ,', ',');
    } catch {
        return `SAY US DOLLARS ${amount.toFixed(2)} ONLY`;
    }
}

// Helper: Mold Invoice USD Amount to Words (Exact Factory Standard)
function moldAmountToWordsUSD(amount: number): string {
    if (!amount || amount <= 0) return 'SAY US DOLLARS ZERO AND CENTS ZERO ONLY';

    const units = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN',
        'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

    function numToWords(n: number, isTop = true): string {
        if (n === 0) return '';
        const words: string[] = [];

        if (n >= 1000000) {
            const m = Math.floor(n / 1000000);
            words.push(numToWords(m, false) + ' MILLION');
            n %= 1000000;
            if (n > 0) words.push(',');
        }

        if (n >= 1000) {
            const t = Math.floor(n / 1000);
            words.push(numToWords(t, false) + ' THOUSAND');
            n %= 1000;
            if (n > 0) words.push(',');
        }

        if (n >= 100) {
            const h = Math.floor(n / 100);
            words.push(units[h] + ' HUNDRED');
            n %= 100;
            if (n > 0) words.push('AND');
        } else if (isTop && n > 0 && words.length > 0) {
            words.push('AND');
        }

        if (n > 0) {
            if (n < 20) {
                words.push(units[n]);
            } else {
                const t = Math.floor(n / 10);
                const u = n % 10;
                words.push(u > 0 ? `${tens[t]}-${units[u]}` : tens[t]);
            }
        }

        return words.join(' ').trim();
    }

    try {
        const dollars = Math.floor(amount);
        const cents = Math.round((amount - dollars) * 100);

        const dollarPart = numToWords(dollars) || 'ZERO';
        let res = `SAY US DOLLARS ${dollarPart}`;
        if (cents > 0) {
            const centPart = numToWords(cents, false);
            res += ` AND ${centPart} CENTS`;
        } else {
            res += ' AND CENTS ZERO';
        }
        res += ' ONLY';
        return res.replace(/\s+/g, ' ').replace(' ,', ',');
    } catch {
        return `SAY US DOLLARS ${amount.toFixed(2)} ONLY`;
    }
}

// Helper: Mold Full English Date (e.g. "05 October 2026")
function formatMoldFullDate(dateStr: string): string {
    if (!dateStr || dateStr === '—') return '';
    const clean = dateStr.split('T')[0].trim();
    const parts = clean.split('-');
    if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
            const months = [
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'
            ];
            const dayStr = day < 10 ? `0${day}` : `${day}`;
            return `${dayStr} ${months[month - 1]} ${year}`;
        }
    }
    return dateStr;
}

export function DocumentPreviewModal({
    isOpen,
    onClose,
    operation,
    containers,
    docType = 'proforma',
    onUpdated,
}: DocumentPreviewModalProps) {
    const [viewMode, setViewMode] = useState<'split' | 'preview' | 'edit'>('split');
    const [activeTab, setActiveTab] = useState<'buyer' | 'shipping' | 'factory' | 'items'>('buyer');
    const [isExporting, setIsExporting] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editableItems, setEditableItems] = useState<Record<number, {
        product_code: string;
        description: string;
        sync_to_catalog: boolean;
    }>>({});

    // Document Meta
    const [invoiceNumber, setInvoiceNumber] = useState('');
    const [buyerReference, setBuyerReference] = useState('');
    const [issueDate, setIssueDate] = useState('');
    const [dueDate, setDueDate] = useState('');

    // Buyer / Consignee
    const [buyerData, setBuyerData] = useState<BuyerProfile>(BUYER_PRESETS[0]);

    // Shipping & Terms
    const [methodOfDispatch, setMethodOfDispatch] = useState('Sea');
    const [typeOfShipment, setTypeOfShipment] = useState('FCL');
    const [portOfLoading, setPortOfLoading] = useState('Ningbo');
    const [portOfDischarge, setPortOfDischarge] = useState('Navegantes');
    const [leadTime, setLeadTime] = useState('45-50 days');
    const [deliveryDate, setDeliveryDate] = useState('');
    const [incoterm, setIncoterm] = useState('FOB');
    const [currency, setCurrency] = useState('USD');
    const [pctPrimeiro, setPctPrimeiro] = useState(30);
    const [pctSegundo, setPctSegundo] = useState(70);
    const [customPaymentText, setCustomPaymentText] = useState('');

    // Shipper & Factory
    const [shipperName, setShipperName] = useState('');
    const [shipperAddress, setShipperAddress] = useState('');
    const [shipperContact, setShipperContact] = useState('');
    const [shipperEmail, setShipperEmail] = useState('');

    // Manufacturer
    const [mfgName, setMfgName] = useState('');
    const [mfgAddress, setMfgAddress] = useState('');
    const [mfgEmail, setMfgEmail] = useState('');

    // Bank Details
    const [beneficiaryName, setBeneficiaryName] = useState('');
    const [beneficiaryAddress, setBeneficiaryAddress] = useState('');
    const [beneficiaryAccount, setBeneficiaryAccount] = useState('');
    const [swiftCode, setSwiftCode] = useState('');
    const [beneficiaryBank, setBeneficiaryBank] = useState('');
    const [beneficiaryBankAddress, setBeneficiaryBankAddress] = useState('');

    // Signatories
    const [signatoryCompany, setSignatoryCompany] = useState('');
    const [signatory1, setSignatory1] = useState('');
    const [signatory2, setSignatory2] = useState('');

    // Mold Specific States
    const [moldItems, setMoldItems] = useState<MoldItemState[]>([]);
    const [bankCode, setBankCode] = useState('');
    const [branchCode, setBranchCode] = useState('');
    const [additionalInfoText, setAdditionalInfoText] = useState('');
    const [contractValue, setContractValue] = useState<number | ''>('');
    const [installmentLabel, setInstallmentLabel] = useState('SECOND INSTALLMENT');
    const [moldLogoUrl, setMoldLogoUrl] = useState('');

    // Catalog Factories State
    const [availableMoldFactories, setAvailableMoldFactories] = useState<MoldFactory[]>([]);
    const [selectedMoldFactoryId, setSelectedMoldFactoryId] = useState<number | null>(null);
    const [availableFactories, setAvailableFactories] = useState<SupplierFactory[]>([]);
    const [selectedFactoryId, setSelectedFactoryId] = useState<number | null>(null);

    const effectiveMoldLogo = useMemo(() => {
        if (moldLogoUrl) return moldLogoUrl;
        const currentMold = availableMoldFactories.find(f => f.id === selectedMoldFactoryId);
        if (currentMold?.logo_url) return currentMold.logo_url;
        if (shipperName?.toLowerCase().includes('aoja') || currentMold?.name.toLowerCase().includes('aoja')) {
            return '/logos/aoja_logo.png';
        }
        return '';
    }, [moldLogoUrl, availableMoldFactories, selectedMoldFactoryId, shipperName]);

    const applyMoldFactory = useCallback((f: MoldFactory) => {
        setSelectedMoldFactoryId(f.id ?? null);
        setMoldLogoUrl(f.logo_url || '');
        setShipperName(f.seller_name || f.name || '');
        setShipperAddress(f.seller_address || '');
        setShipperContact(f.seller_phone || '');
        if (f.port_of_loading) setPortOfLoading(f.port_of_loading.split(',')[0].trim());
        setMfgName(f.seller_name || f.name || '');
        setMfgAddress(f.seller_address || '');
        setBeneficiaryName(f.beneficiary_name || f.seller_name || f.name || '');
        setBeneficiaryAddress(f.beneficiary_address || f.seller_address || '');
        setBeneficiaryAccount(f.beneficiary_account || '');
        setSwiftCode(f.swift_code || '');
        setBeneficiaryBank(f.beneficiary_bank || '');
        setBeneficiaryBankAddress(f.beneficiary_bank_address || '');
        setBankCode(f.bank_code || '');
        setBranchCode(f.branch_code || '');
        setSignatoryCompany(f.signatory_company || f.seller_name || f.name || '');
        setSignatory1(f.authorized_signatory || '');
        setSignatory2(f.authorized_signatory_2 || '');
    }, []);

    const applySupplierFactory = useCallback((f: SupplierFactory) => {
        setSelectedFactoryId(f.id ?? null);
        if (f.shipper_name || f.name) setShipperName(f.shipper_name || f.name);
        if (f.shipper_address) setShipperAddress(f.shipper_address);
        if (f.shipper_contact) setShipperContact(f.shipper_contact);
        if (f.shipper_email) setShipperEmail(f.shipper_email);
        if (f.port_of_loading) setPortOfLoading(f.port_of_loading.split(',')[0].trim());
        if (f.factory_name || f.shipper_name) setMfgName(f.factory_name || f.shipper_name || f.name);
        if (f.factory_address) setMfgAddress(f.factory_address);
        if (f.factory_email) setMfgEmail(f.factory_email);
        if (f.beneficiary_name) setBeneficiaryName(f.beneficiary_name);
        if (f.beneficiary_address) setBeneficiaryAddress(f.beneficiary_address);
        if (f.beneficiary_account_number) setBeneficiaryAccount(f.beneficiary_account_number);
        if (f.swift_code) setSwiftCode(f.swift_code);
        if (f.beneficiary_bank) setBeneficiaryBank(f.beneficiary_bank);
        if (f.beneficiary_bank_address) setBeneficiaryBankAddress(f.beneficiary_bank_address);
        if (f.signatory_company) setSignatoryCompany(f.signatory_company);
        else if (f.shipper_name || f.name) setSignatoryCompany(f.shipper_name || f.name);
        if (f.authorized_signatory) setSignatory1(f.authorized_signatory);
        if (f.authorized_signatory_2) setSignatory2(f.authorized_signatory_2);
    }, []);

    // Mold Item Handlers
    const handleUpdateMoldItem = (index: number, field: keyof MoldItemState, value: any) => {
        setMoldItems(prev => {
            const next = [...prev];
            const item = { ...next[index], [field]: value };
            if (field === 'quantity' || field === 'price') {
                const qty = field === 'quantity' ? Number(value) || 0 : item.quantity;
                const pr = field === 'price' ? Number(value) || 0 : item.price;
                item.amount = Math.round(qty * pr * 100) / 100;
            }
            next[index] = item;
            return next;
        });
    };

    const handleAddMoldItem = () => {
        setMoldItems(prev => [
            ...prev,
            {
                id: `mold-${Date.now()}`,
                product_code: '',
                description: 'High Quality Steel air fryer Injection Mold',
                quantity: 1,
                unit_type: 'mold',
                price: 10271.0,
                amount: 10271.0,
            }
        ]);
    };

    const handleRemoveMoldItem = (index: number) => {
        setMoldItems(prev => prev.filter((_, i) => i !== index));
    };

    // Helper to resolve factory details, product code, photo and technical specs
    const resolveItemDetails = useCallback((it: PurchaseItem, vVoltage: string = '') => {
        const itemEdit = editableItems[it.id];
        const pName = it.product_name || '';
        let pCode = itemEdit?.product_code || it.product_code || '';
        let photo = it.photo_url || '';
        const lowerName = pName.toLowerCase();

        if (!pCode || pCode === '—') {
            if (lowerName.includes('3l') || lowerName.includes('2.5l') || lowerName.includes('ra311')) {
                pCode = 'RA311M';
            } else if (lowerName.includes('8l') || lowerName.includes('8ld') || lowerName.includes('ra862') || lowerName.includes('ra861')) {
                pCode = 'RA862D';
            } else if (lowerName.includes('12l') || lowerName.includes('rc008')) {
                pCode = 'RC008';
            } else {
                pCode = pName;
            }
        } else if (pCode === 'RA861D') {
            pCode = 'RA862D';
        }

        if (!photo) {
            if (pCode === 'RA311M') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_744262-MLB111902427225_052026-F.webp';
            } else if (pCode === 'RA862D') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_851801-MLB111912239935_052026-F.webp';
            } else if (pCode === 'RC008') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_794295-MLA104455862743_012026-F.webp';
            }
        }

        let volt = vVoltage || it.voltage || '127V';
        volt = volt.replace('~', '').trim();
        let spec = itemEdit?.description !== undefined ? itemEdit.description : (it.description || '');
        if (!spec || !spec.includes('|')) {
            if (pCode === 'RA311M') {
                spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RA862D') {
                spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RC008') {
                spec = `Voltage: ${volt}~60Hz | Capacity: 12L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else {
                spec = `${pName} | Voltage: ${volt}`;
            }
        } else if (vVoltage && spec.includes('Voltage:')) {
            spec = spec.replace(/Voltage:\s*[^\|~]+(~60Hz)?/i, `Voltage: ${volt}~60Hz`);
        }

        return { productCode: pCode, photoUrl: photo, description: spec };
    }, [editableItems]);

    // Aggregated Model Groups (Grouped by Factory Product Model)
    const modelGroups = useMemo(() => {
        const containerItems = containers.flatMap(c => c.items || []);
        const rawList = containerItems.length > 0 ? containerItems : (operation?.items || []);
        const multiplier = docType === 'mold' ? 0.70 : 0.30;

        const groups: Record<string, {
            productCode: string;
            photoUrl: string;
            variants: {
                name: string;
                voltage: string;
                description: string;
                quantity: number;
                unitPrice: number;
                amount: number;
            }[];
        }> = {};

        rawList.forEach(item => {
            const rawUnitPrice = (item.unit_fob ? item.unit_fob * multiplier : (docType === 'mold' ? 0 : item.unit_exw)) 
                || (item.quantity && item.quantity > 0 ? ((item.total_fob ? item.total_fob * multiplier : (docType === 'mold' ? 0 : item.total_exw)) || 0) / item.quantity : 0) 
                || 0;
            const unitPrice = Math.round(rawUnitPrice * 100) / 100;
            const itemName = item.product_name || item.description || 'Produto';

            if (item.variants && item.variants.length > 0) {
                item.variants.forEach(v => {
                    const vQty = v.quantity || 0;
                    if (vQty <= 0) return;
                    const vVoltage = v.voltage || '';
                    const details = resolveItemDetails(item, vVoltage);
                    const code = details.productCode;

                    const vFob = v.fob_unit_price || item.unit_fob || 0;
                    const variantUnitPrice = vFob > 0 ? Math.round(vFob * multiplier * 100) / 100 : unitPrice;
                    const lineAmount = Math.round(vQty * variantUnitPrice * 100) / 100;

                    if (!groups[code]) {
                        groups[code] = {
                            productCode: code,
                            photoUrl: details.photoUrl,
                            variants: [],
                        };
                    }
                    const existing = groups[code].variants.find(x => x.voltage === vVoltage && Math.abs(x.unitPrice - variantUnitPrice) < 0.001);
                    if (existing) {
                        existing.quantity += vQty;
                        existing.amount = Math.round((existing.amount + lineAmount) * 100) / 100;
                    } else {
                        groups[code].variants.push({
                            name: itemName,
                            voltage: vVoltage,
                            description: details.description,
                            quantity: vQty,
                            unitPrice: variantUnitPrice,
                            amount: lineAmount,
                        });
                    }
                });
            } else {
                const qty = item.quantity || 0;
                if (qty <= 0) return;
                const vVoltage = item.voltage || '';
                const details = resolveItemDetails(item, vVoltage);
                const code = details.productCode;
                const lineAmount = Math.round(qty * unitPrice * 100) / 100;

                if (!groups[code]) {
                    groups[code] = {
                        productCode: code,
                        photoUrl: details.photoUrl,
                        variants: [],
                    };
                }
                const existing = groups[code].variants.find(x => x.voltage === vVoltage && Math.abs(x.unitPrice - unitPrice) < 0.001);
                if (existing) {
                    existing.quantity += qty;
                    existing.amount = Math.round((existing.amount + lineAmount) * 100) / 100;
                } else {
                    groups[code].variants.push({
                        name: itemName,
                        voltage: vVoltage,
                        description: details.description,
                        quantity: qty,
                        unitPrice,
                        amount: lineAmount,
                    });
                }
            }
        });

        const orderMap: Record<string, number> = { 'RA311M': 1, 'RA862D': 2, 'RC008': 3 };
        const sorted = Object.values(groups).sort((a, b) => (orderMap[a.productCode] || 99) - (orderMap[b.productCode] || 99));

        sorted.forEach(g => {
            if (g.productCode === 'RA311M') {
                g.variants.sort((a, b) => b.voltage.localeCompare(a.voltage)); // 220V first, then 127V
            } else if (g.productCode === 'RA862D') {
                g.variants.sort((a, b) => a.voltage.localeCompare(b.voltage)); // 127V first, then 220V
            }
        });

        return sorted;
    }, [operation, containers, resolveItemDetails, docType]);

    const rawItemList = useMemo(() => {
        const containerItems = containers.flatMap(c => c.items || []);
        return containerItems.length > 0 ? containerItems : (operation?.items || []);
    }, [containers, operation]);

    // Flat items for sidebar and simple loops
    const items = useMemo(() => {
        return modelGroups.flatMap(g =>
            g.variants.map(v => ({
                code: g.productCode,
                name: v.name,
                voltage: v.voltage,
                quantity: v.quantity,
                unitPrice: v.unitPrice,
                amount: v.amount,
                photoUrl: g.photoUrl,
                description: v.description,
            }))
        );
    }, [modelGroups]);

    // Financial Totals
    const totalQuantity = useMemo(() => items.reduce((acc, i) => acc + i.quantity, 0), [items]);
    const totalAmount = useMemo(() => {
        const sum = items.reduce((acc, i) => acc + i.amount, 0);
        return Math.round(sum * 100) / 100;
    }, [items]);

    const valPrimeiro = useMemo(() => totalAmount * (pctPrimeiro / 100), [totalAmount, pctPrimeiro]);
    const valSegundo = useMemo(() => totalAmount * (pctSegundo / 100), [totalAmount, pctSegundo]);

    // Mold Specific Financial Totals and Defaults
    const totalMoldAmount = useMemo(() => {
        const sum = moldItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
        return Math.round(sum * 100) / 100;
    }, [moldItems]);

    const formatUsdCurrency = (val: number) => {
        return Math.abs(val).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    };

    const formatEnglishDate = (dateStr: string): string => {
        if (!dateStr || dateStr === '—') return '';
        if (/[a-zA-Z]/.test(dateStr)) return dateStr;
        
        const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
        if (isNaN(d.getTime())) return dateStr;
        
        const day = d.getDate();
        const dayStr = day < 10 ? `0${day}` : `${day}`;
        
        let suffix = 'th';
        if (day === 1 || day === 21 || day === 31) suffix = 'st';
        else if (day === 2 || day === 22) suffix = 'nd';
        else if (day === 3 || day === 23) suffix = 'rd';
        
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const mStr = months[d.getMonth()];
        return `${dayStr}${suffix} ${mStr} ${d.getFullYear()}`;
    };

    const defaultMoldPaymentText = useMemo(() => {
        const total = totalMoldAmount > 0 ? totalMoldAmount : 30813.00;
        const inv = invoiceNumber || '';
        const cVal = typeof contractValue === 'number' && contractValue > 0 ? contractValue : 144364.40;
        const balanceAfter = Math.max(0, Math.round((cVal - total) * 100) / 100);
        return `SWIFT TRANSFER\n${installmentLabel} IN THE VALUE OF USD $ ${formatUsdCurrency(total)}\nFOR THE PAYMENT OF CONTRACT NO. ${inv} CONTRACT VALUE: USD ${formatUsdCurrency(cVal)}\nBALANCE AFTER PAYMENT: USD ${formatUsdCurrency(balanceAfter)}`;
    }, [totalMoldAmount, invoiceNumber, contractValue, installmentLabel]);

    const defaultMoldAdditionalInfo = useMemo(() => {
        const total = totalMoldAmount > 0 ? totalMoldAmount : 30813.00;
        const inv = invoiceNumber || '';
        const formatDdMmYyyy = (dateStr: string) => {
            if (!dateStr) return '';
            const clean = dateStr.split('T')[0];
            const parts = clean.split('-');
            if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
            return dateStr;
        };
        const dateFormatted = issueDate ? formatDdMmYyyy(issueDate) : '';
        return `THIRD INSTALLMENT : USD $${formatUsdCurrency(total)}\nPayment to be made according to updated banking details as per Amendment No. 3 to Contract ${inv}${dateFormatted ? ` dated ${dateFormatted}` : ''}`;
    }, [totalMoldAmount, invoiceNumber, issueDate]);

    const formattedPaymentText = useMemo(() => {
        if (customPaymentText) return customPaymentText;
        if (docType === 'mold') {
            return defaultMoldPaymentText;
        }
        if (pctPrimeiro > 0 && pctSegundo > 0) {
            return `Swift Transfer\n${pctPrimeiro}% DEPOSIT (USD ${formatUsdCurrency(valPrimeiro)}), ${pctSegundo}% (USD ${formatUsdCurrency(valSegundo)}) BEFORE DELIVERY`;
        }
        if (pctPrimeiro > 0 && pctPrimeiro < 100 && pctSegundo === 0) {
            const remPct = 100 - pctPrimeiro;
            const remVal = totalAmount * (remPct / 100);
            return `Swift Transfer\n${pctPrimeiro}% DEPOSIT (USD ${formatUsdCurrency(valPrimeiro)}), ${remPct}% (USD ${formatUsdCurrency(remVal)}) BEFORE DELIVERY`;
        }
        if (pctPrimeiro === 0 && pctSegundo > 0) {
            return `Swift Transfer\n${pctSegundo}% (USD ${formatUsdCurrency(valSegundo)}) BEFORE DELIVERY`;
        }
        return `Swift Transfer\n${pctPrimeiro}% DEPOSIT (USD ${formatUsdCurrency(valPrimeiro)})`;
    }, [customPaymentText, defaultMoldPaymentText, pctPrimeiro, pctSegundo, valPrimeiro, valSegundo, totalAmount, docType]);

    // Initialize data from Operation / Containers
    useEffect(() => {
        if (!isOpen) return;

        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const due = new Date();
        due.setDate(due.getDate() + 90);
        const dueStr = due.toISOString().split('T')[0];

        // 1. Load Saved Overrides from Operation if previously saved
        const savedAll = (operation as any)?.document_overrides;
        const saved = docType === 'mold'
            ? (savedAll?.mold || (savedAll?.is_mold ? savedAll : null))
            : (savedAll?.proforma || (savedAll && !savedAll.mold ? savedAll : null));

        // 2. Defaults from Operation
        const baseInv = operation?.invoice_number || '';
        setInvoiceNumber(docType === 'mold' ? (baseInv ? (baseInv.includes('AO') ? baseInv : `${baseInv}-MOLD`) : '') : baseInv);
        setBuyerReference('');
        setIssueDate(todayStr);
        setDueDate(dueStr);

        setPortOfDischarge(operation?.dispatch_port || 'Navegantes');
        if (operation?.date_entregue) {
            setDeliveryDate(formatEnglishDate(operation.date_entregue));
        } else {
            setDeliveryDate('');
        }

        if (docType === 'mold') {
            setPctPrimeiro(0);
            setPctSegundo(100);
            setBuyerData(BUYER_PRESETS[1]); // Matriz ARMZ G3 para Molde
        } else {
            setBuyerData(BUYER_PRESETS[0]); // Filial Itajaí para PI
            if (operation?.financeiro_pct_primeiro !== undefined && operation?.financeiro_pct_primeiro !== null) {
                setPctPrimeiro(Number(operation.financeiro_pct_primeiro));
            }
            if (operation?.financeiro_pct_segundo !== undefined && operation?.financeiro_pct_segundo !== null) {
                setPctSegundo(Number(operation.financeiro_pct_segundo));
            }
        }

        if (docType === 'mold') {
            const rawMoldSupplier = containers.flatMap(c => c.items || []).find(i => (i as any).mold_supplier)?.mold_supplier
                || operation?.items?.find(i => (i as any).mold_supplier)?.mold_supplier
                || '';

            api.get('/purchase/mold-factories')
                .then(res => {
                    const list: MoldFactory[] = res.data || [];
                    setAvailableMoldFactories(list);
                    const savedFactoryId = saved?.mold_factory_id;
                    const found = (savedFactoryId
                        ? list.find(m => m.id === savedFactoryId)
                        : (rawMoldSupplier
                            ? list.find(m => m.name.toLowerCase().includes(rawMoldSupplier.toLowerCase()) || (m.seller_name && m.seller_name.toLowerCase().includes(rawMoldSupplier.toLowerCase())))
                            : null)) || list[0];
                    if (found) {
                        setSelectedMoldFactoryId(found.id ?? null);
                        if (!saved) {
                            applyMoldFactory(found);
                        }
                    }
                })
                .catch(() => {});
        } else {
            // Try to identify supplier from container or items
            const rawSupplier = containers[0]?.supplier || operation?.items?.[0]?.supplier || operation?.items?.[0]?.exporter || '';
            api.get('/purchase/factories')
                .then(res => {
                    const list: SupplierFactory[] = res.data || [];
                    setAvailableFactories(list);
                    const found = (rawSupplier
                        ? list.find(f => f.name.toLowerCase().includes(rawSupplier.toLowerCase()) || (f.shipper_name && f.shipper_name.toLowerCase().includes(rawSupplier.toLowerCase())))
                        : null) || list[0];
                    if (found) {
                        setSelectedFactoryId(found.id ?? null);
                        if (!saved) {
                            applySupplierFactory(found);
                        }
                    }
                })
                .catch(() => {});
        }

        if (saved) {
            if (saved.invoice_number !== undefined) setInvoiceNumber(saved.invoice_number);
            if (saved.buyer_reference !== undefined) setBuyerReference(saved.buyer_reference);
            if (saved.issue_date) setIssueDate(saved.issue_date);
            if (saved.due_date) setDueDate(saved.due_date);
            if (saved.incoterm) setIncoterm(saved.incoterm);
            if (saved.currency) setCurrency(saved.currency);
            if (saved.buyer) setBuyerData(saved.buyer);
            if (saved.shipper) {
                if (saved.shipper.name) setShipperName(saved.shipper.name);
                if (saved.shipper.address) setShipperAddress(saved.shipper.address);
                if (saved.shipper.contact) setShipperContact(saved.shipper.contact);
                if (saved.shipper.email) setShipperEmail(saved.shipper.email);
            }
            if (saved.shipping) {
                if (saved.shipping.method_of_dispatch) setMethodOfDispatch(saved.shipping.method_of_dispatch);
                if (saved.shipping.type_of_shipment) setTypeOfShipment(saved.shipping.type_of_shipment);
                if (saved.shipping.port_of_loading) setPortOfLoading(saved.shipping.port_of_loading);
                if (saved.shipping.port_of_discharge) setPortOfDischarge(saved.shipping.port_of_discharge);
                if (saved.shipping.lead_time) setLeadTime(saved.shipping.lead_time);
                if (saved.shipping.delivery_date) setDeliveryDate(saved.shipping.delivery_date);
                if (saved.shipping.pct_primeiro !== undefined) setPctPrimeiro(saved.shipping.pct_primeiro);
                if (saved.shipping.pct_segundo !== undefined) setPctSegundo(saved.shipping.pct_segundo);
            }
            if (saved.manufacturer) {
                if (saved.manufacturer.name) setMfgName(saved.manufacturer.name);
                if (saved.manufacturer.address) setMfgAddress(saved.manufacturer.address);
                if (saved.manufacturer.email) setMfgEmail(saved.manufacturer.email);
            }
            if (saved.bank) {
                if (saved.bank.beneficiary_name) setBeneficiaryName(saved.bank.beneficiary_name);
                if (saved.bank.beneficiary_address) setBeneficiaryAddress(saved.bank.beneficiary_address);
                if (saved.bank.beneficiary_account_number || saved.bank.beneficiary_account) {
                    setBeneficiaryAccount(saved.bank.beneficiary_account_number || saved.bank.beneficiary_account);
                }
                if (saved.bank.swift_code) setSwiftCode(saved.bank.swift_code);
                if (saved.bank.beneficiary_bank) setBeneficiaryBank(saved.bank.beneficiary_bank);
                if (saved.bank.beneficiary_bank_address) setBeneficiaryBankAddress(saved.bank.beneficiary_bank_address);
                if (saved.bank.bank_code) setBankCode(saved.bank.bank_code);
                if (saved.bank.branch_code) setBranchCode(saved.bank.branch_code);
            }
            if (saved.signatory) {
                if (saved.signatory.signatory_company) setSignatoryCompany(saved.signatory.signatory_company);
                if (saved.signatory.authorized_signatory) setSignatory1(saved.signatory.authorized_signatory);
                if (saved.signatory.authorized_signatory_2) setSignatory2(saved.signatory.authorized_signatory_2);
            }
            if (saved.custom_payment_text) {
                setCustomPaymentText(saved.custom_payment_text);
            }
            if (saved.additional_info) {
                setAdditionalInfoText(saved.additional_info);
            }
            if (saved.mold_factory_id) {
                setSelectedMoldFactoryId(saved.mold_factory_id);
            }
            if (saved.logo_url) {
                setMoldLogoUrl(saved.logo_url);
            }
            if (saved.contract_value !== undefined) {
                setContractValue(saved.contract_value);
            }
            if (saved.installment_label) {
                setInstallmentLabel(saved.installment_label);
            }
            if (saved.mold_items && Array.isArray(saved.mold_items)) {
                setMoldItems(saved.mold_items);
            }
        }

        // 3. Initialize editable items state with existing or auto-generated specs
        const containerItems = containers.flatMap(c => c.items || []);
        const rawList = containerItems.length > 0 ? containerItems : (operation?.items || []);
        const initialEdits: Record<number, { product_code: string; description: string; sync_to_catalog: boolean }> = {};

        rawList.forEach(it => {
            const pName = it.product_name || '';
            let pCode = it.product_code || '';
            const lowerName = pName.toLowerCase();
            if (!pCode || pCode === '—') {
                if (lowerName.includes('3l') || lowerName.includes('2.5l') || lowerName.includes('ra311')) pCode = 'RA311M';
                else if (lowerName.includes('8l') || lowerName.includes('8ld') || lowerName.includes('ra862') || lowerName.includes('ra861')) pCode = 'RA862D';
                else if (lowerName.includes('12l') || lowerName.includes('rc008')) pCode = 'RC008';
                else pCode = pName;
            } else if (pCode === 'RA861D') pCode = 'RA862D';

            const volt = (it.voltage || '127V').replace('~', '').trim();
            let spec = it.description || '';
            if (!spec || !spec.includes('|')) {
                if (pCode === 'RA311M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes`;
                else if (pCode === 'RA862D') spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
                else if (pCode === 'RC008') spec = `Voltage: ${volt}~60Hz | Capacity: 12L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
                else spec = `${pName} | Voltage: ${volt}`;
            }

            initialEdits[it.id] = {
                product_code: pCode,
                description: spec,
                sync_to_catalog: true,
            };
        });
        setEditableItems(initialEdits);

        // 4. If docType === 'mold' and no mold_items loaded from saved overrides, group models
        if (docType === 'mold' && (!saved?.mold_items || !Array.isArray(saved.mold_items) || saved.mold_items.length === 0)) {
            const groupedMolds: Record<string, {
                product_code: string;
                description: string;
                quantity: number;
                unit_type: string;
                fob_total: number;
            }> = {};

            rawList.forEach(it => {
                let pCode = it.product_code || '';
                const pName = it.product_name || it.description || '';
                const lower = pName.toLowerCase();
                if (!pCode || pCode === '—') {
                    if (lower.includes('3l') || lower.includes('2.5l') || lower.includes('ra311')) {
                        pCode = 'RA311M';
                    } else if (lower.includes('8l') || lower.includes('ra862') || lower.includes('ra861')) {
                        pCode = 'RA862D';
                    } else if (lower.includes('12l') || lower.includes('rc008')) {
                        pCode = 'RC008';
                    } else {
                        pCode = pName;
                    }
                }

                if (!groupedMolds[pCode]) {
                    let desc = '';
                    if (lower.includes('12') || pCode === 'RC008') {
                        desc = 'High Quality Steel 12l air fryer Injection Mold';
                    } else if (lower.includes('8') || lower.includes('4') || pCode === 'RA862D') {
                        desc = 'High Quality Steel 4,5l air fryer Injection Mold';
                    } else if (lower.includes('3') || lower.includes('2') || pCode === 'RA311M') {
                        desc = 'High Quality Steel 2l air fryer Injection Mold';
                    } else {
                        desc = `High Quality Steel ${pName} Injection Mold`;
                    }

                    groupedMolds[pCode] = {
                        product_code: '',
                        description: desc,
                        quantity: 1,
                        unit_type: 'mold',
                        fob_total: 0,
                    };
                }

                const unitFob = it.unit_fob || 0;
                const qty = it.quantity || 0;
                groupedMolds[pCode].fob_total += unitFob * qty;
            });

            const capacityOrder = (desc: string) => {
                if (desc.includes('2l') || desc.includes('3l')) return 1;
                if (desc.includes('4,5') || desc.includes('8l')) return 2;
                if (desc.includes('12l')) return 3;
                return 4;
            };

            const computedMolds: MoldItemState[] = Object.values(groupedMolds).map((g, idx) => {
                const price = g.fob_total > 0 ? Math.round(g.fob_total * 0.70 * 100) / 100 : 10271.00;
                return {
                    id: `mold-${idx + 1}`,
                    product_code: g.product_code,
                    description: g.description,
                    quantity: g.quantity,
                    unit_type: g.unit_type,
                    price,
                    amount: Math.round(g.quantity * price * 100) / 100,
                };
            }).sort((a, b) => capacityOrder(a.description) - capacityOrder(b.description));

            if (computedMolds.length === 0) {
                setMoldItems([
                    { id: 'mold-1', product_code: '', description: 'High Quality Steel 2l air fryer Injection Mold', quantity: 1, unit_type: 'mold', price: 10271.0, amount: 10271.0 },
                    { id: 'mold-2', product_code: '', description: 'High Quality Steel 4,5l air fryer Injection Mold', quantity: 1, unit_type: 'mold', price: 10271.0, amount: 10271.0 },
                    { id: 'mold-3', product_code: '', description: 'High Quality Steel 12l air fryer Injection Mold', quantity: 1, unit_type: 'mold', price: 10271.0, amount: 10271.0 },
                ]);
            } else {
                setMoldItems(computedMolds);
            }
        }
    }, [isOpen, operation, containers, docType]);

    // Build Current Document Overrides Payload
    const buildOverridesPayload = () => ({
        doc_type: docType,
        invoice_number: invoiceNumber,
        buyer_reference: buyerReference,
        issue_date: issueDate,
        due_date: dueDate,
        incoterm: incoterm,
        currency: currency,
        buyer: {
            company_name: buyerData.company_name,
            tax_id: buyerData.tax_id,
            address_line1: buyerData.address_line1,
            address_line2: buyerData.address_line2,
            phone: buyerData.phone,
            email: buyerData.email,
        },
        seller: {
            name: shipperName,
            address: shipperAddress,
            phone: shipperContact,
        },
        shipper: {
            name: shipperName,
            address: shipperAddress,
            contact: shipperContact,
            email: shipperEmail,
        },
        shipping: {
            method_of_dispatch: methodOfDispatch,
            type_of_shipment: typeOfShipment,
            port_of_loading: portOfLoading,
            port_of_discharge: portOfDischarge,
            lead_time: leadTime,
            delivery_date: deliveryDate,
            pct_primeiro: pctPrimeiro,
            pct_segundo: pctSegundo,
            payment_text: formattedPaymentText,
        },
        manufacturer: {
            name: mfgName || shipperName,
            address: mfgAddress || shipperAddress,
            email: mfgEmail || shipperEmail,
        },
        bank: {
            beneficiary_name: beneficiaryName,
            beneficiary_address: beneficiaryAddress,
            beneficiary_account_number: beneficiaryAccount,
            swift_code: swiftCode,
            beneficiary_bank: beneficiaryBank,
            beneficiary_bank_address: beneficiaryBankAddress,
            bank_code: bankCode,
            branch_code: branchCode,
        },
        signatory: {
            signatory_company: signatoryCompany || shipperName,
            authorized_signatory: signatory1,
            authorized_signatory_2: signatory2,
        },
        mold_factory_id: selectedMoldFactoryId,
        logo_url: effectiveMoldLogo,
        contract_number: invoiceNumber,
        contract_value: typeof contractValue === 'number' ? contractValue : 0,
        installment_label: installmentLabel,
        additional_info: additionalInfoText || defaultMoldAdditionalInfo,
        custom_payment_text: customPaymentText,
        mold_items: moldItems,
    });

    // Save All: Persist Overrides to Operation and Sync Items to Catalog
    const handleSaveAll = async () => {
        if (!operation?.id) return;
        setIsSaving(true);
        const overridesPayload = buildOverridesPayload();
        const existingOverrides = (operation as any)?.document_overrides || {};
        const updatedOverrides = {
            ...existingOverrides,
            [docType === 'mold' ? 'mold' : 'proforma']: overridesPayload,
        };
        if (docType !== 'mold') {
            Object.assign(updatedOverrides, overridesPayload);
        }

        try {
            // 1. Update Operation Header and Document Overrides
            await api.patch(`/purchase/operations/${operation.id}`, {
                ...(docType !== 'mold' ? {
                    invoice_number: invoiceNumber,
                    incoterms: incoterm,
                    dispatch_port: portOfDischarge,
                    financeiro_pct_primeiro: pctPrimeiro,
                    financeiro_pct_segundo: pctSegundo,
                } : {}),
                document_overrides: updatedOverrides,
            });

            // 2. Update Items (Code, Description, and propagate to Catalog)
            const containerItems = containers.flatMap(c => c.items || []);
            const rawList = containerItems.length > 0 ? containerItems : (operation?.items || []);
            let anyCatalogSync = false;

            for (const it of rawList) {
                const edit = editableItems[it.id];
                if (edit) {
                    await api.patch(`/purchase/operations/${operation.id}/items/${it.id}`, {
                        product_code: edit.product_code,
                        description: edit.description,
                        sync_to_catalog: edit.sync_to_catalog,
                    });
                    if (edit.sync_to_catalog) anyCatalogSync = true;
                }
            }

            toast.success(
                anyCatalogSync
                    ? 'Alterações salvas na operação e ficha técnica propagada para o Catálogo de Produtos!'
                    : 'Alterações salvas na operação com sucesso!'
            );

            onUpdated?.();
        } catch (err: any) {
            console.error('Error saving document studio overrides:', err);
            const detailMsg = err?.response?.data?.detail;
            toast.error(typeof detailMsg === 'string' ? detailMsg : 'Erro ao salvar alterações. Verifique os campos.');
        } finally {
            setIsSaving(false);
        }
    };

    // Save Factory Template into purchase_supplier_factory or mold_factory
    const handleSaveFactoryTemplate = async () => {
        const rawSupplier = shipperName || containers[0]?.supplier || operation?.items?.[0]?.supplier || '';
        if (!rawSupplier) {
            toast.error('Informe o nome da Fábrica para salvar o template.');
            return;
        }

        if (docType === 'mold') {
            const currentMold = availableMoldFactories.find(f => f.id === selectedMoldFactoryId);
            const moldPayload = {
                name: currentMold?.name || rawSupplier.split(' ')[0] || rawSupplier,
                logo_url: effectiveMoldLogo || moldLogoUrl || currentMold?.logo_url || '',
                seller_name: shipperName,
                seller_address: shipperAddress,
                seller_phone: shipperContact,
                port_of_loading: portOfLoading,
                beneficiary_name: beneficiaryName,
                beneficiary_address: beneficiaryAddress,
                beneficiary_account: beneficiaryAccount,
                swift_code: swiftCode,
                beneficiary_bank: beneficiaryBank,
                beneficiary_bank_address: beneficiaryBankAddress,
                bank_code: bankCode,
                branch_code: branchCode,
                signatory_company: signatoryCompany || shipperName,
                authorized_signatory: signatory1,
                authorized_signatory_2: signatory2,
            };

            try {
                const targetId = selectedMoldFactoryId;
                if (targetId) {
                    await api.put(`/purchase/mold-factories/${targetId}`, moldPayload);
                    toast.success('Template do Molde atualizado com sucesso no catálogo!');
                } else {
                    const res = await api.post('/purchase/mold-factories', moldPayload);
                    toast.success('Novo template do Molde cadastrado com sucesso!');
                    if (res.data?.id) setSelectedMoldFactoryId(res.data.id);
                }
                const refreshed = await api.get('/purchase/mold-factories');
                setAvailableMoldFactories(refreshed.data || []);
            } catch {
                toast.error('Não foi possível salvar o template do molde.');
            }
            return;
        }

        const factoryPayload = {
            name: rawSupplier.split(' ')[0] || rawSupplier,
            shipper_name: shipperName,
            shipper_address: shipperAddress,
            shipper_contact: shipperContact,
            shipper_email: shipperEmail,
            port_of_loading: portOfLoading,
            factory_name: mfgName || shipperName,
            factory_address: mfgAddress || shipperAddress,
            factory_email: mfgEmail || shipperEmail,
            beneficiary_name: beneficiaryName,
            beneficiary_address: beneficiaryAddress,
            beneficiary_account_number: beneficiaryAccount,
            swift_code: swiftCode,
            beneficiary_bank: beneficiaryBank,
            beneficiary_bank_address: beneficiaryBankAddress,
            signatory_company: signatoryCompany || shipperName,
            authorized_signatory: signatory1,
            authorized_signatory_2: signatory2,
        };

        try {
            const check = await api.get('/purchase/factories', { params: { search: rawSupplier.trim() } });
            const existing = check.data?.[0];
            const targetId = selectedFactoryId || existing?.id;
            if (targetId) {
                await api.put(`/purchase/factories/${targetId}`, factoryPayload);
                toast.success('Template da fábrica atualizado com sucesso no catálogo!');
            } else {
                const res = await api.post('/purchase/factories', factoryPayload);
                toast.success('Novo template da fábrica cadastrado com sucesso!');
                if (res.data?.id) setSelectedFactoryId(res.data.id);
            }
            const refreshed = await api.get('/purchase/factories');
            setAvailableFactories(refreshed.data || []);
        } catch {
            toast.error('Não foi possível salvar o template da fábrica.');
        }
    };

    // Download XLSX with Overrides
    const handleDownloadXlsx = async () => {
        if (!operation?.id) return;
        setIsExporting(true);

        const overridesPayload = buildOverridesPayload();
        const endpoint = docType === 'mold'
            ? `/reports/operations/${operation.id}/mold`
            : `/reports/operations/${operation.id}/proforma`;
        const filePrefix = docType === 'mold' ? 'proforma_mold' : 'proforma';

        try {
            const res = await api.post(endpoint, overridesPayload, {
                responseType: 'blob',
            });
            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${filePrefix}_${invoiceNumber || operation.name}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success(docType === 'mold' ? 'Proforma Mold (70%) exportada com sucesso!' : 'Proforma Invoice (PI) exportada com sucesso!');
        } catch {
            toast.error('Erro ao gerar documento customizado. Tente novamente.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
            <DialogContent className="max-w-screen-2xl sm:max-w-screen-2xl w-full h-[92vh] max-h-[960px] p-0 sm:p-0 gap-0 flex flex-col overflow-hidden bg-slate-100 dark:bg-zinc-950 border-border">
                {/* ── 1. Top Bar / Modal Header ── */}
                <div className="flex items-center justify-between px-6 py-3.5 pr-14 border-b bg-card shrink-0 gap-4">
                    <div className="flex items-center gap-3">
                        <div className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-lg",
                            docType === 'mold'
                                ? "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400"
                                : "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
                        )}>
                            {docType === 'mold' ? (
                                <Wrench className="h-5 w-5" />
                            ) : (
                                <FileSpreadsheet className="h-5 w-5" />
                            )}
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <DialogTitle className="text-base font-bold text-foreground">
                                    Studio de Documentos: {docType === 'mold' ? 'Proforma Mold (Molde)' : 'Proforma Invoice (PI)'}
                                </DialogTitle>
                                <Badge
                                    variant="outline"
                                    className={cn(
                                        "text-[10px] uppercase font-bold tracking-wider",
                                        docType === 'mold'
                                            ? "text-purple-600 border-purple-200 dark:border-purple-900 bg-purple-50/50"
                                            : "text-blue-600 border-blue-200 dark:border-blue-900 bg-blue-50/50"
                                    )}
                                >
                                    Preview & Edição
                                </Badge>
                            </div>
                            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                {operation?.name || 'Operação de Compras'} · {containers.length} Contêiner(es) · {items.length} Itens Consolidados
                            </DialogDescription>
                        </div>
                    </div>

                    {/* View Controls & Action Button */}
                    <div className="flex items-center gap-2.5">
                        {/* View Mode Toggle */}
                        <div className="hidden md:flex items-center bg-muted p-0.5 rounded-lg border text-xs">
                            <button
                                type="button"
                                onClick={() => setViewMode('split')}
                                className={cn(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5",
                                    viewMode === 'split' ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <span className={cn(
                                    "w-2 h-2 rounded-full",
                                    docType === 'mold' ? "bg-purple-500" : "bg-blue-500"
                                )} />
                                Dividido
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('preview')}
                                className={cn(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5",
                                    viewMode === 'preview' ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Eye className="w-3.5 h-3.5" />
                                Somente Folha
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('edit')}
                                className={cn(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5",
                                    viewMode === 'edit' ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Edit3 className="w-3.5 h-3.5" />
                                Somente Edição
                            </button>
                        </div>

                        {/* Save Changes Button */}
                        <Button
                            size="sm"
                            onClick={handleSaveAll}
                            disabled={isSaving}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer shadow-xs gap-1.5"
                        >
                            {isSaving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Save className="w-3.5 h-3.5" />
                            )}
                            <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
                        </Button>

                        {/* Export Button */}
                        <Button
                            size="sm"
                            onClick={handleDownloadXlsx}
                            disabled={isExporting}
                            className={cn(
                                "text-white font-semibold cursor-pointer shadow-xs",
                                docType === 'mold'
                                    ? "bg-purple-600 hover:bg-purple-700"
                                    : "bg-blue-600 hover:bg-blue-700"
                            )}
                        >
                            {isExporting ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                            ) : (
                                <Download className="w-3.5 h-3.5 mr-1.5" />
                            )}
                            <span>{isExporting ? 'Exportando...' : (docType === 'mold' ? 'Baixar Mold XLSX' : 'Baixar XLSX Oficial')}</span>
                        </Button>
                    </div>
                </div>

                {/* ── 2. Modal Body (Split Layout: Edit Form + Sheet Preview) ── */}
                <div className="flex-1 flex overflow-hidden">
                    {/* LEFT PANEL: Controls & Fields */}
                    {(viewMode === 'split' || viewMode === 'edit') && (
                        <div className={cn(
                            "border-r bg-card flex flex-col shrink-0 overflow-hidden transition-all duration-200",
                            viewMode === 'edit' ? "w-full" : "w-[360px] md:w-[380px] lg:w-[420px]"
                        )}>
                            {/* Tabs Navigation */}
                            <div className="p-3 border-b bg-muted/40 shrink-0">
                                <div className="grid grid-cols-4 gap-1 bg-muted p-1 rounded-lg text-xs">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('buyer')}
                                        className={cn(
                                            "flex flex-col items-center justify-center py-1.5 px-1 rounded-md font-medium transition-all text-[11px]",
                                            activeTab === 'buyer' ? "bg-card text-foreground shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Building2 className="w-3.5 h-3.5 mb-1" />
                                        <span>Comprador</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('shipping')}
                                        className={cn(
                                            "flex flex-col items-center justify-center py-1.5 px-1 rounded-md font-medium transition-all text-[11px]",
                                            activeTab === 'shipping' ? "bg-card text-foreground shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Truck className="w-3.5 h-3.5 mb-1" />
                                        <span>{docType === 'mold' ? 'Termos/Emenda' : 'Envio/Termos'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('factory')}
                                        className={cn(
                                            "flex flex-col items-center justify-center py-1.5 px-1 rounded-md font-medium transition-all text-[11px]",
                                            activeTab === 'factory' ? "bg-card text-foreground shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <CreditCard className="w-3.5 h-3.5 mb-1" />
                                        <span>{docType === 'mold' ? 'Molde/Banco' : 'Fábrica/Banco'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('items')}
                                        className={cn(
                                            "flex flex-col items-center justify-center py-1.5 px-1 rounded-md font-medium transition-all text-[11px]",
                                            activeTab === 'items' ? "bg-card text-foreground shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Package className="w-3.5 h-3.5 mb-1" />
                                        <span>{docType === 'mold' ? `Moldes (${moldItems.length})` : `Itens (${items.length})`}</span>
                                    </button>
                                </div>
                            </div>

                            {/* Tab Content Form */}
                            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                                {/* TAB 1: BUYER / CONSIGNEE */}
                                {activeTab === 'buyer' && (
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                                Empresa Compradora (Buyer / Consignee)
                                            </Label>
                                            <button
                                                type="button"
                                                onClick={() => setBuyerData(docType === 'mold' ? { ...BUYER_PRESETS[1] } : { ...BUYER_PRESETS[0] })}
                                                className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                                                title="Restaurar valores padrão"
                                            >
                                                <RotateCcw className="w-3 h-3" />
                                                Restaurar padrão
                                            </button>
                                        </div>

                                        {/* Presets Grid */}
                                        <div className="grid grid-cols-2 gap-2">
                                            {BUYER_PRESETS.map(p => (
                                                <button
                                                    key={p.id}
                                                    type="button"
                                                    onClick={() => setBuyerData({ ...p })}
                                                    className={cn(
                                                        "p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between",
                                                        buyerData.tax_id === p.tax_id
                                                            ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 text-blue-950 dark:text-blue-100 ring-1 ring-blue-500"
                                                            : "border-border bg-card hover:bg-muted text-muted-foreground"
                                                    )}
                                                >
                                                    <div className="font-bold text-[11px] truncate">{p.label}</div>
                                                    <div className="text-[10px] opacity-80 mt-1">CNPJ: {p.tax_id}</div>
                                                </button>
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
                                )}

                                {/* TAB 2: SHIPPING & TERMS */}
                                {activeTab === 'shipping' && (
                                    <div className="space-y-4">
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
                                                                className="h-8 text-xs font-mono font-bold"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="buy_ref" className="text-[11px]">Buyer Reference</Label>
                                                            <Input
                                                                id="buy_ref"
                                                                value={buyerReference}
                                                                onChange={e => setBuyerReference(e.target.value)}
                                                                placeholder="Vazio ou Ref do Comprador"
                                                                className="h-8 text-xs"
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
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="due_dt" className="text-[11px]">Due Date (Vencimento)</Label>
                                                            <Input
                                                                id="due_dt"
                                                                type="date"
                                                                value={dueDate}
                                                                onChange={e => setDueDate(e.target.value)}
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="pt-2 border-t space-y-3">
                                                    <div className="flex items-center justify-between">
                                                        <div className="font-semibold text-foreground text-xs">Condições de Pagamento / Parcelamento</div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setCustomPaymentText('')}
                                                            className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                                                        >
                                                            <RotateCcw className="w-2.5 h-2.5" />
                                                            Restaurar texto padrão
                                                        </button>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div className="space-y-1">
                                                            <Label htmlFor="inst_label" className="text-[11px]">Identificação da Parcela</Label>
                                                            <Input
                                                                id="inst_label"
                                                                value={installmentLabel}
                                                                onChange={e => setInstallmentLabel(e.target.value)}
                                                                placeholder="SECOND INSTALLMENT"
                                                                className="h-8 text-xs font-semibold"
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
                                                                className="h-8 text-xs font-mono font-semibold"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label htmlFor="pay_custom" className="text-[11px]">Terms / Method of Payment (Texto na Folha)</Label>
                                                        <textarea
                                                            id="pay_custom"
                                                            rows={4}
                                                            placeholder={defaultMoldPaymentText}
                                                            value={customPaymentText}
                                                            onChange={e => setCustomPaymentText(e.target.value)}
                                                            className="w-full text-xs p-2 rounded-md border border-input bg-transparent resize-none font-mono leading-relaxed"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="pt-2 border-t space-y-3">
                                                    <div className="flex items-center justify-between">
                                                        <div className="font-semibold text-foreground text-xs">Informações Adicionais (Additional Info)</div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setAdditionalInfoText('')}
                                                            className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                                                        >
                                                            <RotateCcw className="w-2.5 h-2.5" />
                                                            Restaurar texto padrão
                                                        </button>
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label htmlFor="add_info_custom" className="text-[11px]">Additional Info / Amendment (Texto na Folha)</Label>
                                                        <textarea
                                                            id="add_info_custom"
                                                            rows={3}
                                                            placeholder={defaultMoldAdditionalInfo}
                                                            value={additionalInfoText}
                                                            onChange={e => setAdditionalInfoText(e.target.value)}
                                                            className="w-full text-xs p-2 rounded-md border border-input bg-transparent resize-none font-mono leading-relaxed"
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
                                                                className="h-8 text-xs font-mono font-bold"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="buy_ref" className="text-[11px]">Buyer Reference</Label>
                                                            <Input
                                                                id="buy_ref"
                                                                value={buyerReference}
                                                                onChange={e => setBuyerReference(e.target.value)}
                                                                placeholder="Vazio (preenchido pela fábrica)"
                                                                className="h-8 text-xs"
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
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="due_dt" className="text-[11px]">Due Date (Vencimento)</Label>
                                                            <Input
                                                                id="due_dt"
                                                                type="date"
                                                                value={dueDate}
                                                                onChange={e => setDueDate(e.target.value)}
                                                                className="h-8 text-xs"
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
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="pod" className="text-[11px]">Port of Discharge (Destino BR)</Label>
                                                            <Input
                                                                id="pod"
                                                                value={portOfDischarge}
                                                                onChange={e => setPortOfDischarge(e.target.value)}
                                                                className="h-8 text-xs font-semibold"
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
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="ship_type" className="text-[11px]">Type</Label>
                                                            <Input
                                                                id="ship_type"
                                                                value={typeOfShipment}
                                                                onChange={e => setTypeOfShipment(e.target.value)}
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="incoterm_in" className="text-[11px]">Incoterm</Label>
                                                            <Input
                                                                id="incoterm_in"
                                                                value={incoterm}
                                                                onChange={e => setIncoterm(e.target.value)}
                                                                className="h-8 text-xs font-bold"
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
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label htmlFor="delivery_dt" className="text-[11px]">Delivery Date</Label>
                                                            <Input
                                                                id="delivery_dt"
                                                                value={deliveryDate}
                                                                onChange={e => setDeliveryDate(e.target.value)}
                                                                className="h-8 text-xs"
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
                                                                className="h-8 text-xs"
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
                                                                className="h-8 text-xs"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label htmlFor="pay_custom" className="text-[11px]">Texto do Pagamento (Override Manual)</Label>
                                                        <textarea
                                                            id="pay_custom"
                                                            rows={2}
                                                            placeholder={formattedPaymentText}
                                                            value={customPaymentText}
                                                            onChange={e => setCustomPaymentText(e.target.value)}
                                                            className="w-full text-xs p-2 rounded-md border border-input bg-transparent resize-none font-mono"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* TAB 3: FACTORY & BANK */}
                                {activeTab === 'factory' && (
                                    <div className="space-y-4">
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
                                                                <button
                                                                    key={mf.id}
                                                                    type="button"
                                                                    onClick={() => applyMoldFactory(mf)}
                                                                    className={cn(
                                                                        "p-2 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2.5",
                                                                        isSelected
                                                                            ? "border-purple-500 bg-purple-50/60 dark:bg-purple-950/40 text-purple-950 dark:text-purple-100 ring-1 ring-purple-500 shadow-xs"
                                                                            : "border-border bg-card hover:bg-muted text-muted-foreground"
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
                                                                                    <span className="text-[8px] bg-purple-600 text-white font-bold px-1 py-0.2 rounded-xs uppercase tracking-wider">
                                                                                        Ativo
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <div className="text-[10px] opacity-80 truncate">
                                                                                Seller: {mf.seller_name || '—'}
                                                                            </div>
                                                                            {mf.beneficiary_bank && (
                                                                                <div className="text-[9px] opacity-70 truncate font-mono">
                                                                                    {mf.beneficiary_bank} {mf.swift_code ? `· ${mf.swift_code}` : ''}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </button>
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
                                                        className="text-purple-600 hover:text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-1 font-medium"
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
                                                                <button
                                                                    key={f.id}
                                                                    type="button"
                                                                    onClick={() => applySupplierFactory(f)}
                                                                    className={cn(
                                                                        "p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between",
                                                                        isSelected
                                                                            ? "border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 ring-1 ring-blue-500 shadow-xs"
                                                                            : "border-border bg-card hover:bg-muted text-muted-foreground"
                                                                    )}
                                                                >
                                                                    <div className="font-bold text-[11px] truncate flex items-center justify-between">
                                                                        <span className="truncate">{f.name}</span>
                                                                        {isSelected && (
                                                                            <span className="text-[9px] bg-blue-600 text-white font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-wider">
                                                                                Ativo
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div className="text-[10px] opacity-80 mt-1 truncate">
                                                                        Shipper: {f.shipper_name || '—'}
                                                                    </div>
                                                                    {f.shipper_contact && (
                                                                        <div className="text-[9.5px] opacity-70 mt-0.5 truncate">
                                                                            Tel: {f.shipper_contact}
                                                                        </div>
                                                                    )}
                                                                </button>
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
                                                            <button
                                                                type="button"
                                                                onClick={() => setMoldLogoUrl('/logos/aoja_logo.png')}
                                                                className="text-[10px] text-purple-600 hover:text-purple-700 dark:text-purple-400 hover:underline font-medium cursor-pointer"
                                                            >
                                                                Selo AOJA
                                                            </button>
                                                            {moldLogoUrl && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setMoldLogoUrl('')}
                                                                    className="text-[10px] text-muted-foreground hover:text-rose-600 cursor-pointer"
                                                                >
                                                                    Limpar
                                                                </button>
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
                                                    className="w-full text-xs gap-1.5 border-dashed hover:bg-muted font-medium cursor-pointer"
                                                >
                                                    <Factory className="w-3.5 h-3.5 text-primary" />
                                                    {docType === 'mold' ? 'Salvar Dados como Template do Molde' : 'Salvar Dados como Template da Fábrica'}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* TAB 4: ITEMS LIST (EDITÁVEL COM PROPAGAÇÃO AO CATÁLOGO) */}
                                {activeTab === 'items' && (
                                    <div className="space-y-3.5">
                                        {docType === 'mold' ? (
                                            <>
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <div className="font-semibold text-foreground text-xs">
                                                            Itens do Molde / Tooling
                                                        </div>
                                                        <p className="text-[10px] text-muted-foreground">
                                                            {moldItems.length} molde{moldItems.length === 1 ? '' : 's'} · Total USD {totalMoldAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                        </p>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={handleAddMoldItem}
                                                        className="h-7 text-xs gap-1"
                                                    >
                                                        <Plus className="w-3.5 h-3.5" />
                                                        Adicionar Molde
                                                    </Button>
                                                </div>

                                                <div className="space-y-3">
                                                    {moldItems.map((item, idx) => (
                                                        <div
                                                            key={item.id || idx}
                                                            className="p-3.5 rounded-lg border border-border bg-card shadow-xs space-y-3 text-xs"
                                                        >
                                                            {/* Item Header */}
                                                            <div className="flex items-center justify-between gap-3 border-b pb-2">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-9 h-9 rounded border bg-white dark:bg-zinc-900 shrink-0 overflow-hidden flex items-center justify-center p-0.5">
                                                                        <img
                                                                            src="/logos/mold_tool_photo.png"
                                                                            alt="Mold"
                                                                            className="w-full h-full object-contain"
                                                                            onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                                                        />
                                                                    </div>
                                                                    <div>
                                                                        <span className="font-bold text-foreground text-xs">Linha #{idx + 1}</span>
                                                                        <div className="text-[10px] text-muted-foreground font-mono">
                                                                            {item.unit_type || 'mold'}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div className="flex items-center gap-3">
                                                                    <div className="text-right">
                                                                        <div className="font-bold text-foreground font-mono text-xs">
                                                                            ${item.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                        </div>
                                                                        <div className="text-[10px] text-muted-foreground">
                                                                            {item.quantity} {item.unit_type || 'mold'} × ${item.price.toFixed(2)}
                                                                        </div>
                                                                    </div>
                                                                    {moldItems.length > 1 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleRemoveMoldItem(idx)}
                                                                            className="p-1 text-muted-foreground hover:text-red-500 rounded transition-colors"
                                                                            title="Remover este molde"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Fields */}
                                                            <div className="space-y-2 pt-0.5">
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                        Goods Description (Descrição Oficial na Fatura)
                                                                    </Label>
                                                                    <Input
                                                                        value={item.description}
                                                                        onChange={e => handleUpdateMoldItem(idx, 'description', e.target.value)}
                                                                        placeholder="High Quality Steel 2l air fryer Injection Mold"
                                                                        className="h-8 text-xs font-medium"
                                                                    />
                                                                </div>

                                                                <div className="grid grid-cols-4 gap-2">
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                            Product Code
                                                                        </Label>
                                                                        <Input
                                                                            value={item.product_code || ''}
                                                                            onChange={e => handleUpdateMoldItem(idx, 'product_code', e.target.value)}
                                                                            placeholder="Opcional"
                                                                            className="h-8 text-xs font-mono"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                            Quantidade
                                                                        </Label>
                                                                        <Input
                                                                            type="number"
                                                                            min={1}
                                                                            value={item.quantity}
                                                                            onChange={e => handleUpdateMoldItem(idx, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                                                                            className="h-8 text-xs font-mono"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                            Unit Type
                                                                        </Label>
                                                                        <Input
                                                                            value={item.unit_type}
                                                                            onChange={e => handleUpdateMoldItem(idx, 'unit_type', e.target.value)}
                                                                            placeholder="mold"
                                                                            className="h-8 text-xs font-mono"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                            Preço Unit. ($)
                                                                        </Label>
                                                                        <Input
                                                                            type="number"
                                                                            step="0.01"
                                                                            min={0}
                                                                            value={item.price}
                                                                            onChange={e => handleUpdateMoldItem(idx, 'price', parseFloat(e.target.value) || 0)}
                                                                            className="h-8 text-xs font-mono font-semibold"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}

                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={handleAddMoldItem}
                                                        className="w-full gap-1.5 border-dashed h-9 text-xs"
                                                    >
                                                        <Plus className="w-3.5 h-3.5" />
                                                        Adicionar Outro Molde
                                                    </Button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center justify-between">
                                                    <div className="font-semibold text-foreground text-xs">
                                                        Produtos na Proforma
                                                    </div>
                                                    <span className="text-[11px] text-muted-foreground">{totalQuantity} pcs · USD {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                                                </div>

                                                <div className="space-y-3">
                                                    {rawItemList.map((item) => {
                                                        const edit = editableItems[item.id] || {
                                                            product_code: item.product_code || '',
                                                            description: item.description || '',
                                                            sync_to_catalog: true,
                                                        };
                                                        const details = resolveItemDetails(item);
                                                        const itemUnitPrice = (item.unit_fob ? Math.round(item.unit_fob * 0.30 * 100) / 100 : (item.unit_exw ? Math.round(item.unit_exw * 100) / 100 : 0)) || 0;
                                                        const totalItemVal = item.quantity ? Math.round(item.quantity * itemUnitPrice * 100) / 100 : item.total_exw || 0;

                                                        return (
                                                            <div
                                                                key={item.id}
                                                                className="p-3.5 rounded-lg border border-border bg-card shadow-xs space-y-3 text-xs"
                                                            >
                                                                {/* Header: Photo, Name, SKU, and Totals */}
                                                                <div className="flex items-center justify-between gap-3 border-b pb-2.5">
                                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                                        <div className="w-10 h-10 rounded border bg-white dark:bg-zinc-900 shrink-0 overflow-hidden flex items-center justify-center">
                                                                            {details.photoUrl ? (
                                                                                <img
                                                                                    src={details.photoUrl}
                                                                                    alt={item.product_name}
                                                                                    className="w-full h-full object-contain"
                                                                                    onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                                                                />
                                                                            ) : (
                                                                                <Package className="w-4 h-4 text-muted-foreground/50" />
                                                                            )}
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <div className="font-bold text-foreground text-sm truncate">{item.product_name}</div>
                                                                            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                                                                                <span>SKU: {item.product_sku || '—'}</span>
                                                                                {item.variants && item.variants.length > 0 && (
                                                                                    <span className="text-[10px] text-primary font-medium">
                                                                                        ({item.variants.length} voltagens: {item.variants.map(v => v.voltage).join(', ')})
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div className="text-right shrink-0">
                                                                        <div className="font-bold text-foreground font-mono">
                                                                            ${totalItemVal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                                                        </div>
                                                                        <div className="text-[10px] text-muted-foreground">
                                                                            {item.quantity} un · Unit ${itemUnitPrice.toFixed(2)}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                {/* Edit Fields */}
                                                                <div className="space-y-2.5 pt-0.5">
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                            Código de Fábrica / Modelo (PI)
                                                                        </Label>
                                                                        <Input
                                                                            value={edit.product_code}
                                                                            onChange={e => {
                                                                                const val = e.target.value;
                                                                                setEditableItems(prev => ({
                                                                                    ...prev,
                                                                                    [item.id]: {
                                                                                        ...prev[item.id],
                                                                                        product_code: val,
                                                                                    }
                                                                                }));
                                                                            }}
                                                                            placeholder="Ex: RA862D"
                                                                            className="h-8 text-xs font-mono font-bold max-w-xs"
                                                                        />
                                                                    </div>

                                                                    <div className="space-y-1">
                                                                        <div className="flex items-center justify-between">
                                                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">
                                                                                Ficha Técnica / Goods Description (Folha PI)
                                                                            </Label>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    const pName = item.product_name || '';
                                                                                    const pCode = edit.product_code || details.productCode || '';
                                                                                    const volt = (item.voltage || '127V').replace('~', '').trim();
                                                                                    let spec = '';
                                                                                    if (pCode === 'RA311M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                                                    else if (pCode === 'RA862D') spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                                                    else if (pCode === 'RC008') spec = `Voltage: ${volt}~60Hz | Capacity: 12L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
                                                                                    else spec = `${pName} | Voltage: ${volt}`;

                                                                                    setEditableItems(prev => ({
                                                                                        ...prev,
                                                                                        [item.id]: {
                                                                                            ...prev[item.id],
                                                                                            description: spec,
                                                                                        }
                                                                                    }));
                                                                                }}
                                                                                className="text-[10px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                                                                            >
                                                                                <RotateCcw className="w-2.5 h-2.5" />
                                                                                Restaurar ficha padrão
                                                                            </button>
                                                                        </div>
                                                                        <textarea
                                                                            value={edit.description}
                                                                            onChange={e => {
                                                                                const val = e.target.value;
                                                                                setEditableItems(prev => ({
                                                                                    ...prev,
                                                                                    [item.id]: {
                                                                                        ...prev[item.id],
                                                                                        description: val,
                                                                                    }
                                                                                }));
                                                                            }}
                                                                            rows={3}
                                                                            className="w-full text-xs font-mono p-2 border border-border rounded-md bg-background focus:outline-hidden focus:ring-1 focus:ring-ring resize-y leading-relaxed"
                                                                            placeholder="Ex: Controlling Mode: digital | Voltage: 127V~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes"
                                                                        />
                                                                    </div>

                                                                    {/* Sync to Catalog Checkbox */}
                                                                    <label className="flex items-center gap-2.5 text-[11px] cursor-pointer select-none bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 p-2.5 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={edit.sync_to_catalog}
                                                                            onChange={e => {
                                                                                const val = e.target.checked;
                                                                                setEditableItems(prev => ({
                                                                                    ...prev,
                                                                                    [item.id]: {
                                                                                        ...prev[item.id],
                                                                                        sync_to_catalog: val,
                                                                                    }
                                                                                }));
                                                                            }}
                                                                            className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                                                                        />
                                                                        <div className="flex-1">
                                                                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                                                                Salvar também no Catálogo de Produtos
                                                                            </span>
                                                                            <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400 font-normal mt-0.5">
                                                                                Atualiza a ficha técnica padrão de &quot;{item.product_name}&quot; para todas as compras futuras deste item.
                                                                            </p>
                                                                        </div>
                                                                    </label>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* RIGHT PANEL: Live Sheet Preview (Folha de PI Estilizada) */}
                    {(viewMode === 'split' || viewMode === 'preview') && (
                        <div className="flex-1 min-w-0 overflow-y-auto p-4 md:p-6 lg:p-8 bg-slate-200/60 dark:bg-zinc-900 flex justify-center items-start">
                            {docType === 'mold' ? (
                                /* Dedicated Mold Sheet Canvas (Matching factory invoice standard) */
                                <div className="w-full max-w-[880px] bg-white text-zinc-900 shadow-xl border border-slate-300 dark:border-zinc-700 rounded-sm p-6 sm:p-8 text-[11px] font-sans transition-all shrink-0">
                                    {/* Document Title */}
                                    <div className="text-center font-bold text-[16px] tracking-wider text-zinc-950 mb-3 uppercase">
                                        PROFORMA INVOICE
                                    </div>

                                    {/* ── Header Section (Seller, Logo, Invoice Meta) ── */}
                                    <div className="grid grid-cols-12 border border-zinc-900 divide-x divide-zinc-900 mb-0">
                                        {/* Left: Seller Details (Cols 1-6) */}
                                        <div className="col-span-6 p-3 bg-white text-[10px] space-y-0.5 leading-snug">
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
                                                className="text-[#0562c1] underline font-normal leading-snug font-[Tahoma,sans-serif] block cursor-pointer"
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
                                        <div className="grid grid-cols-[12%_15%_41%_8%_8%_8%_8%] bg-white text-zinc-800 font-normal text-[10px] border-b border-zinc-900 divide-x divide-zinc-900 text-center py-1">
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
                                                <div key={item.id || idx} className="grid grid-cols-[12%_15%_41%_8%_8%_8%_8%] divide-x divide-zinc-900 items-stretch min-h-[55px] text-[10px]">
                                                    <div className="flex items-center justify-center p-2 font-bold text-zinc-950 text-center">
                                                        {item.product_code || ''}
                                                    </div>
                                                    <div className="flex items-center justify-center p-1 bg-white">
                                                        <img
                                                            src="/logos/mold_tool_photo.png"
                                                            alt="Mold Tool"
                                                            className="max-h-[50px] max-w-[75px] object-contain"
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
                                            <div className="grid grid-cols-[92%_8%] divide-x divide-zinc-900 bg-white border-t border-zinc-900 py-1 text-[10px]">
                                                <div className="px-3 text-left font-normal text-zinc-900 flex items-center justify-start font-[Tahoma,sans-serif]">Total This Page</div>
                                                <div className="text-right font-mono font-bold text-zinc-950 flex items-center justify-between px-2">
                                                    <span>$</span>
                                                    <span>{totalMoldAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                </div>
                                            </div>

                                            {/* Consignment Total */}
                                            <div className="grid grid-cols-[92%_8%] divide-x divide-zinc-900 bg-white border-t border-zinc-900 py-1 text-[10px]">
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
                                                <div>Beneficiary Bank's Address: {beneficiaryBankAddress || '—'}{bankCode ? ` Bank Code: ${bankCode}` : ''}</div>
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
                            ) : (
                                /* A4 Document Canvas - Proforma Invoice */
                                <div className="w-full max-w-[880px] bg-white text-zinc-900 shadow-xl border border-slate-300 dark:border-zinc-700 rounded-sm p-6 sm:p-8 text-[11px] font-sans transition-all shrink-0">
                                    
                                    {/* Document Title */}
                                    <div className="text-center font-bold text-[16px] tracking-wider text-zinc-950 mb-3 uppercase">
                                        PROFORMA INVOICE
                                    </div>

                                    {/* ── Header Section ── */}
                                    <div className="grid grid-cols-12 border border-zinc-900 divide-x divide-zinc-900 mb-0">
                                        {/* Left: Shipper Details (Cols 1-7) */}
                                        <div className="col-span-7 p-3 bg-zinc-50/50">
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
                                        <div className="grid grid-cols-[12%_14%_44%_7%_7%_8%_8%] bg-white text-zinc-800 font-normal text-[10px] border-b border-zinc-900 divide-x divide-zinc-900 text-center py-1">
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
                                            {modelGroups.map((group) => {
                                                const numRows = Math.max(group.variants.length, 2);
                                                return (
                                                    <div key={group.productCode} className="grid grid-cols-[12%_14%_74%] divide-x divide-zinc-900 items-stretch">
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
                                                                    className="max-h-[85px] max-w-[95px] object-contain"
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
                                                                  <div key={idx} className="grid grid-cols-[59.45%_9.45%_9.45%_10.8%_10.8%] divide-x divide-zinc-900 min-h-[46px] items-stretch text-[10px]">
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
                                            <div className="grid grid-cols-[70%_7%_7%_8%_8%] divide-x divide-zinc-900 bg-white border-t border-zinc-900 py-1 text-[10px]">
                                                <div className="px-3 text-left font-normal text-zinc-800 flex items-center">Total This Page</div>
                                                <div className="text-center font-normal text-zinc-950 flex items-center justify-center">{totalQuantity}</div>
                                                <div></div>
                                                <div></div>
                                                <div className="text-center font-mono font-normal text-zinc-950 flex items-center justify-between px-2">
                                                    <span>$</span>
                                                    <span>{totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-[92%_8%] divide-x divide-zinc-900 bg-white py-1 text-[10px]">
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
                                            <div className="flex items-center justify-between px-3 py-1 bg-white border-b border-zinc-900">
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
                            )}
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
