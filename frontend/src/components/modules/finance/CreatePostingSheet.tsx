import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogHeader,
} from "@/components/ui/dialog";
import { FinancialPosting, PostingCreate, PostingUpdate, PostingType, Attachment, DRESubcategory } from "@/types/finance";
import api from "@/services/api";
import { format, startOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
    Plus,
    QrCode,
    CloudUpload,
    Check,
    FileText,
    Trash2,
    Loader2,
    ChevronsUpDown,
    ChevronDown,
    ChevronUp,
    ArrowRight,
    ArrowLeft,
    ArrowUpRight,
    ArrowDownRight,
    CheckCircle2,
    Calendar,
    Copy,
    ExternalLink,
    FileDown,
    LayoutList,
    Smartphone
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCreatePosting, useUpdatePosting, useCategories, useDRESubcategories } from "@/hooks/use-finance";
import { useAppConfig } from "@/hooks/use-app-config";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { cn, downloadFile } from "@/lib/utils";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";

interface CreatePostingSheetProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    editPosting?: FinancialPosting | null;
}

const createPostingSchema = z.object({
    type: z.enum(["payable", "receivable"]),
    title: z.string().min(1, "Título é obrigatório"),
    category_id: z.number().nullable(),
    dre_subcategory: z.string().nullable(),
    competence_date: z.string().nullable(),
    due_date: z.string().min(1, "Vencimento é obrigatório"),
    amount: z.string().min(1, "Valor é obrigatório"),
    fines: z.string().optional(),
    interest: z.string().optional(),
    beneficiary: z.string().min(1, "Favorecido é obrigatório"),
    barcode: z.string().optional(),
    observation: z.string().optional(),
    is_recurrent: z.boolean(),
    recurrence_count: z.string().optional(),
    recurrence_period: z.string(),
    attachments: z.array(z.object({
        name: z.string(),
        url: z.string()
    })),
});

type CreatePostingForm = z.infer<typeof createPostingSchema>;

function defaultCompetenceDate(): string {
    return format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM-dd");
}

function dateToMonthValue(value?: string | null): string {
    if (!value) return "";
    return value.slice(0, 7);
}

function monthValueToDate(value?: string | null): string | null {
    if (!value) return null;
    return `${value}-01`;
}

function parseFormattedAmount(value?: string | null): number {
    if (!value) return 0;
    const cleanValue = value.toString().replace(/\./g, "").replace(",", ".");
    const parsed = parseFloat(cleanValue);
    return isNaN(parsed) ? 0 : parsed;
}

function numberToFormString(value: number | undefined | null): string {
    if (value == null || value === 0) return "";
    const fixed = Number(value).toFixed(2);
    const [intPart, decPart] = fixed.split(".");
    const intFormatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${intFormatted},${decPart}`;
}

const LEGACY_INTEREST_CODES = new Set([
    "juros_pronampe_caixa",
    "juros_pronampe_santander",
    "juros_bndes_santander",
    "juros_emprestimo_caixa_fgi",
    "juros_pronampe",
]);

export function CreatePostingSheet({
    open,
    onOpenChange,
    editPosting,
}: CreatePostingSheetProps) {
    const isEditMode = !!editPosting;

    const { mutateAsync: createPosting, isPending: isCreating } = useCreatePosting();
    const { mutateAsync: updatePosting, isPending: isUpdating } = useUpdatePosting();
    const isPending = isCreating || isUpdating;

    const { data: categories = [], isLoading: isLoadingCategories } = useCategories();
    const { data: dreSubcategories = [] } = useDRESubcategories();
    const whatsappTemplateConfig = useAppConfig('whatsapp_posting_template');

    const [step, setStep] = useState<1 | 2 | 3>(1);

    const [isUploading, setIsUploading] = useState(false);
    const [showAdditionalFees, setShowAdditionalFees] = useState(false);

    const [openCategory, setOpenCategory] = useState(false);
    const [categorySearch, setCategorySearch] = useState("");
    const [openDRESubcategory, setOpenDRESubcategory] = useState(false);
    const [dreSubcategorySearch, setDRESubcategorySearch] = useState("");
    const [isOthersOpen, setIsOthersOpen] = useState(false);
    const [notifyManager, setNotifyManager] = useState(false);

    const form = useForm<CreatePostingForm>({
        resolver: zodResolver(createPostingSchema),
        defaultValues: {
            type: "payable",
            title: "",
            category_id: null,
            dre_subcategory: null,
            competence_date: dateToMonthValue(defaultCompetenceDate()),
            due_date: format(new Date(), "yyyy-MM-dd"),
            amount: "",
            fines: "",
            interest: "",
            beneficiary: "",
            observation: "",
            is_recurrent: false,
            recurrence_count: "1",
            recurrence_period: "monthly",
            attachments: [],
        },
    });

    const resetForm = () => {
        setShowAdditionalFees(false);
        form.reset({
            type: "payable",
            title: "",
            category_id: null,
            dre_subcategory: null,
            competence_date: dateToMonthValue(defaultCompetenceDate()),
            due_date: format(new Date(), "yyyy-MM-dd"),
            amount: "",
            fines: "",
            interest: "",
            beneficiary: "",
            observation: "",
            is_recurrent: false,
            recurrence_count: "1",
            recurrence_period: "monthly",
            attachments: [],
        });
    };

    useEffect(() => {
        if (open) {
            setStep(1);
            if (editPosting) {
                const hasFees = (editPosting.fines ?? 0) > 0 || (editPosting.interest ?? 0) > 0;
                setShowAdditionalFees(hasFees);

                form.reset({
                    type: editPosting.type as "payable" | "receivable",
                    title: editPosting.title,
                    category_id: editPosting.category_id ?? null,
                    dre_subcategory: editPosting.dre_subcategory ?? null,
                    competence_date: dateToMonthValue(editPosting.competence_date ?? defaultCompetenceDate()),
                    due_date: editPosting.due_date,
                    amount: numberToFormString(editPosting.amount),
                    fines: numberToFormString(editPosting.fines),
                    interest: numberToFormString(editPosting.interest),
                    beneficiary: editPosting.beneficiary,
                    barcode: editPosting.barcode ?? "",
                    observation: editPosting.observation ?? "",
                    is_recurrent: false,
                    recurrence_count: "1",
                    recurrence_period: "monthly",
                    attachments: editPosting.attachments ?? [],
                });
            } else {
                resetForm();
            }
        }
    }, [open, editPosting, form]);

    const attachments = form.watch("attachments");

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Arquivo muito grande. Máximo de 5MB.");
            return;
        }

        try {
            setIsUploading(true);
            const formData = new FormData();
            formData.append("file", file);

            const response = await api.post<Attachment>("/finance/upload", formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });

            const newAttachment = response.data;
            const currentAttachments = form.getValues("attachments");
            form.setValue("attachments", [...currentAttachments, newAttachment]);
            toast.success("Arquivo enviado com sucesso!");
        } catch (error) {
            console.error("Upload error:", error);
            toast.error("Erro ao enviar arquivo.");
        } finally {
            setIsUploading(false);
            e.target.value = "";
        }
    };

    const removeAttachment = (index: number) => {
        const currentAttachments = form.getValues("attachments");
        const newAttachments = currentAttachments.filter((_, i) => i !== index);
        form.setValue("attachments", newAttachments);
    };

    const handleNextStep = async () => {
        const isValid = await form.trigger();
        if (isValid) {
            setStep(2);
        }
    };

    const onSubmit = async (data: CreatePostingForm) => {
        try {
            const amountFloat = parseFormattedAmount(data.amount);
            const finesFloat = parseFormattedAmount(data.fines);
            const interestFloat = parseFormattedAmount(data.interest);

            if (isNaN(amountFloat)) {
                toast.error("Valor inválido");
                return;
            }

            if (isEditMode && editPosting) {
                const payload: PostingUpdate = {
                    type: data.type as PostingType,
                    title: data.title,
                    category_id: data.category_id,
                    dre_subcategory: (data.dre_subcategory as DRESubcategory | null) ?? null,
                    competence_date: monthValueToDate(data.competence_date),
                    due_date: data.due_date,
                    amount: amountFloat,
                    fines: finesFloat,
                    interest: interestFloat,
                    beneficiary: data.beneficiary,
                    barcode: data.barcode || null,
                    observation: data.observation || null,
                    attachments: data.attachments || [],
                };
                await updatePosting({ id: editPosting.id, data: payload });
                toast.success("Lançamento atualizado com sucesso!");
                onOpenChange(false);
            } else {
                const payload: PostingCreate = {
                    type: data.type as PostingType,
                    title: data.title,
                    category_id: data.category_id,
                    dre_subcategory: (data.dre_subcategory as DRESubcategory | null) ?? null,
                    competence_date: monthValueToDate(data.competence_date),
                    due_date: data.due_date,
                    amount: amountFloat,
                    fines: finesFloat,
                    interest: interestFloat,
                    beneficiary: data.beneficiary,
                    barcode: data.barcode || undefined,
                    observation: data.observation || undefined,
                    recurrence: data.is_recurrent ? {
                        count: parseInt(data.recurrence_count || "1"),
                        period: data.recurrence_period,
                    } : undefined,
                    attachments: data.attachments || []
                };
                await createPosting(payload);
                setStep(3);
                // toast is not strictly needed here since we show Step 3
            }
        } catch (error) {
            toast.error(isEditMode ? "Erro ao atualizar" : "Erro ao criar");
            console.error(error);
        }
    };

    const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>, onChange: (value: string) => void) => {
        let value = e.target.value.replace(/\D/g, "");
        if (!value) return onChange("");
        value = (parseInt(value) / 100).toFixed(2) + "";
        value = value.replace(".", ",");
        value = value.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        onChange(value);
    };

    const selectedCategoryId = form.watch("category_id");
    const selectedCategoryName = categories.find(c => c.id === selectedCategoryId)?.name ?? null;
    const selectedDRESubcategoryCode = form.watch("dre_subcategory");
    const selectedDRESubcategory = selectedDRESubcategoryCode === "impostos_real"
        ? { code: "impostos_real", label: "Impostos (Real Pago)", block: "revenue_special" }
        : dreSubcategories.find(item => item.code === selectedDRESubcategoryCode) ?? null;
    const visibleDRESubcategories = dreSubcategories.filter((item) => !LEGACY_INTEREST_CODES.has(item.code));
    const dreGroups = [
        {
            key: "cogs",
            label: "Bloco do Produto",
            items: visibleDRESubcategories.filter(item => item.block === "cogs"),
        },
        {
            key: "variable",
            label: "Bloco de Vendas",
            items: visibleDRESubcategories.filter(item => item.block === "variable"),
        },
        {
            key: "fixed",
            label: "Bloco de Estrutura",
            items: visibleDRESubcategories.filter(item => item.block === "fixed"),
        },
        {
            key: "financial",
            label: "Bloco Financeiro",
            items: visibleDRESubcategories.filter(item => item.block === "financial"),
        },
        {
            key: "special",
            label: "Especiais",
            items: [{ id: -1, code: "impostos_real", label: "Impostos (Real Pago)", block: "revenue_special", sort_order: 999, is_active: true }],
        },
    ].filter(group => group.items.length > 0);

    const renderStepper = () => (
        <div className="flex items-center justify-between gap-2 px-12 py-8 bg-white dark:bg-[#0a0a0a] border-b border-gray-100 dark:border-gray-900">
            {/* Step 1 */}
            <div className="flex items-center gap-8 w-full max-w-4xl mx-auto">
                <div className={cn(
                    "flex items-center gap-3 px-4 py-2 rounded-full transition-all duration-300",
                    step === 1 ? "bg-white dark:bg-[#111] border border-gray-200 dark:border-gray-800 shadow-sm" : "opacity-40"
                )}>
                    <div className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors",
                        step >= 1 ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900" : "bg-gray-100 text-gray-400"
                    )}>
                        {step > 1 ? <Check size={12} strokeWidth={3} /> : "1"}
                    </div>
                    <span className={cn(
                        "text-sm font-semibold transition-colors",
                        step === 1 ? "text-gray-900 dark:text-white" : "text-gray-400"
                    )}>Criar</span>
                </div>

                <div className="flex-1 h-px bg-gray-100 dark:bg-gray-800" />

                {/* Step 2 */}
                <div className={cn(
                    "flex items-center gap-3 px-4 py-2 rounded-full transition-all duration-300",
                    step === 2 ? "bg-white dark:bg-[#111] border border-gray-200 dark:border-gray-800 shadow-sm" : "opacity-40"
                )}>
                    <div className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors",
                        step >= 2 ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900" : "bg-gray-100 text-gray-400"
                    )}>
                        {step > 2 ? <Check size={12} strokeWidth={3} /> : "2"}
                    </div>
                    <span className={cn(
                        "text-sm font-semibold transition-colors",
                        step === 2 ? "text-gray-900 dark:text-white" : "text-gray-400"
                    )}>Revisão</span>
                </div>

                <div className="flex-1 h-px bg-gray-100 dark:bg-gray-800" />

                {/* Step 3 */}
                <div className={cn(
                    "flex items-center gap-3 px-4 py-2 rounded-full transition-all duration-300",
                    step === 3 ? "bg-white dark:bg-[#111] border border-gray-200 dark:border-gray-800 shadow-sm" : "opacity-40"
                )}>
                    <div className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors",
                        step >= 3 ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900" : "bg-gray-100 text-gray-400"
                    )}>
                        3
                    </div>
                    <span className={cn(
                        "text-sm font-semibold transition-colors",
                        step === 3 ? "text-gray-900 dark:text-white" : "text-gray-400"
                    )}>Conclusão</span>
                </div>
            </div>
        </div>
    );

    const handleCopyWhatsApp = () => {
        const amountFormatted = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(parseFormattedAmount(values.amount));
        
        const dateFormatted = values.due_date ? format(new Date(values.due_date + "T00:00:00"), "dd/MM/yyyy") : "-";
        const categoryName = categories.find(c => c.id === values.category_id)?.name || "-";
        
        const tpl = whatsappTemplateConfig?.value || "*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nCategoria: {{category}}\nCódigo/Pix: {{barcode}}\n\n~{{observation}}~";
        
        const message = tpl
            .replace(/\{\{title\}\}/g, values.title || "Novo Lançamento")
            .replace(/\{\{amount\}\}/g, amountFormatted)
            .replace(/\{\{due_date\}\}/g, dateFormatted)
            .replace(/\{\{beneficiary\}\}/g, values.beneficiary || "-")
            .replace(/\{\{category\}\}/g, categoryName)
            .replace(/\{\{barcode\}\}/g, values.barcode || "-")
            .replace(/\{\{observation\}\}/g, values.observation || "-");
        
        navigator.clipboard.writeText(message);
        toast.success("Mensagem copiada para o WhatsApp!");
    };

    const values = form.getValues();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-5xl bg-white dark:bg-[#0a0a0a] p-0 border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden focus:ring-0 gap-0">
                <DialogHeader className="px-8 pt-8 pb-6 bg-white dark:bg-[#0a0a0a] relative">
                    <div className="space-y-1.5 text-left">
                        <DialogTitle className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                            {isEditMode ? "Editar Lançamento" : (step === 3 ? "Lançamento Concluído" : "Novo Lançamento")}
                        </DialogTitle>
                        <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">
                            {isEditMode 
                                ? "Atualize os detalhes do lançamento financeiro abaixo." 
                                : "Cadastre e revise os detalhes do lançamento antes de confirmar na sua base."}
                        </p>
                    </div>
                </DialogHeader>

                {!isEditMode && step < 3 && renderStepper()}

                <div className="overflow-y-auto max-h-[70vh] no-scrollbar">
                    {(step === 1 || isEditMode) && (
                        <div className="p-6 space-y-5">

                            {/* SECTION: Tipo de Lançamento */}
                            <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a]">
                                <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800">
                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Tipo de Lançamento</h3>
                                </div>
                                <div className="p-5">
                                    <Controller
                                        name="type"
                                        control={form.control}
                                        render={({ field }) => (
                                            <div className="flex bg-gray-100 dark:bg-[#111] rounded-lg p-1 w-full max-w-sm">
                                                <button
                                                    type="button"
                                                    onClick={() => field.onChange('payable')}
                                                    className={cn(
                                                        "flex-1 py-2 px-3 text-sm font-semibold rounded-md transition-all flex items-center justify-center gap-2",
                                                        field.value === 'payable' ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
                                                    )}
                                                >
                                                    <ArrowUpRight size={16} className={field.value === 'payable' ? "text-slate-400" : ""} />
                                                    A Pagar (Saída)
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => field.onChange('receivable')}
                                                    className={cn(
                                                        "flex-1 py-2 px-3 text-sm font-semibold rounded-md transition-all flex items-center justify-center gap-2",
                                                        field.value === 'receivable' ? "bg-white dark:bg-gray-800 text-green-600 dark:text-green-500 shadow-sm" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
                                                    )}
                                                >
                                                    <ArrowDownRight size={16} className={field.value === 'receivable' ? "text-green-500" : ""} />
                                                    A Receber (Entrada)
                                                </button>
                                            </div>
                                        )}
                                    />
                                </div>
                            </div>

                            {/* SECTION: Descrição */}
                            <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a]">
                                <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800">
                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Descrição</h3>
                                </div>
                                <div className="p-5 space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Título</label>
                                            <input
                                                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 px-3"
                                                placeholder="Ex: Conta de Luz"
                                                {...form.register("title")}
                                            />
                                            {form.formState.errors.title && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.title.message}</p>}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Favorecido / Remetente</label>
                                            <input
                                                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 px-3"
                                                placeholder="Nome do fornecedor ou cliente"
                                                {...form.register("beneficiary")}
                                            />
                                            {form.formState.errors.beneficiary && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.beneficiary.message}</p>}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Valor</label>
                                            <div className="relative">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                    <span className="text-gray-400 text-sm font-semibold">R$</span>
                                                </div>
                                                <Controller
                                                    name="amount"
                                                    control={form.control}
                                                    render={({ field }) => (
                                                        <input
                                                            className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 pl-10 pr-3 font-semibold"
                                                            placeholder="0,00"
                                                            value={field.value}
                                                            onChange={(e) => handleAmountChange(e, field.onChange)}
                                                        />
                                                    )}
                                                />
                                            </div>
                                            {form.formState.errors.amount && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.amount.message}</p>}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Vencimento</label>
                                            <input
                                                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 px-3"
                                                type="date"
                                                {...form.register("due_date")}
                                            />
                                            {form.formState.errors.due_date && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.due_date.message}</p>}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* SECTION: Classificação */}
                            <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a]">
                                <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800">
                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Classificação</h3>
                                </div>
                                <div className="p-5 space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Categoria</label>
                                            <Controller
                                                name="category_id"
                                                control={form.control}
                                                render={({ field }) => (
                                                    <Popover open={openCategory} onOpenChange={setOpenCategory}>
                                                        <PopoverTrigger asChild>
                                                            <Button
                                                                variant="outline"
                                                                role="combobox"
                                                                className={cn(
                                                                    "w-full justify-between rounded-lg border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white font-normal hover:bg-transparent h-[42px] px-3",
                                                                    !selectedCategoryName && "text-muted-foreground"
                                                                )}
                                                                disabled={isLoadingCategories}
                                                            >
                                                                {selectedCategoryName || "Não categorizado"}
                                                                {isLoadingCategories ? (
                                                                    <Loader2 className="ml-2 h-4 w-4 shrink-0 opacity-50 animate-spin" />
                                                                ) : (
                                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                                )}
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[300px] p-0" align="start">
                                                            <Command>
                                                                <CommandInput placeholder="Buscar categoria..." value={categorySearch} onValueChange={setCategorySearch} />
                                                                <CommandList>
                                                                    <CommandEmpty className="py-2 px-2">
                                                                        <p className="text-sm text-center text-gray-500">Nenhuma categoria encontrada.</p>
                                                                    </CommandEmpty>
                                                                    <CommandGroup>
                                                                        {categories.map((cat) => (
                                                                            <CommandItem
                                                                                key={cat.id}
                                                                                value={cat.name}
                                                                                onSelect={() => {
                                                                                    field.onChange(cat.id);
                                                                                    setOpenCategory(false);
                                                                                    setCategorySearch("");
                                                                                }}
                                                                            >
                                                                                <div className="flex items-center gap-2 flex-1">
                                                                                    <Check className={cn("h-4 w-4", cat.id === field.value ? "opacity-100" : "opacity-0")} />
                                                                                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                                                                                    <span className="truncate">{cat.name}</span>
                                                                                </div>
                                                                            </CommandItem>
                                                                        ))}
                                                                    </CommandGroup>
                                                                </CommandList>
                                                            </Command>
                                                        </PopoverContent>
                                                    </Popover>
                                                )}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Subcategoria DRE</label>
                                            <Controller
                                                name="dre_subcategory"
                                                control={form.control}
                                                render={({ field }) => (
                                                    <Popover open={openDRESubcategory} onOpenChange={setOpenDRESubcategory}>
                                                        <PopoverTrigger asChild>
                                                            <Button
                                                                variant="outline"
                                                                role="combobox"
                                                                className={cn(
                                                                    "w-full justify-between rounded-lg border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white font-normal hover:bg-transparent h-[42px] px-3",
                                                                    !selectedDRESubcategory && "text-muted-foreground"
                                                                )}
                                                            >
                                                                {selectedDRESubcategory ? selectedDRESubcategory.label : "Não classificado"}
                                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[340px] p-0" align="start">
                                                            <Command>
                                                                <CommandInput
                                                                    placeholder="Buscar subcategoria..."
                                                                    value={dreSubcategorySearch}
                                                                    onValueChange={setDRESubcategorySearch}
                                                                />
                                                                <CommandList>
                                                                    <CommandEmpty className="py-2 px-2">
                                                                        <p className="text-sm text-center text-gray-500">Nenhuma subcategoria encontrada.</p>
                                                                    </CommandEmpty>
                                                                    <CommandGroup heading="Geral">
                                                                        <CommandItem
                                                                            value="nao-classificado"
                                                                            onSelect={() => {
                                                                                field.onChange(null);
                                                                                setOpenDRESubcategory(false);
                                                                                setDRESubcategorySearch("");
                                                                            }}
                                                                        >
                                                                            <Check className={cn("h-4 w-4", !field.value ? "opacity-100" : "opacity-0")} />
                                                                            <span>Não classificado</span>
                                                                        </CommandItem>
                                                                    </CommandGroup>
                                                                    {dreGroups.map((group) => (
                                                                        <CommandGroup key={group.key} heading={group.label}>
                                                                            {group.items.map((item) => (
                                                                                <CommandItem
                                                                                    key={item.code}
                                                                                    value={`${item.label} ${item.code} ${group.label}`}
                                                                                    onSelect={() => {
                                                                                        field.onChange(item.code);
                                                                                        setOpenDRESubcategory(false);
                                                                                        setDRESubcategorySearch("");
                                                                                    }}
                                                                                >
                                                                                    <Check className={cn("h-4 w-4", item.code === field.value ? "opacity-100" : "opacity-0")} />
                                                                                    <div className="flex min-w-0 flex-col">
                                                                                        <span className="truncate">{item.label}</span>
                                                                                        <span className="text-[10px] text-gray-400">{group.label}</span>
                                                                                    </div>
                                                                                </CommandItem>
                                                                            ))}
                                                                        </CommandGroup>
                                                                    ))}
                                                                </CommandList>
                                                            </Command>
                                                        </PopoverContent>
                                                    </Popover>
                                                )}
                                            />
                                            {selectedDRESubcategory && (
                                                <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                                                    {selectedDRESubcategory.block === "cogs" && "Vai entrar no bloco do produto do DRE."}
                                                    {selectedDRESubcategory.block === "variable" && "Vai entrar no bloco de vendas do DRE."}
                                                    {selectedDRESubcategory.block === "fixed" && "Vai entrar no bloco de estrutura do DRE."}
                                                    {selectedDRESubcategory.block === "financial" && "Vai entrar no bloco financeiro do DRE."}
                                                    {selectedDRESubcategory.block === "revenue_special" && "Usado para substituir imposto estimado por imposto real pago."}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Competência (mês/ano)</label>
                                        <input
                                            className="w-full md:w-1/2 rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 px-3"
                                            type="month"
                                            {...form.register("competence_date")}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* SECTION: Dados de Pagamento */}
                            <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a]">
                                <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800">
                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Dados de Pagamento</h3>
                                </div>
                                <div className="p-5 space-y-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Código de Barras, PIX ou Conta</label>
                                        <div className="relative">
                                            <input
                                                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 px-3 pr-10 font-mono"
                                                placeholder="Opcional"
                                                {...form.register("barcode")}
                                            />
                                            <span className="absolute inset-y-0 right-3 flex items-center text-gray-300 pointer-events-none"><QrCode size={16} /></span>
                                        </div>
                                    </div>

                                    {!showAdditionalFees ? (
                                        <button
                                            type="button"
                                            onClick={() => setShowAdditionalFees(true)}
                                            className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors flex items-center gap-1.5"
                                        >
                                            <Plus size={14} /> Adicionar Multa e Juros
                                        </button>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                            <div>
                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Multa</label>
                                                <div className="relative">
                                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                        <span className="text-gray-400 text-sm">R$</span>
                                                    </div>
                                                    <Controller
                                                        name="fines"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input
                                                                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 pl-10 pr-3"
                                                                placeholder="0,00"
                                                                value={field.value}
                                                                onChange={(e) => handleAmountChange(e, field.onChange)}
                                                            />
                                                        )}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Juros</label>
                                                <div className="relative">
                                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                        <span className="text-gray-400 text-sm">R$</span>
                                                    </div>
                                                    <Controller
                                                        name="interest"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input
                                                                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 pl-10 pr-3"
                                                                placeholder="0,00"
                                                                value={field.value}
                                                                onChange={(e) => handleAmountChange(e, field.onChange)}
                                                            />
                                                        )}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* SECTION: Outros */}
                            <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a] overflow-hidden">
                                <button 
                                    type="button"
                                    onClick={() => setIsOthersOpen(!isOthersOpen)}
                                    className="w-full px-5 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors text-left"
                                >
                                    <div className="flex items-center gap-2">
                                        <Plus size={14} className={cn("text-gray-400 transition-transform duration-200", isOthersOpen && "rotate-45")} />
                                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Outros</h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">
                                            {isOthersOpen ? "Recolher" : "Expandir"}
                                        </span>
                                        {isOthersOpen ? (
                                            <ChevronUp size={16} className="text-gray-400" />
                                        ) : (
                                            <ChevronDown size={16} className="text-gray-400" />
                                        )}
                                    </div>
                                </button>
                                
                                <div className={cn(
                                    "grid transition-all duration-300 ease-in-out",
                                    isOthersOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                                )}>
                                    <div className="overflow-hidden">
                                        <div className="p-5 space-y-4">
                                            <div>
                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Observações</label>
                                                <textarea
                                                    className="w-full rounded-lg border border-gray-200 dark:border-gray-700 dark:bg-[#111] dark:text-white focus:border-gray-900 dark:focus:border-gray-500 focus:ring-0 text-sm py-2.5 px-3 resize-none"
                                                    placeholder="Detalhes adicionais sobre o lançamento..."
                                                    rows={2}
                                                    {...form.register("observation")}
                                                />
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                                <div>
                                                    <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Anexos</label>
                                                    <div
                                                        onClick={() => document.getElementById("file-upload")?.click()}
                                                        className={cn(
                                                            "border border-dashed border-gray-300 dark:border-gray-700 rounded-lg p-4 flex items-center justify-center text-center hover:border-gray-400 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-all cursor-pointer group",
                                                            isUploading && "opacity-50 pointer-events-none"
                                                        )}
                                                    >
                                                        <input id="file-upload" type="file" className="hidden" accept="image/png,image/jpeg,application/pdf" onChange={handleFileUpload} />
                                                        {isUploading ? (
                                                            <Loader2 size={16} className="text-black dark:text-white animate-spin mr-2" />
                                                        ) : (
                                                            <CloudUpload size={16} className="text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 mr-2" />
                                                        )}
                                                        <span className="text-xs text-gray-500 font-medium group-hover:text-gray-700 dark:group-hover:text-gray-200">
                                                            {isUploading ? "Enviando..." : "Adicionar arquivo"}
                                                        </span>
                                                    </div>
                                                    {attachments && attachments.length > 0 && (
                                                        <div className="mt-2 space-y-1.5">
                                                            {attachments.map((file, index) => (
                                                                <div key={index} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-800">
                                                                    <div className="flex items-center gap-2 overflow-hidden">
                                                                        <FileText size={12} className="text-gray-400 shrink-0" />
                                                                        <span className="text-[11px] text-gray-600 dark:text-gray-300 truncate">{file.name}</span>
                                                                    </div>
                                                                    <button type="button" onClick={() => removeAttachment(index)} className="p-1 text-gray-400 hover:text-red-500">
                                                                        <Trash2 size={12} />
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                                {!isEditMode && (
                                                    <div>
                                                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Recorrência</label>
                                                        <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                                                            <div className="flex items-center gap-2">
                                                                <input type="checkbox" className="rounded border-gray-300 text-gray-900 focus:ring-gray-900" {...form.register("is_recurrent")} />
                                                                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Lançamento Recorrente</span>
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-3">
                                                                <div>
                                                                    <label className="block text-[10px] font-medium text-gray-400 mb-1">Período</label>
                                                                    <select className="w-full rounded-lg text-xs border-gray-200 dark:border-gray-700 py-2 px-2.5 bg-white dark:bg-[#111] dark:text-white disabled:opacity-40" {...form.register("recurrence_period")} disabled={!form.watch("is_recurrent")}>
                                                                        <option value="monthly">Mensal</option>
                                                                        <option value="weekly">Semanal</option>
                                                                    </select>
                                                                </div>
                                                                <div>
                                                                    <label className="block text-[10px] font-medium text-gray-400 mb-1">Repetições</label>
                                                                    <input className="w-full rounded-lg text-xs border-gray-200 dark:border-gray-700 py-2 px-2.5 bg-white dark:bg-[#111] dark:text-white disabled:opacity-40" min="1" placeholder="1x" type="number" {...form.register("recurrence_count")} disabled={!form.watch("is_recurrent")} />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                        </div>
                    )}

                    {step === 2 && !isEditMode && (
                        <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <div className="flex flex-col space-y-4">
                                <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a] overflow-hidden">
                                    <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/10">
                                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Conferência do Lançamento</h3>
                                    </div>
                                    <div className="divide-y divide-gray-100 dark:divide-gray-900">
                                    <ReviewRow label="Título" value={values.title || "-"} />
                                    <ReviewRow label="Favorecido" value={values.beneficiary || "-"} />
                                    <ReviewRow label="Valor" value={`R$ ${values.amount || '0,00'}`} isHighlight />
                                    <ReviewRow 
                                        label="Vencimento" 
                                        value={
                                            <div className="space-y-1">
                                                <div>{values.due_date ? format(new Date(values.due_date + "T00:00:00"), "dd/MM/yyyy") : "-"}</div>
                                                {values.competence_date && (
                                                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                                                        <Calendar className="h-3 w-3" />
                                                        <span>Competência: {format(new Date(values.competence_date + "-01T00:00:00"), "MMM/yyyy", {locale: ptBR})}</span>
                                                    </div>
                                                )}
                                            </div>
                                        } 
                                    />
                                    <ReviewRow 
                                        label="Categoria" 
                                        value={
                                            <div className="space-y-1">
                                                <div>{categories.find(c => c.id === values.category_id)?.name || "-"}</div>
                                                {values.dre_subcategory && (
                                                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                                                        <FileText className="h-3 w-3" />
                                                        <span>DRE: {dreSubcategories.find(d => d.code === values.dre_subcategory)?.label || (values.dre_subcategory === "impostos_real" ? "Impostos" : values.dre_subcategory)}</span>
                                                    </div>
                                                )}
                                            </div>
                                        } 
                                    />
                                    
                                    {/* Payment specific if exists */}
                                    {values.barcode && <ReviewRow label="Código / PIX" value={<span className="font-mono text-[10px] break-all">{values.barcode}</span>} />}
                                    {(values.fines && parseFormattedAmount(values.fines) > 0) && <ReviewRow label="Multa" value={`R$ ${values.fines}`} />}
                                    {(values.interest && parseFormattedAmount(values.interest) > 0) && <ReviewRow label="Juros" value={`R$ ${values.interest}`} />}
                                    
                                    {/* Recurrence / Notes if exists */}
                                    {values.is_recurrent && <ReviewRow label="Recorrência" value={`${values.recurrence_count}x ${values.recurrence_period === 'monthly' ? 'Mensal' : 'Semanal'}`} />}
                                    {values.observation && <ReviewRow label="Observações" value={values.observation} />}
                                    {values.attachments.length > 0 && <ReviewRow label="Anexos" value={`${values.attachments.length} arquivo(s)`} last />}
                                </div>
                            </div>

                                {/* Notify Manager Checkbox (Mockup Feature) */}
                                <label className="group flex items-center gap-3 cursor-pointer select-none pl-1">
                                    <div className="relative flex items-center justify-center">
                                        <input 
                                            type="checkbox" 
                                            checked={notifyManager}
                                            onChange={(e) => setNotifyManager(e.target.checked)}
                                            className="peer h-5 w-5 appearance-none rounded border-2 border-gray-200 dark:border-gray-800 transition-all checked:bg-emerald-500 checked:border-emerald-500 hover:border-gray-300 dark:hover:border-gray-700" 
                                        />
                                        <Check className="absolute h-3.5 w-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100" strokeWidth={4} />
                                    </div>
                                    <span className="text-sm font-medium text-gray-600 dark:text-gray-300 group-hover:text-gray-900 dark:group-hover:text-white transition-colors">
                                        Notificar gestor financeiro via e-mail
                                    </span>
                                </label>
                            </div>
                        </div>
                    )}

                    {step === 3 && !isEditMode && (
                        <div className="px-8 py-16 flex flex-col items-center justify-center text-center animate-in fade-in zoom-in-95 duration-500">
                            <div className="w-24 h-24 bg-emerald-50 dark:bg-emerald-500/10 rounded-full flex items-center justify-center mb-8 shadow-sm">
                                <CheckCircle2 size={48} className="text-emerald-500" />
                            </div>
                            
                            <div className="space-y-2 mb-8">
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                    Lançamento Criado para {values.beneficiary || values.title}
                                </h2>
                                <div className="flex items-center justify-center gap-2 text-sm text-gray-500 font-medium">
                                    <span>Categoria: {categories.find(c => c.id === values.category_id)?.name || "-"}</span>
                                    <span className="text-gray-300">•</span>
                                    <span>DRE: {dreSubcategories.find(d => d.code === values.dre_subcategory)?.label || (values.dre_subcategory === "impostos_real" ? "Impostos" : values.dre_subcategory || "-")}</span>
                                </div>
                            </div>

                            <div className="mb-10">
                                <span className="text-6xl font-bold tracking-tight text-gray-900 dark:text-white">
                                    {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(parseFormattedAmount(values.amount))}
                                </span>
                            </div>

                            {/* WhatsApp Copy Pill */}
                            <div className="w-full max-w-lg bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-4 border border-gray-100 dark:border-gray-800 flex items-center justify-between gap-4 group transition-all hover:border-gray-200 dark:hover:border-gray-700">
                                <div className="flex items-center gap-3 overflow-hidden text-left">
                                    <div className="w-10 h-10 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center shrink-0">
                                        <Smartphone size={18} className="text-gray-400 group-hover:text-emerald-500 transition-colors" />
                                    </div>
                                    <div className="overflow-hidden">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Mensagem do WhatsApp</p>
                                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400 truncate">
                                            {values.title} - {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(parseFormattedAmount(values.amount))}
                                        </p>
                                    </div>
                                </div>
                                <Button 
                                    size="sm" 
                                    variant="outline" 
                                    onClick={handleCopyWhatsApp}
                                    className="rounded-xl border-gray-200 dark:border-gray-700 hover:bg-white dark:hover:bg-gray-800 shadow-sm"
                                >
                                    <Copy size={14} className="mr-2" />
                                    Copiar
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-6 bg-white dark:bg-[#0a0a0a] border-t border-gray-100 dark:border-gray-900 flex justify-between items-center shrink-0">
                    <div>
                        {step < 3 && (
                            <Button variant="ghost" onClick={() => onOpenChange(false)} className="text-sm font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors">
                                Cancelar
                            </Button>
                        )}
                    </div>
                    <div className="flex gap-3">
                        {isEditMode ? (
                            <>
                                <Button onClick={form.handleSubmit(onSubmit)} disabled={isPending} className="font-bold rounded-lg bg-[#1e2952] text-white hover:bg-[#1a2342] px-8 py-2 h-11 transition-all shadow-sm">
                                    {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                    Salvar Alterações
                                </Button>
                            </>
                        ) : step === 1 ? (
                            <>
                                <Button onClick={handleNextStep} className="font-bold rounded-lg bg-[#1e2952] text-white hover:bg-[#1a2342] px-8 py-2 h-11 transition-all shadow-sm active:scale-[0.98]">
                                    Próximo: Revisar <ArrowRight className="ml-2 h-4 w-4" />
                                </Button>
                            </>
                        ) : step === 2 ? (
                            <>
                                <Button variant="outline" onClick={() => setStep(1)} className="font-semibold rounded-lg border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 px-6 py-2 h-11 transition-all hover:bg-gray-50 dark:hover:bg-gray-800/50">
                                    Voltar
                                </Button>
                                <Button onClick={form.handleSubmit(onSubmit)} disabled={isPending} className="font-bold rounded-lg bg-[#1e2952] text-white hover:bg-[#1a2342] px-8 py-2 h-11 transition-all shadow-sm active:scale-[0.98]">
                                    {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                                    Confirmar Lançamento
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button variant="outline" onClick={() => { setStep(1); resetForm(); }} className="font-semibold rounded-lg border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 px-6 h-11">
                                    Criar Outro Lançamento
                                </Button>
                                <Button onClick={() => onOpenChange(false)} className="font-bold rounded-lg bg-[#1e2952] text-white hover:bg-[#1a2342] px-8 h-11 transition-all shadow-sm">
                                    <LayoutList size={18} className="mr-2" />
                                    Ver Todos os Lançamentos
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ReviewRow({ label, value, isHighlight, last }: { label: string; value: React.ReactNode; isHighlight?: boolean; last?: boolean }) {
    return (
        <div className={cn(
            "grid grid-cols-1 md:grid-cols-3 py-3 px-5 md:gap-x-12 items-center transition-all hover:bg-gray-50 dark:hover:bg-gray-800/40 group/row",
            !last && "border-b border-gray-100 dark:border-gray-900"
        )}>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5 md:mb-0 transition-colors uppercase tracking-wider">{label}</span>
            <div className={cn(
                "md:col-span-2 text-sm font-semibold text-gray-900 dark:text-white",
                isHighlight && "text-sm font-bold text-[#1e2952] dark:text-blue-400"
            )}>
                {value}
            </div>
        </div>
    );
}

