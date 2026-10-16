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

import {
    BuyerProfile,
    MoldItemState,
    BUYER_PRESETS,
    amountToWordsUSD,
    moldAmountToWordsUSD,
    formatMoldFullDate,
    BuyerTab,
    ShippingTab,
    FactoryTab,
    ItemsTab,
    MoldSheet,
    ProformaSheet,
} from './document_preview';

export type { MoldItemState, BuyerProfile };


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
            if (lowerName.includes('2l') || lowerName.includes('ra220')) {
                pCode = 'RA220M';
            } else if (lowerName.includes('3l') || lowerName.includes('2.5l') || lowerName.includes('ra311')) {
                pCode = 'RA311M';
            } else if (lowerName.includes('4,5l dig') || lowerName.includes('4.5l dig') || lowerName.includes('ra430dv')) {
                pCode = 'RA430DV';
            } else if (lowerName.includes('4,5l anal') || lowerName.includes('4.5l anal') || lowerName.includes('ra430m') || lowerName.includes('4,5l') || lowerName.includes('4.5l')) {
                pCode = 'RA430M';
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
            if (pCode === 'RA220M') {
                photo = 'https://novoon.com.br/wp-content/uploads/2026/01/asdfasdfasd.webp';
            } else if (pCode === 'RA311M') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_744262-MLB111902427225_052026-F.webp';
            } else if (pCode === 'RA430M') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_777291-MLB109773122918_042026-F.webp';
            } else if (pCode === 'RA430DV') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_991907-MLB91746003503_092025-F.webp';
            } else if (pCode === 'RA862D') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_851801-MLB111912239935_052026-F.webp';
            } else if (pCode === 'RC008') {
                photo = 'https://http2.mlstatic.com/D_NQ_NP_2X_794295-MLA104455862743_012026-F.webp';
            }
        }

        let volt = vVoltage || it.voltage || '127V';
        volt = volt.replace('~', '').trim();
        let spec = itemEdit?.description !== undefined ? itemEdit.description : (it.description || '');
        if (!spec || !spec.includes('|') || !spec.includes('Capacity:')) {
            if (pCode === 'RA220M') {
                spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2L | Watt: 800W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RA311M') {
                spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RA430M') {
                spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RA430DV') {
                spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RA862D') {
                spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else if (pCode === 'RC008') {
                spec = `Voltage: ${volt}~60Hz | Capacity: 12L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes`;
            } else {
                spec = `${pName} | Voltage: ${volt}`;
            }
        } else if (vVoltage) {
            if (/Voltage\s*:\s*[^\|~]+?(?:\s*~60Hz)?(?=\s*(?:\||$))/i.test(spec)) {
                spec = spec.replace(/Voltage\s*:\s*[^\|~]+?(?:\s*~60Hz)?(?=\s*(?:\||$))/i, `Voltage: ${volt}~60Hz`);
            } else {
                spec = `${spec} | Voltage: ${volt}~60Hz`;
            }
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

        const orderMap: Record<string, number> = { 'RA311M': 1, 'RA862D': 2, 'RC008': 3, 'RA220M': 4, 'RA430M': 5, 'RA430DV': 6 };
        const sorted = Object.values(groups).sort((a, b) => (orderMap[a.productCode] || 99) - (orderMap[b.productCode] || 99));

        sorted.forEach(g => {
            if (g.productCode === 'RA311M') {
                g.variants.sort((a, b) => b.voltage.localeCompare(a.voltage)); // 220V first, then 127V
            } else {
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
                if (lowerName.includes('2l') || lowerName.includes('ra220')) pCode = 'RA220M';
                else if (lowerName.includes('3l') || lowerName.includes('2.5l') || lowerName.includes('ra311')) pCode = 'RA311M';
                else if (lowerName.includes('4,5l dig') || lowerName.includes('4.5l dig') || lowerName.includes('ra430dv')) pCode = 'RA430DV';
                else if (lowerName.includes('4,5l anal') || lowerName.includes('4.5l anal') || lowerName.includes('ra430m') || lowerName.includes('4,5l') || lowerName.includes('4.5l')) pCode = 'RA430M';
                else if (lowerName.includes('8l') || lowerName.includes('8ld') || lowerName.includes('ra862') || lowerName.includes('ra861')) pCode = 'RA862D';
                else if (lowerName.includes('12l') || lowerName.includes('rc008')) pCode = 'RC008';
                else pCode = pName;
            } else if (pCode === 'RA861D') pCode = 'RA862D';

            const volt = (it.voltage || '127V').replace('~', '').trim();
            let spec = it.description || '';
            if (!spec || !spec.includes('|') || !spec.includes('Capacity:')) {
                if (pCode === 'RA220M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2L | Watt: 800W | Temp: 80–200℃ | Timer: 60 minutes`;
                else if (pCode === 'RA311M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes`;
                else if (pCode === 'RA430M') spec = `Controlling Mode: mechanical | Voltage: ${volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes`;
                else if (pCode === 'RA430DV') spec = `Controlling Mode: digital | Voltage: ${volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes`;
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
                                    <BuyerTab
                                        docType={docType}
                                        buyerData={buyerData}
                                        setBuyerData={setBuyerData}
                                    />
                                )}

                                {/* TAB 2: SHIPPING & TERMS */}
                                {activeTab === 'shipping' && (
                                    <ShippingTab
                                        docType={docType}
                                        invoiceNumber={invoiceNumber}
                                        setInvoiceNumber={setInvoiceNumber}
                                        buyerReference={buyerReference}
                                        setBuyerReference={setBuyerReference}
                                        issueDate={issueDate}
                                        setIssueDate={setIssueDate}
                                        dueDate={dueDate}
                                        setDueDate={setDueDate}
                                        installmentLabel={installmentLabel}
                                        setInstallmentLabel={setInstallmentLabel}
                                        contractValue={contractValue}
                                        setContractValue={setContractValue}
                                        customPaymentText={customPaymentText}
                                        setCustomPaymentText={setCustomPaymentText}
                                        defaultMoldPaymentText={defaultMoldPaymentText}
                                        additionalInfoText={additionalInfoText}
                                        setAdditionalInfoText={setAdditionalInfoText}
                                        defaultMoldAdditionalInfo={defaultMoldAdditionalInfo}
                                        portOfLoading={portOfLoading}
                                        setPortOfLoading={setPortOfLoading}
                                        portOfDischarge={portOfDischarge}
                                        setPortOfDischarge={setPortOfDischarge}
                                        methodOfDispatch={methodOfDispatch}
                                        setMethodOfDispatch={setMethodOfDispatch}
                                        typeOfShipment={typeOfShipment}
                                        setTypeOfShipment={setTypeOfShipment}
                                        incoterm={incoterm}
                                        setIncoterm={setIncoterm}
                                        leadTime={leadTime}
                                        setLeadTime={setLeadTime}
                                        deliveryDate={deliveryDate}
                                        setDeliveryDate={setDeliveryDate}
                                        totalAmount={totalAmount}
                                        pctPrimeiro={pctPrimeiro}
                                        setPctPrimeiro={setPctPrimeiro}
                                        pctSegundo={pctSegundo}
                                        setPctSegundo={setPctSegundo}
                                        formattedPaymentText={formattedPaymentText}
                                    />
                                )}

                                {/* TAB 3: FACTORY & BANK */}
                                {activeTab === 'factory' && (
                                    <FactoryTab
                                        docType={docType}
                                        availableMoldFactories={availableMoldFactories}
                                        selectedMoldFactoryId={selectedMoldFactoryId}
                                        applyMoldFactory={applyMoldFactory}
                                        availableFactories={availableFactories}
                                        selectedFactoryId={selectedFactoryId}
                                        applySupplierFactory={applySupplierFactory}
                                        shipperName={shipperName}
                                        setShipperName={setShipperName}
                                        moldLogoUrl={moldLogoUrl}
                                        setMoldLogoUrl={setMoldLogoUrl}
                                        effectiveMoldLogo={effectiveMoldLogo}
                                        shipperAddress={shipperAddress}
                                        setShipperAddress={setShipperAddress}
                                        shipperContact={shipperContact}
                                        setShipperContact={setShipperContact}
                                        shipperEmail={shipperEmail}
                                        setShipperEmail={setShipperEmail}
                                        beneficiaryName={beneficiaryName}
                                        setBeneficiaryName={setBeneficiaryName}
                                        beneficiaryAddress={beneficiaryAddress}
                                        setBeneficiaryAddress={setBeneficiaryAddress}
                                        beneficiaryAccount={beneficiaryAccount}
                                        setBeneficiaryAccount={setBeneficiaryAccount}
                                        swiftCode={swiftCode}
                                        setSwiftCode={setSwiftCode}
                                        beneficiaryBank={beneficiaryBank}
                                        setBeneficiaryBank={setBeneficiaryBank}
                                        beneficiaryBankAddress={beneficiaryBankAddress}
                                        setBeneficiaryBankAddress={setBeneficiaryBankAddress}
                                        bankCode={bankCode}
                                        setBankCode={setBankCode}
                                        branchCode={branchCode}
                                        setBranchCode={setBranchCode}
                                        signatoryCompany={signatoryCompany}
                                        setSignatoryCompany={setSignatoryCompany}
                                        signatory1={signatory1}
                                        setSignatory1={setSignatory1}
                                        signatory2={signatory2}
                                        setSignatory2={setSignatory2}
                                        handleSaveFactoryTemplate={handleSaveFactoryTemplate}
                                    />
                                )}

                                {/* TAB 4: ITEMS LIST (EDITÁVEL COM PROPAGAÇÃO AO CATÁLOGO) */}
                                {activeTab === 'items' && (
                                    <ItemsTab
                                        docType={docType}
                                        moldItems={moldItems}
                                        totalMoldAmount={totalMoldAmount}
                                        handleAddMoldItem={handleAddMoldItem}
                                        handleRemoveMoldItem={handleRemoveMoldItem}
                                        handleUpdateMoldItem={handleUpdateMoldItem}
                                        rawItemList={rawItemList}
                                        editableItems={editableItems}
                                        setEditableItems={setEditableItems}
                                        resolveItemDetails={resolveItemDetails}
                                        totalQuantity={totalQuantity}
                                        totalAmount={totalAmount}
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {/* RIGHT PANEL: Live Sheet Preview (Folha de PI Estilizada) */}
                    {(viewMode === 'split' || viewMode === 'preview') && (
                        <div className="flex-1 min-w-0 overflow-y-auto p-4 md:p-6 lg:p-8 bg-slate-200/60 dark:bg-zinc-900 flex justify-center items-start">
                            {docType === 'mold' ? (
                                /* Dedicated Mold Sheet Canvas (Matching factory invoice standard) */
                                <MoldSheet
                                    additionalInfoText={additionalInfoText}
                                    availableMoldFactories={availableMoldFactories}
                                    bankCode={bankCode}
                                    beneficiaryAccount={beneficiaryAccount}
                                    beneficiaryAddress={beneficiaryAddress}
                                    beneficiaryBank={beneficiaryBank}
                                    beneficiaryBankAddress={beneficiaryBankAddress}
                                    beneficiaryName={beneficiaryName}
                                    branchCode={branchCode}
                                    buyerData={buyerData}
                                    buyerReference={buyerReference}
                                    currency={currency}
                                    customPaymentText={customPaymentText}
                                    defaultMoldAdditionalInfo={defaultMoldAdditionalInfo}
                                    defaultMoldPaymentText={defaultMoldPaymentText}
                                    dueDate={dueDate}
                                    effectiveMoldLogo={effectiveMoldLogo}
                                    invoiceNumber={invoiceNumber}
                                    issueDate={issueDate}
                                    items={items}
                                    moldItems={moldItems}
                                    selectedMoldFactoryId={selectedMoldFactoryId}
                                    shipperAddress={shipperAddress}
                                    shipperContact={shipperContact}
                                    shipperName={shipperName}
                                    signatory1={signatory1}
                                    signatory2={signatory2}
                                    signatoryCompany={signatoryCompany}
                                    swiftCode={swiftCode}
                                    totalMoldAmount={totalMoldAmount}
                                />
                            ) : (
                                /* A4 Document Canvas - Proforma Invoice */
                                <ProformaSheet
                                    beneficiaryAccount={beneficiaryAccount}
                                    beneficiaryAddress={beneficiaryAddress}
                                    beneficiaryBank={beneficiaryBank}
                                    beneficiaryBankAddress={beneficiaryBankAddress}
                                    beneficiaryName={beneficiaryName}
                                    buyerData={buyerData}
                                    buyerReference={buyerReference}
                                    currency={currency}
                                    deliveryDate={deliveryDate}
                                    dueDate={dueDate}
                                    formatEnglishDate={formatEnglishDate}
                                    formattedPaymentText={formattedPaymentText}
                                    incoterm={incoterm}
                                    invoiceNumber={invoiceNumber}
                                    issueDate={issueDate}
                                    items={items}
                                    leadTime={leadTime}
                                    methodOfDispatch={methodOfDispatch}
                                    mfgAddress={mfgAddress}
                                    mfgEmail={mfgEmail}
                                    mfgName={mfgName}
                                    modelGroups={modelGroups}
                                    portOfDischarge={portOfDischarge}
                                    portOfLoading={portOfLoading}
                                    shipperAddress={shipperAddress}
                                    shipperContact={shipperContact}
                                    shipperEmail={shipperEmail}
                                    shipperName={shipperName}
                                    signatory1={signatory1}
                                    signatory2={signatory2}
                                    signatoryCompany={signatoryCompany}
                                    swiftCode={swiftCode}
                                    totalAmount={totalAmount}
                                    totalQuantity={totalQuantity}
                                    typeOfShipment={typeOfShipment}
                                />
                            )}
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
