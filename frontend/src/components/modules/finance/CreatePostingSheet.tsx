"use client";

import { Checkbox } from "@/components/ui/checkbox"
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
    Sheet,
    SheetContent,
    SheetClose,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from "@/components/ui/sheet";
import { FinancialPosting, BoletoParseResponse } from "@/types/finance";
import { decodeBoleto } from "@/lib/boleto-utils";
import api from "@/services/api";
import { format, startOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
    X,
    Check,
    Landmark,
    CreditCard,
    ClipboardCheck,
    ChevronDown,
    ChevronRight,
    Calendar,
    FileText,
    Repeat,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SegmentedControl, type SegmentedItem } from "@/components/ui/segmented-control";
import { PostingActivityTabs } from "@/components/modules/finance/PostingActivityTabs";
import { useCreatePosting, useUpdatePosting, useCategories, useDRESubcategories, buildPostingCreatePayload } from "@/hooks/use-finance";
import { toast } from "sonner";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import { cn } from "@/lib/utils";
import styles from "./CreatePostingSheet.module.css";

function CollapsiblePanel({
    open,
    reduced,
    className,
    children,
}: {
    open: boolean;
    reduced: boolean;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <AnimatePresence initial={false}>
            {open && (
                <motion.div
                    key="panel"
                    initial={reduced ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0, transition: { duration: reduced ? 0 : 0.24, ease: AURORA_EASE } }}
                    transition={
                        reduced
                            ? { duration: 0 }
                            : {
                                  height: { duration: 0.36, ease: AURORA_EASE },
                                  opacity: { duration: 0.24, ease: AURORA_EASE },
                              }
                    }
                    style={{ overflow: "hidden" }}
                    className={className}
                >
                    {children}
                </motion.div>
            )}
        </AnimatePresence>
    );
}

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

interface CreatePostingSheetProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    editPosting?: FinancialPosting | null;
}

interface ApprovalItem {
    id: string;
    field: string;
    label: string;
    value: string;
    status: 'accepted' | 'pending' | 'rejected';
    timestamp?: string;
}

type PaymentMethodType = 'boleto' | 'pix' | 'transferencia';

const PAYMENT_METHOD_OPTIONS: SegmentedItem<PaymentMethodType>[] = [
    { id: 'boleto', label: 'Boleto' },
    { id: 'pix', label: 'Pix' },
    { id: 'transferencia', label: 'Transferência' },
];

export function CreatePostingSheet({
    open,
    onOpenChange,
    editPosting,
}: CreatePostingSheetProps) {
    const isEditMode = !!editPosting;
    const reducedMotion = useReducedMotion() ?? false;

    const { mutateAsync: createPosting, isPending: isCreating } = useCreatePosting();
    const { mutateAsync: updatePosting, isPending: isUpdating } = useUpdatePosting();
    const { data: categories = [] } = useCategories();
    const { data: dreSubcategories = [] } = useDRESubcategories();

    // Form State
    const [type, setType] = useState<"payable" | "receivable">("payable");
    const [title, setTitle] = useState("");
    const [amount, setAmount] = useState("0,00");
    const [dueDate, setDueDate] = useState(format(new Date(), "yyyy-MM-dd"));
    const [competenceDate, setCompetenceDate] = useState(format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM"));
    const [isRecurrent, setIsRecurrent] = useState(false);
    const [recurrencePeriod, setRecurrencePeriod] = useState("monthly");
    const [recurrenceCount, setRecurrenceCount] = useState("12");
    const [categoryId, setCategoryId] = useState<number | null>(null);
    const [dreSubcategory, setDreSubcategory] = useState<string | null>(null);
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("boleto");
    const [beneficiary, setBeneficiary] = useState("");
    const [pixKey, setPixKey] = useState("");
    const [bankName, setBankName] = useState("");
    const [agency, setAgency] = useState("");
    const [account, setAccount] = useState("");
    const [barcode, setBarcode] = useState("");
    const [observation, setObservation] = useState("");

    // Accordions Open States
    const [openSection, setOpenSection] = useState<'payment' | 'categories' | 'details' | null>('details');

    // Approvals State (PDF Extractor)
    const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
    const [isExtracting, setIsExtracting] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const prevOpenRef = useRef(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Sync state: Only reset on transition from closed to open
    useEffect(() => {
        if (!prevOpenRef.current && open) {
            if (editPosting) {
                setType(editPosting.type as "payable" | "receivable");
                setTitle(editPosting.title || "");
                setAmount(String(editPosting.amount || "0,00"));
                setDueDate(editPosting.due_date || format(new Date(), "yyyy-MM-dd"));
                setCompetenceDate(editPosting.competence_date ? editPosting.competence_date.slice(0, 7) : format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM"));
                setCategoryId(editPosting.category_id || null);
                setDreSubcategory(editPosting.dre_subcategory || null);
                setBeneficiary(editPosting.beneficiary || "");
                setBarcode(editPosting.barcode || "");
                setPixKey(editPosting.payment_pix_key || "");
                setBankName(editPosting.payment_bank || "");
                setAgency(editPosting.payment_agency || "");
                setAccount(editPosting.payment_account || "");
                setObservation(editPosting.observation || "");
                const method = (editPosting.payment_method as PaymentMethodType) || (editPosting.barcode ? "boleto" : editPosting.payment_pix_key ? "pix" : "transferencia");
                setPaymentMethod(method);
                setApprovals([]);
            } else {
                setType("payable");
                setTitle("");
                setAmount("0,00");
                setDueDate(format(new Date(), "yyyy-MM-dd"));
                setCompetenceDate(format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM"));
                setIsRecurrent(false);
                setCategoryId(null);
                setDreSubcategory(null);
                setPaymentMethod("boleto");
                setBeneficiary("");
                setPixKey("");
                setBankName("");
                setAgency("");
                setAccount("");
                setBarcode("");
                setObservation("");
                setApprovals([]);
            }
        }
        prevOpenRef.current = open;
    }, [open, editPosting]);

    // Handle PDF / Boleto File Processing
    const processFile = async (file: File) => {
        if (file.size > 5 * 1024 * 1024) {
            toast.error("Arquivo muito grande. Máximo de 5MB.");
            return;
        }

        setIsExtracting(true);
        const formData = new FormData();
        formData.append("file", file);

        try {
            const response = await api.post<BoletoParseResponse>("/finance/parse-boleto", formData);
            const parsed = response.data;

            const boleto = parsed.boleto;
            if (boleto) {
                const nowTimestamp = format(new Date(), "dd MMM, yyyy • HH:mm", { locale: ptBR });
                const newApprovals: ApprovalItem[] = [];

                // 1. Título / Favorecido
                if (boleto.beneficiary || boleto.bank_name) {
                    const suggestedTitle = boleto.beneficiary 
                        ? `Boleto - ${boleto.beneficiary}` 
                        : `Boleto ${boleto.bank_name || ""}`.trim();
                    setTitle(suggestedTitle);
                    if (boleto.beneficiary) setBeneficiary(boleto.beneficiary);
                    newApprovals.push({
                        id: 'title',
                        field: 'title',
                        label: 'Título',
                        value: suggestedTitle,
                        status: 'accepted',
                        timestamp: nowTimestamp
                    });
                }

                // 2. Valor
                const numAmount = typeof boleto.amount === 'number' 
                    ? boleto.amount 
                    : parseFloat(String(boleto.amount || "0").replace(',', '.'));

                if (numAmount && !isNaN(numAmount) && numAmount > 0) {
                    const formatted = numAmount.toFixed(2).replace('.', ',');
                    setAmount(formatted);
                    newApprovals.push({
                        id: 'amount',
                        field: 'amount',
                        label: 'Valor',
                        value: `R$ ${formatted}`,
                        status: 'accepted',
                        timestamp: nowTimestamp
                    });
                }

                // 3. Vencimento
                if (boleto.due_date) {
                    setDueDate(boleto.due_date);
                    const formattedDate = format(new Date(boleto.due_date + "T00:00:00"), "dd/MM/yyyy");
                    newApprovals.push({
                        id: 'dueDate',
                        field: 'dueDate',
                        label: 'Vencimento',
                        value: formattedDate,
                        status: 'accepted',
                        timestamp: nowTimestamp
                    });
                }

                // 4. Linha Digitável
                if (boleto.barcode_formatted || boleto.barcode) {
                    const bc = boleto.barcode_formatted || boleto.barcode;
                    setBarcode(bc);
                    setPaymentMethod('boleto');
                    newApprovals.push({
                        id: 'barcode',
                        field: 'barcode',
                        label: 'Linha Digitável',
                        value: bc,
                        status: 'accepted',
                        timestamp: nowTimestamp
                    });
                }

                if (boleto.bank_name) {
                    setBankName(boleto.bank_name);
                }

                setApprovals(newApprovals);
                toast.success("Boleto identificado! Dados extraídos e preenchidos.");
            } else {
                toast.info("Nenhum boleto identificado no documento.");
            }
        } catch (err: unknown) {
            console.error("Erro na extração de boleto:", err);
            toast.error("Não foi possível ler o documento automaticamente.");
        } finally {
            setIsExtracting(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        await processFile(file);
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
            await processFile(file);
        }
    };

    // Toggle individual approval item
    const handleToggle = (item: ApprovalItem) => {
        if (item.status === 'accepted') {
            // Desmarcar
            setApprovals(prev => prev.map(a => a.id === item.id ? { ...a, status: 'rejected' } : a));
            if (item.field === 'title') {
                setTitle("");
                setBeneficiary("");
            }
            if (item.field === 'amount') setAmount("0,00");
            if (item.field === 'dueDate') setDueDate(format(new Date(), "yyyy-MM-dd"));
            if (item.field === 'barcode') setBarcode("");
            toast.info(`Campo "${item.label}" desmarcado.`);
        } else {
            // Marcar / Aceitar
            handleAccept(item);
        }
    };

    // Accept an approval item
    const handleAccept = (item: ApprovalItem) => {
        if (item.field === 'title') {
            setTitle(item.value);
            const match = item.value.replace(/^Boleto\s*-\s*/i, '');
            if (match) setBeneficiary(match);
        }
        if (item.field === 'amount') {
            const raw = item.value.replace(/[^\d,\.]/g, '');
            setAmount(raw);
        }
        if (item.field === 'dueDate') {
            if (item.value.includes('/')) {
                const [d, m, y] = item.value.split('/');
                setDueDate(`${y}-${m}-${d}`);
            } else {
                setDueDate(item.value);
            }
        }
        if (item.field === 'barcode') {
            setBarcode(item.value);
            setPaymentMethod('boleto');
        }

        setApprovals(prev => prev.map(a => a.id === item.id ? { 
            ...a, 
            status: 'accepted', 
            timestamp: format(new Date(), "dd MMM, yyyy • HH:mm", { locale: ptBR }) 
        } : a));
        toast.success(`Campo "${item.label}" aplicado!`);
    };

    const handleAcceptAll = () => {
        approvals.forEach(item => {
            if (item.status !== 'accepted') {
                handleAccept(item);
            }
        });
        toast.success("Todos os campos foram aplicados!");
    };

    const handleDeselectAll = () => {
        setApprovals(prev => prev.map(a => ({ ...a, status: 'rejected' })));
        setTitle("");
        setBeneficiary("");
        setAmount("0,00");
        setDueDate(format(new Date(), "yyyy-MM-dd"));
        setBarcode("");
        toast.info("Todos os campos foram desmarcados.");
    };

    const acceptedCount = approvals.filter(a => a.status === 'accepted').length;
    const allAccepted = approvals.length > 0 && acceptedCount === approvals.length;

    // Handle Barcode
    const handleBarcodeChange = (val: string) => {
        setBarcode(val);
        const clean = val.replace(/\D/g, "");
        if (clean.length === 47 || clean.length === 48) {
            const decoded = decodeBoleto(clean);
            if (decoded) {
                if (decoded.amount) setAmount(String(decoded.amount));
                if (decoded.due_date) setDueDate(decoded.due_date);
                toast.success("Linha digitável validada!");
            }
        }
    };

    // Submit
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!title.trim()) {
            toast.error("Por favor, informe a descrição / título.");
            return;
        }

        const numAmount = parseFloat(amount.replace(/\./g, "").replace(",", ".")) || parseFloat(amount);
        if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
            toast.error("Por favor, informe um valor válido.");
            return;
        }

        const payload = buildPostingCreatePayload({
            type,
            title: title.trim(),
            amount: numAmount,
            due_date: dueDate,
            competence_date: competenceDate ? `${competenceDate}-01` : null,
            category_id: categoryId,
            dre_subcategory: dreSubcategory,
            beneficiary: beneficiary.trim() || title.trim(),
            payment_method: paymentMethod,
            payment_pix_key: paymentMethod === 'pix' ? pixKey : null,
            payment_bank: paymentMethod === 'transferencia' ? bankName : null,
            payment_agency: paymentMethod === 'transferencia' ? agency : null,
            payment_account: paymentMethod === 'transferencia' ? account : null,
            barcode: paymentMethod === 'boleto' ? barcode : null,
            observation: observation.trim(),
            // Recorrência vai estruturada como `recurrence: { count, period }`
            is_recurrent: isRecurrent,
            recurrence_period: isRecurrent ? recurrencePeriod : null,
            recurrence_count: isRecurrent ? recurrenceCount : null,
        });

        try {
            if (isEditMode && editPosting) {
                await updatePosting({ id: editPosting.id, data: payload });
                toast.success("Lançamento atualizado com sucesso!");
            } else {
                await createPosting(payload);
                toast.success(
                    payload.recurrence
                        ? `${payload.recurrence.count} lançamentos recorrentes criados!`
                        : "Lançamento criado com sucesso!"
                );
            }
            onOpenChange(false);
        } catch {
            toast.error("Erro ao salvar lançamento financeiro.");
        }
    };

    const formattedAmount = useMemo(() => {
        const num = parseFloat(amount.replace(/\./g, "").replace(",", ".")) || parseFloat(amount) || 0;
        return currencyFormatter.format(num);
    }, [amount]);

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent 
                side="right" 
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={cn(
                    styles.sheet,
                    "w-full sm:max-w-lg p-6 pt-4 max-sm:px-4 max-sm:pt-5 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-white dark:bg-[#131316] text-foreground border-l border-zinc-200/80 dark:border-zinc-800/80 flex flex-col h-full overflow-y-auto font-sans shadow-2xl space-y-0",
                    isDragging && "ring-2 ring-indigo-500 ring-inset bg-indigo-500/5"
                )}
                showCloseButton={false}
            >
                {/* ── Accessible Title & Description for Screen Readers ── */}
                <SheetHeader className="sr-only">
                    <SheetTitle>{isEditMode ? `Editar Lançamento #${editPosting?.id}` : 'Novo Lançamento Financeiro'}</SheetTitle>
                    <SheetDescription>Formulário para registro e conciliação de contas a pagar e despesas financeiras.</SheetDescription>
                </SheetHeader>

                <div className={cn(styles.top, "absolute top-4 right-4 z-10")}>
                    <span className="md:hidden" aria-hidden="true">
                        {isEditMode ? "Editar lançamento" : "Novo lançamento"}
                    </span>
                    <SheetClose asChild>
                        <Button 
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Fechar lançamento"
                            className="cursor-pointer text-muted-foreground hover:text-foreground size-10 sm:size-7"
                        >
                            <X className="size-4" />
                        </Button>
                    </SheetClose>
                </div>

                {/* ── 2. Large Hero Amount + Extrator de PDF Button (Pareto Standard) ── */}
                <div className="pt-2 pb-4 space-y-1 border-b border-zinc-200/60 dark:border-zinc-800/60 md:pr-8">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <span className="text-3xl max-md:text-2xl max-md:break-all font-bold text-foreground tracking-tight tabular-nums font-mono">
                            {formattedAmount}
                        </span>

                        <div>
                            <Input
                                ref={fileInputRef} 
                                type="file" 
                                accept="application/pdf,image/*" 
                                className="hidden" 
                                onChange={handleFileUpload} 
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isExtracting}
                                className={cn("gap-1.5", styles.extractButton)}
                            >
                                {isExtracting ? (
                                    <Spinner size="xs" variant="primary" />
                                ) : (
                                    <FileText className="size-3.5 text-indigo-500" />
                                )}
                                <span>{isExtracting ? "Extraindo..." : "Extrator de PDF"}</span>
                            </Button>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Calendar className="size-3.5" />
                        <span>{dueDate ? format(new Date(dueDate + "T00:00:00"), "dd 'de' MMMM, yyyy", { locale: ptBR }) : "Sem vencimento"}</span>
                        <span className="hidden md:inline">•</span>
                        <span className="font-mono tabular-nums max-md:basis-full">Competência: {competenceDate || "—"}</span>
                    </div>
                </div>

                {/* ── 3. Accordion Section Rows (Pareto Standard Cards) ── */}
                <div className="space-y-3 pb-5">
                    
                    {/* 1. Forma de Pagamento */}
                    <div className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316]", styles.accordionCard)}>
                        <BareButton
                            type="button"
                            onClick={() => setOpenSection(openSection === 'payment' ? null : 'payment')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer select-none text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-foreground flex items-center justify-center shrink-0">
                                    <Landmark className="size-4 text-foreground" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-semibold text-foreground">
                                        Forma de pagamento
                                    </h4>
                                    <p className="text-[11px] text-muted-foreground">
                                        {paymentMethod === 'transferencia' ? 'Transferência Bancária' : paymentMethod === 'pix' ? 'Pix' : 'Boleto'}
                                    </p>
                                </div>
                            </div>
                            <ChevronRight className={cn(styles.chevron, "size-4 text-muted-foreground", openSection === 'payment' && "rotate-90")} />
                        </BareButton>

                        <CollapsiblePanel
                            open={openSection === 'payment'}
                            reduced={reducedMotion}
                            className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b]"
                        >
                            <div className="p-4 pt-0 space-y-3.5 text-xs">
                                {/* Segmented Control de Forma de Pagamento */}
                                <div className="pt-3">
                                    <SegmentedControl<PaymentMethodType>
                                        size="sm"
                                        fullWidth
                                        layoutId="posting-payment-method"
                                        value={paymentMethod}
                                        onChange={setPaymentMethod}
                                        items={PAYMENT_METHOD_OPTIONS}
                                    />
                                </div>

                                {paymentMethod === 'boleto' && (
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Código de Barras / Linha Digitável</Label>
                                        <Input
                                            placeholder="34191.09008 61000.123456..."
                                            value={barcode}
                                            onChange={(e) => handleBarcodeChange(e.target.value)}
                                            className="h-8 text-xs font-mono"
                                        />
                                        <p className={cn(
                                            "text-[11px]",
                                            barcode.replace(/\D/g, "").length === 47 || barcode.replace(/\D/g, "").length === 48
                                                ? "text-[#118366] dark:text-[#72d8b2] font-medium"
                                                : "text-muted-foreground"
                                        )}>
                                            {barcode.replace(/\D/g, "").length === 47 || barcode.replace(/\D/g, "").length === 48
                                                ? "Linha digitável válida — valor e vencimento decodificados localmente."
                                                : "Digite ou cole a linha digitável (47/48 dígitos) para decodificar valor e vencimento."}
                                        </p>
                                    </div>
                                )}

                                {paymentMethod === 'pix' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Beneficiário</Label>
                                            <Input
                                                placeholder="Nome ou Razão Social"
                                                value={beneficiary}
                                                onChange={(e) => setBeneficiary(e.target.value)}
                                                className="h-8 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Chave PIX</Label>
                                            <Input
                                                placeholder="CNPJ, E-mail, Telefone..."
                                                value={pixKey}
                                                onChange={(e) => setPixKey(e.target.value)}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <p className="col-span-2 text-[11px] text-muted-foreground">
                                            A chave Pix é usada como referência de pagamento e será exibida no detalhe do lançamento.
                                        </p>
                                    </div>
                                )}

                                {paymentMethod === 'transferencia' && (
                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="col-span-3 space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Beneficiário</Label>
                                            <Input
                                                placeholder="Nome ou Razão Social"
                                                value={beneficiary}
                                                onChange={(e) => setBeneficiary(e.target.value)}
                                                className="h-8 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Banco</Label>
                                            <Input
                                                placeholder="Ex: Santander"
                                                value={bankName}
                                                onChange={(e) => setBankName(e.target.value)}
                                                className="h-8 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Agência</Label>
                                            <Input
                                                placeholder="0000"
                                                value={agency}
                                                onChange={(e) => setAgency(e.target.value)}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Conta</Label>
                                            <Input
                                                placeholder="00000-0"
                                                value={account}
                                                onChange={(e) => setAccount(e.target.value)}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </CollapsiblePanel>
                    </div>

                    {/* 2. Classificação & DRE */}
                    <div className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316]", styles.accordionCard)}>
                        <BareButton
                            type="button"
                            onClick={() => setOpenSection(openSection === 'categories' ? null : 'categories')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer select-none text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-foreground flex items-center justify-center shrink-0">
                                    <CreditCard className="size-4 text-foreground" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-semibold text-foreground">
                                        Classificação & DRE
                                    </h4>
                                    <p className="text-[11px] text-muted-foreground">
                                        {categoryId ? categories.find(c => c.id === categoryId)?.name || 'Categoria selecionada' : 'Plano de Contas & Competência'}
                                    </p>
                                </div>
                            </div>
                            <ChevronRight className={cn(styles.chevron, "size-4 text-muted-foreground", openSection === 'categories' && "rotate-90")} />
                        </BareButton>

                        <CollapsiblePanel
                            open={openSection === 'categories'}
                            reduced={reducedMotion}
                            className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b]"
                        >
                            <div className="p-4 pt-0 space-y-3.5 text-xs">
                                <div className="grid grid-cols-2 gap-3 mt-3">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Categoria (Plano de Contas)</Label>
                                        <Select
                                            value={categoryId ? String(categoryId) : ""}
                                            onValueChange={(val) => setCategoryId(val ? Number(val) : null)}
                                        >
                                            <SelectTrigger size="sm" className="h-8 w-full text-xs">
                                                <SelectValue placeholder="Selecione..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {categories.map(c => (
                                                    <SelectItem key={c.id} value={String(c.id)} className="text-xs">
                                                        {c.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Categoria do DRE</Label>
                                        <Select
                                            value={dreSubcategory || ""}
                                            onValueChange={(val) => setDreSubcategory(val || null)}
                                        >
                                            <SelectTrigger size="sm" className="h-8 w-full text-xs">
                                                <SelectValue placeholder="Selecione..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {dreSubcategories.map(d => (
                                                    <SelectItem key={d.code} value={d.code} className="text-xs">
                                                        {d.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-border/40">
                                    <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
                                        <Checkbox
                                            size="sm"
                                            checked={isRecurrent}
                                            onCheckedChange={(checked) => setIsRecurrent(checked === true)}
                                        />
                                        <Repeat className="size-3.5 text-[#7753d9] dark:text-[#b095ff]" />
                                        <span>Recorrência (Parcelamento Mensal)</span>
                                    </label>

                                    {isRecurrent && (
                                        <>
                                            <div className="grid grid-cols-2 gap-3 mt-2.5">
                                                <Select value={recurrencePeriod} onValueChange={setRecurrencePeriod}>
                                                    <SelectTrigger size="sm" className="h-8 w-full text-xs">
                                                        <SelectValue placeholder="Periodicidade" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="monthly" className="text-xs">Mensal</SelectItem>
                                                        <SelectItem value="weekly" className="text-xs">Semanal</SelectItem>
                                                        <SelectItem value="yearly" className="text-xs">Anual</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <Input
                                                    type="number"
                                                    min="2"
                                                    max="60"
                                                    value={recurrenceCount}
                                                    onChange={(e) => setRecurrenceCount(e.target.value)}
                                                    placeholder="Nº de parcelas"
                                                    className="h-8 text-xs font-mono"
                                                />
                                            </div>

                                            <p className="mt-2 rounded-lg border border-[#7753d9]/20 bg-[#7753d9]/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground dark:border-[#b095ff]/25 dark:bg-[#b095ff]/[0.08]">
                                                Serão gerados{' '}
                                                <strong className="font-semibold text-foreground font-mono tabular-nums">
                                                    {Math.min(60, Math.max(1, Math.trunc(Number(recurrenceCount) || 1)))}
                                                </strong>{' '}
                                                lançamentos {recurrencePeriod === 'weekly' ? 'semanais' : recurrencePeriod === 'yearly' ? 'anuais' : 'mensais'} em série
                                                (vencimentos sucessivos a partir de {dueDate ? format(new Date(dueDate + "T00:00:00"), "dd/MM/yyyy") : "uma data a definir"}).
                                            </p>
                                        </>
                                    )}
                                </div>
                            </div>
                        </CollapsiblePanel>
                    </div>

                    {/* 3. Detalhes da Transação */}
                    <div className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316]", styles.accordionCard)}>
                        <BareButton
                            type="button"
                            onClick={() => setOpenSection(openSection === 'details' ? null : 'details')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer select-none text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-foreground flex items-center justify-center shrink-0">
                                    <ClipboardCheck className="size-4 text-foreground" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-semibold text-foreground">
                                        Detalhes da transação
                                    </h4>
                                    <p className="text-[11px] text-muted-foreground">
                                        {title ? title : 'Valores, descrição e comprovantes'}
                                    </p>
                                </div>
                            </div>
                            <ChevronDown className={cn(styles.chevron, "size-4 text-muted-foreground", openSection !== 'details' && "-rotate-90")} />
                        </BareButton>

                        <CollapsiblePanel
                            open={openSection === 'details'}
                            reduced={reducedMotion}
                            className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b]"
                        >
                            <div className="p-4 pt-0 space-y-3.5">
                                {/* Grid de Informações Básicas */}
                                <div className="space-y-3 mt-3">
                                    {/* Linha 1: Valor */}
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Valor (R$)</Label>
                                        <Input
                                            value={amount}
                                            onChange={(e) => setAmount(e.target.value)}
                                            placeholder="0,00"
                                            className="h-8 text-xs font-mono font-semibold"
                                        />
                                    </div>

                                    {/* Linha 2: Descrição */}
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Descrição / Título</Label>
                                        <Input
                                            value={title}
                                            onChange={(e) => setTitle(e.target.value)}
                                            placeholder="Ex: Conta de Energia CEMIG ou Pagamento Fornecedor"
                                            className="h-8 text-xs"
                                        />
                                    </div>

                                    {/* Linha 3: Favorecido */}
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Favorecido / Fornecedor</Label>
                                        <Input
                                            value={beneficiary}
                                            onChange={(e) => setBeneficiary(e.target.value)}
                                            placeholder="Nome do credor ou cliente"
                                            className="h-8 text-xs"
                                        />
                                    </div>

                                    {/* Linha 4: Datas */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Data de Vencimento</Label>
                                            <Input
                                                type="date"
                                                value={dueDate}
                                                onChange={(e) => setDueDate(e.target.value)}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Mês de Competência</Label>
                                            <Input
                                                type="month"
                                                value={competenceDate}
                                                onChange={(e) => setCompetenceDate(e.target.value)}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                    </div>

                                </div>
                            </div>
                        </CollapsiblePanel>
                    </div>

                </div>

                {/* ── 4. Approvals / Extração Inteligente (Pareto Standard) ── */}
                <div className="space-y-2.5 pb-5">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            <FileText className="size-3.5 text-[#7753d9] dark:text-[#b095ff]" />
                            <span>Revisão do extrator</span>
                        </div>
                        {approvals.length > 0 && (
                            <div className="flex items-center gap-2">
                                <BareButton
                                    type="button"
                                    onClick={allAccepted ? handleDeselectAll : handleAcceptAll}
                                    className="text-[11px] font-semibold text-[#7753d9] dark:text-[#b095ff] hover:underline cursor-pointer"
                                >
                                    {allAccepted ? "Desmarcar Todos" : "Aceitar Todos"}
                                </BareButton>
                                <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
                                    {acceptedCount}/{approvals.length}
                                </Badge>
                            </div>
                        )}
                    </div>

                    <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] p-3.5 space-y-2">
                        {approvals.length === 0 ? (
                            <div className="text-center py-4 space-y-1 text-xs text-muted-foreground">
                                <FileText className="size-5 mx-auto text-muted-foreground/50 mb-1" />
                                <p className="font-medium text-foreground">Nenhum documento lido no momento</p>
                                <p className="text-[11px] text-muted-foreground">
                                    Clique em <span className="font-semibold text-foreground">Extrator de PDF</span> no topo ou anexe um boleto para preencher os dados automaticamente.
                                </p>
                            </div>
                        ) : (
                            <AnimatePresence initial={false}>
                                {approvals.map((item, idx) => {
                                    const isAccepted = item.status === 'accepted';
                                    return (
                                        <motion.div
                                            key={item.id}
                                            layout={reducedMotion ? false : "position"}
                                            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={
                                                reducedMotion
                                                    ? { opacity: 0, transition: { duration: 0 } }
                                                    : { opacity: 0, y: -6, transition: { duration: 0.18, ease: AURORA_EASE } }
                                            }
                                            transition={
                                                reducedMotion
                                                    ? { duration: 0 }
                                                    : { duration: 0.28, ease: AURORA_EASE }
                                            }
                                            onClick={() => handleToggle(item)}
                                            className={cn(
                                                "flex items-center justify-between text-xs gap-2.5 p-2 rounded-lg cursor-pointer select-none group",
                                                styles.approvalRow,
                                                isAccepted
                                                    ? "hover:bg-muted/40"
                                                    : "bg-muted/20 opacity-60 hover:opacity-100 hover:bg-muted/40",
                                                idx > 0 && "border-t border-border/30 pt-2"
                                            )}
                                            title={isAccepted ? "Clique para desmarcar este campo" : "Clique para aplicar este campo"}
                                        >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className={cn(
                                                "size-4 rounded flex items-center justify-center shrink-0 transition-colors",
                                                isAccepted 
                                                    ? "bg-[#7753d9] text-white dark:bg-[#b095ff] dark:text-[#1a1522]" 
                                                    : "border border-border bg-card text-transparent"
                                            )}>
                                                <Check className="size-2.5 stroke-[3]" />
                                            </div>
                                            <span className={cn(
                                                "truncate text-xs",
                                                isAccepted ? "font-semibold text-foreground" : "font-normal text-muted-foreground line-through"
                                            )}>
                                                {item.label} &gt; {item.value}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {isAccepted ? (
                                                <>
                                                    <span className="text-muted-foreground font-mono text-[10px] group-hover:hidden">
                                                        {item.timestamp || "Aplicado"}
                                                    </span>
                                                    <span className="hidden group-hover:inline-flex text-destructive font-semibold text-[10px]">
                                                        Desmarcar
                                                    </span>
                                                </>
                                            ) : (
                                                <StatusBadge status="neutral" size="xs" className="font-mono group-hover:text-primary">
                                                    Desmarcado
                                                </StatusBadge>
                                            )}
                                        </div>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>
                        )}
                    </div>
                </div>

                {/* ── 5. Comentários ── */}
                <PostingActivityTabs
                    postingId={editPosting?.id}
                    initialObservation={observation}
                    onObservationChange={setObservation}
                    className="mb-6"
                />

                {/* ── 6. Bottom Submit Controls (Pareto Standard) ── */}
                <div className={cn(styles.footer, "mt-auto pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 dark:border-zinc-800/80")}>
                    <SheetClose asChild>
                        <Button 
                            variant="outline" 
                            type="button"
                            size="sm"
                        >
                            Cancelar
                        </Button>
                    </SheetClose>

                    <Button
                        type="button"
                        size="sm"
                        onClick={handleSubmit}
                        disabled={isCreating || isUpdating}
                        className="px-6"
                    >
                        {isCreating || isUpdating ? (
                            <Spinner size="xs" variant="inverted" />
                        ) : (
                            <span>{isEditMode ? 'Atualizar Lançamento' : 'Criar Lançamento'}</span>
                        )}
                    </Button>
                </div>

            </SheetContent>
        </Sheet>
    );
}
