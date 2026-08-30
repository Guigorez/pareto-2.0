"use client";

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
    Copy,
    ExternalLink,
    Landmark,
    CreditCard,
    ClipboardCheck,
    ChevronDown,
    ChevronRight,
    DollarSign,
    Loader2,
    Sparkles,
    Calendar,
    Paperclip,
    User,
    TrendingUp,
    ShieldCheck,
    MessageSquare,
    Clock,
    FileText,
    UploadCloud
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCreatePosting, useUpdatePosting, useCategories, useDRESubcategories } from "@/hooks/use-finance";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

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
type BottomTabType = 'timeline' | 'audit' | 'comments';

export function CreatePostingSheet({
    open,
    onOpenChange,
    editPosting,
}: CreatePostingSheetProps) {
    const isEditMode = !!editPosting;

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
    const [attachments, setAttachments] = useState<Array<{ name: string; url: string }>>([]);

    // Accordions Open States
    const [openSection, setOpenSection] = useState<'payment' | 'categories' | 'details' | null>('details');

    // Bottom tab active
    const [bottomTab, setBottomTab] = useState<BottomTabType>("timeline");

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
                setAttachments(editPosting.attachments || []);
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
                setAttachments([]);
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

            const newAttachments = [...attachments];
            if (parsed.attachment) {
                newAttachments.push(parsed.attachment);
            } else {
                newAttachments.push({ name: file.name, url: "#" });
            }
            setAttachments(newAttachments);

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
                toast.success("Arquivo anexado com sucesso!");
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

    // Reject an approval item
    const handleReject = (item: ApprovalItem) => {
        setApprovals(prev => prev.map(a => a.id === item.id ? { ...a, status: 'rejected' } : a));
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

        const payload = {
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
            attachments,
            is_recurrent: isRecurrent,
            recurrence_period: isRecurrent ? recurrencePeriod : undefined,
            recurrence_count: isRecurrent ? recurrenceCount : undefined,
        };

        try {
            if (isEditMode && editPosting) {
                await updatePosting({ id: editPosting.id, data: payload });
                toast.success("Lançamento atualizado com sucesso!");
            } else {
                await createPosting(payload);
                toast.success("Lançamento criado com sucesso!");
            }
            onOpenChange(false);
        } catch {
            toast.error("Erro ao salvar lançamento financeiro.");
        }
    };

    const formattedAmount = useMemo(() => {
        const num = parseFloat(amount.replace(/\./g, "").replace(",", ".")) || parseFloat(amount) || 0;
        return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(num);
    }, [amount]);

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent 
                side="right" 
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={cn(
                    "w-full sm:max-w-[480px] md:max-w-[520px] p-6 pt-4 bg-card text-foreground border-l border-border flex flex-col h-full overflow-y-auto font-sans shadow-2xl space-y-0",
                    isDragging && "ring-2 ring-primary ring-inset bg-muted/30"
                )}
                showCloseButton={false}
            >
                {/* ── Accessible Title & Description for Screen Readers ── */}
                <SheetHeader className="sr-only">
                    <SheetTitle>{isEditMode ? `Editar Lançamento #${editPosting?.id}` : 'Novo Lançamento Financeiro'}</SheetTitle>
                    <SheetDescription>Formulário para registro e conciliação de contas a pagar e despesas financeiras.</SheetDescription>
                </SheetHeader>

                {/* ── Top Close Button (Absolute top right) ── */}
                <div className="absolute top-4 right-4 z-10">
                    <SheetClose asChild>
                        <Button 
                            variant="ghost"
                            size="icon-xs"
                            className="cursor-pointer text-muted-foreground hover:text-foreground size-7"
                        >
                            <X className="size-4" />
                        </Button>
                    </SheetClose>
                </div>

                {/* ── 2. Large Hero Amount + Extrator de PDF Button (Pareto Standard) ── */}
                <div className="pt-2 pb-4 space-y-1 border-b border-border/40 pr-8">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <span className="text-3xl font-bold text-foreground tracking-tight tabular-nums font-mono">
                            {formattedAmount}
                        </span>

                        <div>
                            <input 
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
                                className="gap-1.5 text-xs font-semibold shadow-2xs border-border cursor-pointer bg-card hover:bg-muted"
                            >
                                {isExtracting ? (
                                    <Loader2 className="size-3.5 animate-spin text-primary" />
                                ) : (
                                    <Sparkles className="size-3.5 text-amber-500 dark:text-amber-400" />
                                )}
                                <span>{isExtracting ? "Extraindo..." : "Extrator de PDF"}</span>
                            </Button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Calendar className="size-3.5" />
                        <span>{format(new Date(dueDate + "T00:00:00"), "dd 'de' MMMM, yyyy", { locale: ptBR })}</span>
                        <span>•</span>
                        <span className="font-mono">Competência: {competenceDate}</span>
                    </div>
                </div>

                {/* ── 3. Accordion Section Rows (Pareto Standard Cards) ── */}
                <div className="space-y-3 pb-5">
                    
                    {/* 1. Forma de Pagamento */}
                    <div className="rounded-xl border border-border overflow-hidden bg-card transition-all shadow-2xs">
                        <button
                            type="button"
                            onClick={() => setOpenSection(openSection === 'payment' ? null : 'payment')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-muted/30 cursor-pointer select-none text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-lg border border-border bg-card text-foreground flex items-center justify-center shadow-2xs shrink-0">
                                    <Landmark className="size-4 text-foreground" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                        Forma de Pagamento
                                    </h4>
                                    <p className="text-[11px] text-muted-foreground capitalize">
                                        {paymentMethod === 'transferencia' ? 'Transferência Bancária' : paymentMethod.toUpperCase()}
                                    </p>
                                </div>
                            </div>
                            <ChevronRight className={cn("size-4 text-muted-foreground transition-transform duration-200", openSection === 'payment' && "rotate-90")} />
                        </button>

                        {openSection === 'payment' && (
                            <div className="p-4 pt-0 border-t border-border/60 space-y-3.5 text-xs bg-muted/15">
                                {/* Segmented Control de Forma de Pagamento */}
                                <div className="grid grid-cols-3 gap-1 p-1 bg-muted/40 rounded-lg mt-3 font-semibold text-center border border-border">
                                    {(['boleto', 'pix', 'transferencia'] as const).map(m => (
                                        <button
                                            key={m}
                                            type="button"
                                            onClick={() => setPaymentMethod(m)}
                                            className={cn(
                                                "py-1.5 rounded-md text-xs transition-all capitalize cursor-pointer font-medium",
                                                paymentMethod === m 
                                                    ? "bg-card text-foreground shadow-2xs font-semibold" 
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            {m === 'transferencia' ? 'Transferência' : m.toUpperCase()}
                                        </button>
                                    ))}
                                </div>

                                {paymentMethod === 'boleto' && (
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Código de Barras / Linha Digitável</Label>
                                        <Input
                                            placeholder="34191.09008 61000.123456..."
                                            value={barcode}
                                            onChange={(e) => handleBarcodeChange(e.target.value)}
                                            className="h-9 text-xs font-mono"
                                        />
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
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Chave PIX</Label>
                                            <Input
                                                placeholder="CNPJ, E-mail, Telefone..."
                                                value={pixKey}
                                                onChange={(e) => setPixKey(e.target.value)}
                                                className="h-9 text-xs font-mono"
                                            />
                                        </div>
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
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Banco</Label>
                                            <Input
                                                placeholder="Ex: Santander"
                                                value={bankName}
                                                onChange={(e) => setBankName(e.target.value)}
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Agência</Label>
                                            <Input
                                                placeholder="0000"
                                                value={agency}
                                                onChange={(e) => setAgency(e.target.value)}
                                                className="h-9 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Conta</Label>
                                            <Input
                                                placeholder="00000-0"
                                                value={account}
                                                onChange={(e) => setAccount(e.target.value)}
                                                className="h-9 text-xs font-mono"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* 2. Classificação & DRE */}
                    <div className="rounded-xl border border-border overflow-hidden bg-card transition-all shadow-2xs">
                        <button
                            type="button"
                            onClick={() => setOpenSection(openSection === 'categories' ? null : 'categories')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-muted/30 cursor-pointer select-none text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-lg border border-border bg-card text-foreground flex items-center justify-center shadow-2xs shrink-0">
                                    <CreditCard className="size-4 text-foreground" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                        Classificação & DRE
                                    </h4>
                                    <p className="text-[11px] text-muted-foreground">
                                        {categoryId ? categories.find(c => c.id === categoryId)?.name || 'Categoria selecionada' : 'Plano de Contas & Competência'}
                                    </p>
                                </div>
                            </div>
                            <ChevronRight className={cn("size-4 text-muted-foreground transition-transform duration-200", openSection === 'categories' && "rotate-90")} />
                        </button>

                        {openSection === 'categories' && (
                            <div className="p-4 pt-0 border-t border-border/60 space-y-3.5 text-xs bg-muted/15">
                                <div className="grid grid-cols-2 gap-3 mt-3">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Categoria (Plano de Contas)</Label>
                                        <Select
                                            value={categoryId ? String(categoryId) : ""}
                                            onValueChange={(val) => setCategoryId(val ? Number(val) : null)}
                                        >
                                            <SelectTrigger className="h-9 w-full text-xs">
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
                                            <SelectTrigger className="h-9 w-full text-xs">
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
                                        <input
                                            type="checkbox"
                                            checked={isRecurrent}
                                            onChange={(e) => setIsRecurrent(e.target.checked)}
                                            className="rounded border-border size-3.5 accent-primary"
                                        />
                                        <span>Recorrência (Parcelamento Mensal)</span>
                                    </label>

                                    {isRecurrent && (
                                        <div className="grid grid-cols-2 gap-3 mt-2.5">
                                            <Select value={recurrencePeriod} onValueChange={setRecurrencePeriod}>
                                                <SelectTrigger className="h-9 w-full text-xs">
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
                                                className="h-9 text-xs font-mono"
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 3. Detalhes da Transação */}
                    <div className="rounded-xl border border-border overflow-hidden bg-card transition-all shadow-2xs">
                        <button
                            type="button"
                            onClick={() => setOpenSection(openSection === 'details' ? null : 'details')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-muted/30 cursor-pointer select-none text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-lg border border-border bg-card text-foreground flex items-center justify-center shadow-2xs shrink-0">
                                    <ClipboardCheck className="size-4 text-foreground" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                        Detalhes da Transação
                                    </h4>
                                    <p className="text-[11px] text-muted-foreground">
                                        {title ? title : 'Valores, descrição e comprovantes'}
                                    </p>
                                </div>
                            </div>
                            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-200", openSection !== 'details' && "-rotate-90")} />
                        </button>

                        {openSection === 'details' && (
                            <div className="p-4 pt-0 border-t border-border/60 bg-muted/15 space-y-3.5">
                                {/* Grid de Informações Básicas */}
                                <div className="space-y-3 mt-3">
                                    {/* Linha 1: Valor */}
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Valor (R$)</Label>
                                        <Input
                                            value={amount}
                                            onChange={(e) => setAmount(e.target.value)}
                                            placeholder="0,00"
                                            className="h-9 text-xs font-mono font-semibold"
                                        />
                                    </div>

                                    {/* Linha 2: Descrição */}
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Descrição / Título</Label>
                                        <Input
                                            value={title}
                                            onChange={(e) => setTitle(e.target.value)}
                                            placeholder="Ex: Conta de Energia CEMIG ou Pagamento Fornecedor"
                                            className="h-9 text-xs"
                                        />
                                    </div>

                                    {/* Linha 3: Favorecido */}
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-foreground font-medium">Favorecido / Fornecedor</Label>
                                        <Input
                                            value={beneficiary}
                                            onChange={(e) => setBeneficiary(e.target.value)}
                                            placeholder="Nome do credor ou cliente"
                                            className="h-9 text-xs"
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
                                                className="h-9 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-foreground font-medium">Mês de Competência</Label>
                                            <Input
                                                type="month"
                                                value={competenceDate}
                                                onChange={(e) => setCompetenceDate(e.target.value)}
                                                className="h-9 text-xs font-mono"
                                            />
                                        </div>
                                    </div>

                                    {/* Linha 5: Anexos e Comprovantes */}
                                    <div className="space-y-1.5 pt-1">
                                        <Label className="text-xs text-foreground font-medium">Anexos & Comprovantes</Label>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {attachments.map((att, idx) => (
                                                <a 
                                                    key={idx}
                                                    href={att.url} 
                                                    target="_blank" 
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground bg-card px-2.5 py-1.5 rounded-lg border border-border shadow-2xs hover:border-primary/40 transition-colors"
                                                >
                                                    <FileText className="size-3.5 text-primary" />
                                                    <span className="truncate max-w-[150px]">{att.name || 'Boleto.pdf'}</span>
                                                    <ExternalLink className="size-3 text-muted-foreground" />
                                                </a>
                                            ))}
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="gap-1.5 text-xs font-semibold shadow-2xs border-border"
                                            >
                                                <UploadCloud className="size-3.5" />
                                                <span>+ Anexar Boleto/PDF</span>
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                </div>

                {/* ── 4. Approvals / Extração Inteligente (Pareto Standard) ── */}
                <div className="space-y-2.5 pb-5">
                    <div className="flex items-center justify-between">
                        <div className="text-xs font-bold uppercase tracking-wider text-foreground">
                            <span>Revisão do Extrator</span>
                        </div>
                        {approvals.length > 0 && (
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={allAccepted ? handleDeselectAll : handleAcceptAll}
                                    className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                                >
                                    {allAccepted ? "Desmarcar Todos" : "Aceitar Todos"}
                                </button>
                                <span className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground shadow-2xs">
                                    {acceptedCount}/{approvals.length}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl border border-border bg-card p-3.5 space-y-2 shadow-2xs">
                        {approvals.length === 0 ? (
                            <div className="text-center py-4 space-y-1 text-xs text-muted-foreground">
                                <FileText className="size-5 mx-auto text-muted-foreground/50 mb-1" />
                                <p className="font-medium text-foreground">Nenhum documento lido no momento</p>
                                <p className="text-[11px] text-muted-foreground">
                                    Clique em <span className="font-semibold text-foreground">Extrator de PDF</span> no topo ou anexe um boleto para preencher os dados automaticamente.
                                </p>
                            </div>
                        ) : (
                            approvals.map((item, idx) => {
                                const isAccepted = item.status === 'accepted';
                                return (
                                    <div 
                                        key={item.id}
                                        onClick={() => handleToggle(item)}
                                        className={cn(
                                            "flex items-center justify-between text-xs gap-2.5 p-2 rounded-lg cursor-pointer transition-all select-none group",
                                            isAccepted 
                                                ? "hover:bg-muted/40" 
                                                : "bg-muted/20 opacity-60 hover:opacity-100 hover:bg-muted/40",
                                            idx > 0 && "border-t border-border/30 pt-2"
                                        )}
                                        title={isAccepted ? "Clique para desmarcar este campo" : "Clique para aplicar este campo"}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className={cn(
                                                "size-4 rounded flex items-center justify-center shrink-0 transition-colors shadow-2xs",
                                                isAccepted 
                                                    ? "bg-primary text-primary-foreground" 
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
                                                <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-hover:text-primary group-hover:border-primary/40">
                                                    Desmarcado
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* ── 5. Bottom Card with Tabs (Pareto Standard) ── */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-4 mb-6 shadow-2xs">
                    {/* Tab Navigation */}
                    <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
                        {[
                            { key: 'timeline', label: 'Linha do Tempo', icon: Clock },
                            { key: 'audit', label: 'Auditoria', icon: ShieldCheck },
                            { key: 'comments', label: 'Comentários', icon: MessageSquare },
                        ].map(t => {
                            const IconComponent = t.icon;
                            return (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => setBottomTab(t.key as BottomTabType)}
                                    className={cn(
                                        "flex-1 py-1.5 rounded-md text-xs transition-all cursor-pointer font-medium flex items-center justify-center gap-1.5",
                                        bottomTab === t.key 
                                            ? "bg-card text-foreground shadow-2xs font-semibold" 
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <IconComponent className="size-3" />
                                    <span className="truncate">{t.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Tab Content */}
                    <div className="space-y-3 text-xs">
                        <div className="flex items-start gap-3">
                            <div className="size-6 rounded-lg border border-border bg-card text-foreground flex items-center justify-center text-[10px] mt-0.5 shrink-0 shadow-2xs">
                                <User className="size-3 text-primary" />
                            </div>
                            <div className="space-y-0.5 min-w-0">
                                <div className="font-semibold text-foreground flex items-center gap-1.5">
                                    <span>Lançamento Criado no Sistema</span>
                                    <span className="text-muted-foreground font-normal">· Clara Mendes</span>
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono">
                                    {format(new Date(), "dd MMM, yyyy • HH:mm", { locale: ptBR })}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-start gap-3">
                            <div className="size-6 rounded-lg border border-border bg-card text-foreground flex items-center justify-center text-[10px] mt-0.5 shrink-0 shadow-2xs">
                                <TrendingUp className="size-3 text-emerald-500" />
                            </div>
                            <div className="space-y-0.5 min-w-0">
                                <div className="font-semibold text-foreground flex items-center gap-1.5">
                                    <span>Impacto no Fluxo de Caixa</span>
                                    <span className="text-muted-foreground font-normal">· Previsão Financeira</span>
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono">Mês de Competência: {competenceDate}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── 6. Bottom Submit Controls (Pareto Standard) ── */}
                <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-border">
                    <SheetClose asChild>
                        <Button 
                            variant="outline" 
                            type="button"
                            className="h-9 px-4 text-xs font-semibold rounded-lg bg-card border-border hover:bg-muted text-foreground shadow-2xs cursor-pointer"
                        >
                            Cancelar
                        </Button>
                    </SheetClose>

                    <Button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isCreating || isUpdating}
                        className="h-9 px-6 text-xs font-semibold rounded-lg cursor-pointer shadow-2xs"
                    >
                        {isCreating || isUpdating ? (
                            <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                            <span>{isEditMode ? 'Atualizar Lançamento' : 'Criar Lançamento'}</span>
                        )}
                    </Button>
                </div>

            </SheetContent>
        </Sheet>
    );
}
