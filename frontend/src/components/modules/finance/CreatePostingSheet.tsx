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
    Smartphone,
    XCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCreatePosting, useUpdatePosting, useCategories, useDRESubcategories, useCreateCategory } from "@/hooks/use-finance";
import { useAppConfig } from "@/hooks/use-app-config";
import { toast } from "sonner";
import { useState, useMemo, useEffect } from "react";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
// removed unused astryx components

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
    payment_method: z.string().optional().nullable(),
    payment_pix_key: z.string().optional().nullable(),
    payment_bank: z.string().optional().nullable(),
    payment_agency: z.string().optional().nullable(),
    payment_account: z.string().optional().nullable(),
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

const MAIN_CATEGORIES = [
    "Assinaturas",
    "Contabilidade",
    "Logistica",
    "Marketing",
    "Pessoal",
    "Tecnologia e Sistemas",
    "Terceirizado"
];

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
    const { mutate: createCategory } = useCreateCategory();
    const { data: dreSubcategories = [] } = useDRESubcategories();
    const whatsappTemplateConfigTransferencia = useAppConfig('whatsapp_posting_template_transferencia');
    const whatsappTemplateConfigPix = useAppConfig('whatsapp_posting_template_pix');
    const whatsappTemplateConfigBoleto = useAppConfig('whatsapp_posting_template_boleto');

    // Auto-create missing main categories
    useEffect(() => {
        if (isLoadingCategories || categories.length === 0) return;
        const existingNames = categories.map(c => c.name.toLowerCase());
        const missing = MAIN_CATEGORIES.filter(name => !existingNames.includes(name.toLowerCase()));
        
        if (missing.length > 0) {
            missing.forEach(name => {
                createCategory({ name, color: "#444444" });
            });
        }
    }, [categories, isLoadingCategories, createCategory]);

    const [isUploading, setIsUploading] = useState(false);
    const [showAdditionalFees, setShowAdditionalFees] = useState(false);

    const [openCategory, setOpenCategory] = useState(false);
    const [categorySearch, setCategorySearch] = useState("");
    const [openDRESubcategory, setOpenDRESubcategory] = useState(false);
    const [dreSubcategorySearch, setDRESubcategorySearch] = useState("");
    const [isOthersOpen, setIsOthersOpen] = useState(false);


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
            payment_method: "transferencia",
            payment_pix_key: "",
            payment_bank: "",
            payment_agency: "",
            payment_account: "",
            barcode: "",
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
            payment_method: "transferencia",
            payment_pix_key: "",
            payment_bank: "",
            payment_agency: "",
            payment_account: "",
            barcode: "",
            observation: "",
            is_recurrent: false,
            recurrence_count: "1",
            recurrence_period: "monthly",
            attachments: [],
        });
    };

    useEffect(() => {
        if (open) {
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
                    payment_method: editPosting.payment_method ?? "transferencia",
                    payment_pix_key: editPosting.payment_pix_key ?? "",
                    payment_bank: editPosting.payment_bank ?? "",
                    payment_agency: editPosting.payment_agency ?? "",
                    payment_account: editPosting.payment_account ?? "",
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
                    payment_method: data.payment_method || null,
                    payment_pix_key: data.payment_pix_key || null,
                    payment_bank: data.payment_bank || null,
                    payment_agency: data.payment_agency || null,
                    payment_account: data.payment_account || null,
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
                    payment_method: data.payment_method || undefined,
                    payment_pix_key: data.payment_pix_key || undefined,
                    payment_bank: data.payment_bank || undefined,
                    payment_agency: data.payment_agency || undefined,
                    payment_account: data.payment_account || undefined,
                    barcode: data.barcode || undefined,
                    observation: data.observation || undefined,
                    recurrence: data.is_recurrent ? {
                        count: parseInt(data.recurrence_count || "1"),
                        period: data.recurrence_period,
                    } : undefined,
                    attachments: data.attachments || []
                };
                await createPosting(payload);
                toast.success("Lançamento criado com sucesso!");
                onOpenChange(false);
            }
        } catch (error) {
            toast.error(isEditMode ? "Erro ao atualizar" : "Erro ao criar");
            console.error(error);
        }
    };

    const handleAmountChange = (val: string, onChange: (value: string) => void) => {
        let value = val.replace(/\D/g, "");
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



    const handleCopyWhatsApp = () => {
        const amountFormatted = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(parseFormattedAmount(values.amount));
        
        const dateFormatted = values.due_date ? format(new Date(values.due_date + "T00:00:00"), "dd/MM/yyyy") : "-";
        const categoryName = categories.find(c => c.id === values.category_id)?.name || "-";
        
        const method = values.payment_method || "transferencia";
        const tpl = method === "transferencia" 
            ? whatsappTemplateConfigTransferencia?.value || "*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nBanco: {{bank}}\nAgência: {{agency}}\nConta: {{account}}\n\n~{{observation}}~"
            : method === "pix"
            ? whatsappTemplateConfigPix?.value || "*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nChave PIX: {{pix_key}}\n\n~{{observation}}~"
            : whatsappTemplateConfigBoleto?.value || "*{{title}}*\nVencimento: *{{due_date}}*\n\n> {{observation}}\n\nValor: *{{amount}}*\n{{barcode}}";
        
        const message = tpl
            .replace(/\{\{title\}\}/g, values.title || "Novo Lançamento")
            .replace(/\{\{amount\}\}/g, amountFormatted)
            .replace(/\{\{due_date\}\}/g, dateFormatted)
            .replace(/\{\{beneficiary\}\}/g, values.beneficiary || "-")
            .replace(/\{\{category\}\}/g, categoryName)
            .replace(/\{\{barcode\}\}/g, values.barcode || "-")
            .replace(/\{\{pix_key\}\}/g, values.payment_pix_key || "-")
            .replace(/\{\{bank\}\}/g, values.payment_bank || "-")
            .replace(/\{\{agency\}\}/g, values.payment_agency || "-")
            .replace(/\{\{account\}\}/g, values.payment_account || "-")
            .replace(/\{\{observation\}\}/g, values.observation || "-");
        
        navigator.clipboard.writeText(message);
        toast.success("Mensagem copiada para o WhatsApp!");
    };

    const values = form.getValues();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl bg-white dark:bg-[#222222] text-gray-700 dark:text-gray-200 p-6 md:p-8 border border-gray-200 dark:border-[#333] rounded-xl shadow-2xl overflow-y-auto max-h-[90vh] flex flex-col gap-6 focus:outline-none">
                <div className="text-center">
                    <DialogTitle className="font-headline-lg text-2xl text-black dark:text-white font-bold tracking-tight">
                        {isEditMode ? "Editar Lançamento" : "Lançamento"}
                    </DialogTitle>
                </div>
                
                <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                    <div className="space-y-3">

                            {/* SECTION: Descrição */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1">
                                    <label className="text-xs text-gray-600 dark:text-gray-300">Titulo</label>
                                    <Controller
                                        name="title"
                                        control={form.control}
                                        render={({ field, fieldState: { error } }) => (
                                            <div className="relative flex flex-col">
                                                <div className="relative">
                                                    <input {...field}  type="text" placeholder="Ex: Conta de Luz" className={cn("bg-transparent border rounded-md px-3 py-1 text-sm text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-0 transition-colors w-full h-8 dark:[color-scheme:dark]", error ? "border-red-600 dark:border-red-500 pr-8 rounded-b-none" : "border-gray-300 dark:border-[#444] focus:border-gray-400 hover:border-gray-400")} />
                                                    {error && <XCircle className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-[#c81e1e] dark:text-red-500" />}
                                                </div>
                                                {error && <div className="bg-[#fde8e8] dark:bg-red-900/20 text-[#c81e1e] dark:text-red-400 text-xs px-3 py-1 rounded-b-md">{error.message}</div>}
                                            </div>
                                        )}
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-xs text-gray-600 dark:text-gray-300">Valor</label>
                                    <Controller
                                        name="amount"
                                        control={form.control}
                                        render={({ field, fieldState: { error } }) => (
                                            <div className="relative flex flex-col">
                                                <div className="relative">
                                                    <input {...field} onChange={(e) => handleAmountChange(e.target.value, field.onChange)} type="tel" placeholder="R$ 1000,00" className={cn("bg-transparent border rounded-md px-3 py-1 text-sm text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-0 transition-colors w-full h-8 dark:[color-scheme:dark]", error ? "border-red-600 dark:border-red-500 pr-8 rounded-b-none" : "border-gray-300 dark:border-[#444] focus:border-gray-400 hover:border-gray-400")} />
                                                    {error && <XCircle className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-[#c81e1e] dark:text-red-500" />}
                                                </div>
                                                {error && <div className="bg-[#fde8e8] dark:bg-red-900/20 text-[#c81e1e] dark:text-red-400 text-xs px-3 py-1 rounded-b-md">{error.message}</div>}
                                            </div>
                                        )}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2 md:col-span-1">
                                    <div className="flex flex-col gap-1">
                                        <label className="text-xs text-gray-600 dark:text-gray-300">Vencimento</label>
                                        <Controller
                                        name="due_date"
                                        control={form.control}
                                        render={({ field, fieldState: { error } }) => (
                                            <div className="relative flex flex-col">
                                                <div className="relative">
                                                    <input {...field}  type="date" placeholder="" className={cn("bg-transparent border rounded-md px-3 py-1 text-sm text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-0 transition-colors w-full h-8 dark:[color-scheme:dark]", error ? "border-red-600 dark:border-red-500 pr-8 rounded-b-none" : "border-gray-300 dark:border-[#444] focus:border-gray-400 hover:border-gray-400")} />
                                                    {error && <XCircle className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-[#c81e1e] dark:text-red-500" />}
                                                </div>
                                                {error && <div className="bg-[#fde8e8] dark:bg-red-900/20 text-[#c81e1e] dark:text-red-400 text-xs px-3 py-1 rounded-b-md">{error.message}</div>}
                                            </div>
                                        )}
                                    />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <label className="text-xs text-gray-600 dark:text-gray-300">Competência</label>
                                        <Controller
                                            name="competence_date"
                                            control={form.control}
                                            render={({ field }) => (
                                                <input {...field} value={field.value || ""} type="month" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-3 py-1 text-sm text-gray-400 dark:text-gray-500 dark:text-gray-400 hover:border-gray-400 hover:text-black dark:text-white transition-colors focus:outline-none focus:ring-0 w-full h-8 dark:[color-scheme:dark]" />
                                            )}
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between h-8 mt-[18px]">
                                        <label className="flex items-center gap-3 cursor-pointer group">
                                            <Controller
                                                name="is_recurrent"
                                                control={form.control}
                                                render={({ field }) => (
                                                    <input 
                                                        type="checkbox" 
                                                        className="form-checkbox text-gray-400 dark:text-gray-500 dark:text-gray-400 bg-transparent border-gray-400 dark:border-[#555] rounded focus:ring-0 focus:ring-offset-0" 
                                                        checked={field.value} 
                                                        onChange={(e) => field.onChange(e.target.checked)} 
                                                    />
                                                )}
                                            />
                                            <span className="text-xs text-gray-600 dark:text-gray-300 group-hover:text-black dark:text-white transition-colors">Recorrência</span>
                                        </label>

                                        {form.watch("is_recurrent") && (
                                            <div className="flex items-center gap-2">
                                                <Controller
                                                    name="recurrence_period"
                                                    control={form.control}
                                                    render={({ field }) => (
                                                        <select 
                                                            {...field} 
                                                            className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-2 py-1 text-xs text-black dark:text-white focus:border-gray-400 focus:ring-0 transition-colors h-8 dark:[color-scheme:dark]"
                                                        >
                                                            <option value="weekly">Semanal</option>
                                                            <option value="monthly">Mensal</option>
                                                            <option value="yearly">Anual</option>
                                                        </select>
                                                    )}
                                                />
                                                <Controller
                                                    name="recurrence_count"
                                                    control={form.control}
                                                    render={({ field }) => (
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-xs text-gray-400 dark:text-gray-500 dark:text-gray-400">Vezes:</span>
                                                            <input 
                                                                {...field} 
                                                                type="number" 
                                                                min="1"
                                                                className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-2 py-1 text-xs text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors w-16 h-8 dark:[color-scheme:dark]" 
                                                            />
                                                        </div>
                                                    )}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* SECTION: Categoria DRE */}
                            <div className="flex flex-col gap-2">
                                <label className="text-xs text-gray-600 dark:text-gray-300">Categoria do DRE</label>
                                <div className="columns-2 sm:columns-3 gap-x-4">
                                    <Controller
                                        name="dre_subcategory"
                                        control={form.control}
                                        render={({ field }) => (
                                            <>
                                                {dreGroups.flatMap(g => g.items).sort((a, b) => a.label.localeCompare(b.label)).map((item) => (
                                                    <div key={item.code} className="break-inside-avoid mb-2">
                                                        <label className="flex items-center gap-2 cursor-pointer group">
                                                            <input 
                                                                type="radio" 
                                                                name="dre_subcategory" 
                                                                value={item.code} 
                                                                checked={field.value === item.code}
                                                                onChange={() => field.onChange(item.code)}
                                                                className="form-radio h-3.5 w-3.5 text-gray-600 dark:text-gray-400 bg-transparent border-gray-400 dark:border-[#555] focus:ring-0 focus:ring-offset-0 dark:[color-scheme:dark]" 
                                                            />
                                                            <span className="text-xs text-gray-600 dark:text-gray-300 group-hover:text-black dark:text-white transition-colors">{item.label}</span>
                                                        </label>
                                                    </div>
                                                ))}
                                            </>
                                        )}
                                    />
                                </div>
                            </div>

                            {/* SECTION: Categorias / Tags (Popover) */}
                            <div className="flex flex-col gap-2 relative">
                                <label className="text-xs text-gray-600 dark:text-gray-300">Categoria</label>
                                <div className="flex flex-wrap gap-2">
                                    <Controller
                                        name="category_id"
                                        control={form.control}
                                        render={({ field }) => {
                                            const mainCategoryNamesLower = MAIN_CATEGORIES.map(n => n.toLowerCase());
                                            const visibleCategories = categories
                                                .filter(c => mainCategoryNamesLower.includes(c.name.toLowerCase()))
                                                .sort((a, b) => a.name.localeCompare(b.name));
                                            const isSelectedOthers = field.value && !visibleCategories.find(c => c.id === field.value);
                                            
                                            return (
                                            <>
                                                {visibleCategories.map(cat => (
                                                    <label key={cat.id} className="cursor-pointer">
                                                        <input 
                                                            type="radio" 
                                                            name="category_id" 
                                                            value={cat.id} 
                                                            checked={field.value === cat.id} 
                                                            onChange={() => field.onChange(cat.id)}
                                                            className="peer sr-only" 
                                                        />
                                                        <span className="inline-block text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-[#2a2a2a] peer-checked:bg-blue-100 peer-checked:text-blue-700 dark:peer-checked:bg-white dark:peer-checked:text-black transition-colors hover:bg-gray-200 dark:hover:bg-[#333] rounded-md px-2 py-1 text-[11px] font-medium">
                                                            {cat.name}
                                                        </span>
                                                    </label>
                                                ))}

                                                <Popover open={openCategory} onOpenChange={setOpenCategory}>
                                                    <PopoverTrigger asChild>
                                                        <button 
                                                            type="button" 
                                                            className={cn(
                                                                "inline-flex items-center gap-1 transition-colors hover:bg-gray-200 dark:hover:bg-[#333] rounded-md px-2 py-1 text-[11px] font-medium",
                                                                isSelectedOthers ? "bg-blue-100 text-blue-700 dark:bg-white dark:text-black" : "text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-[#2a2a2a]"
                                                            )}
                                                        >
                                                            {isSelectedOthers ? selectedCategoryName : "Outros"}
                                                            <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                                        </button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-[300px] p-0 bg-gray-50 dark:bg-[#2a2a2a] border-gray-300 dark:border-[#444] text-gray-600 dark:text-gray-300" align="start">
                                                        <Command className="bg-gray-50 dark:bg-[#2a2a2a]">
                                                            <CommandInput placeholder="Buscar categoria..." value={categorySearch} onValueChange={setCategorySearch} className="text-gray-700 dark:text-gray-200" />
                                                            <CommandList>
                                                                <CommandEmpty className="py-2 px-2 text-sm text-center text-gray-400 dark:text-gray-500">Nenhuma categoria encontrada.</CommandEmpty>
                                                                <CommandGroup>
                                                                    {categories.map((cat) => (
                                                                        <CommandItem
                                                                            key={cat.id}
                                                                            value={cat.name}
                                                                            className="hover:bg-[#333] hover:text-black dark:text-white data-[selected=true]:bg-[#333] data-[selected=true]:text-black dark:text-white text-gray-600 dark:text-gray-300"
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
                                            </>
                                            )
                                        }}
                                    />
                                </div>
                            </div>
                            {/* Dropdowns (Payment Methods & Bank details dummy) */}
                            <div className="flex flex-col gap-6">
                                <Controller
                                    name="payment_method"
                                    control={form.control}
                                    render={({ field }) => (
                                        <Tabs defaultValue="transferencia" value={field.value || "transferencia"} onValueChange={(value) => field.onChange(value)} className="w-full flex flex-col gap-3">
                                            <div className="flex items-center gap-4 border-b border-gray-200 dark:border-[#333] w-full mb-0 pb-0">
                                                <label className="text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap mb-0 mt-1">Forma de Pagamento:</label>
                                                <TabsList variant="line" className="flex gap-2 justify-start bg-transparent p-0 h-auto rounded-none flex-1">
                                                <TabsTrigger value="transferencia" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-black dark:data-[state=active]:text-white text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 bg-transparent rounded-none border-b-2 border-transparent dark:data-[state=active]:border-b-white px-2 py-1.5 text-xs font-medium transition-all">
                                                    Transferência
                                                </TabsTrigger>
                                                <TabsTrigger value="pix" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-black dark:data-[state=active]:text-white text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 bg-transparent rounded-none border-b-2 border-transparent dark:data-[state=active]:border-b-white px-2 py-1.5 text-xs font-medium transition-all">
                                                    PIX
                                                </TabsTrigger>
                                                <TabsTrigger value="boleto" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-black dark:data-[state=active]:text-white text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 bg-transparent rounded-none border-b-2 border-transparent dark:data-[state=active]:border-b-white px-2 py-1.5 text-xs font-medium transition-all">
                                                    Boleto
                                                </TabsTrigger>
                                            </TabsList>
                                            </div>
                                            
                                            <TabsContent value="transferencia" className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-4 outline-none">
                                                <div className="flex flex-col gap-2">
                                                    <Controller
                                                        name="beneficiary"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input {...field} type="text" placeholder="Beneficiário" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8" />
                                                        )}
                                                    />
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Controller
                                                        name="payment_bank"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input {...field} value={field.value || ""} type="text" placeholder="Banco" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8" />
                                                        )}
                                                    />
                                                </div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div className="flex flex-col gap-2">
                                                        <Controller
                                                            name="payment_agency"
                                                            control={form.control}
                                                            render={({ field }) => (
                                                                <input {...field} value={field.value || ""} type="text" placeholder="Agência" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8 w-full" />
                                                            )}
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-2">
                                                        <Controller
                                                            name="payment_account"
                                                            control={form.control}
                                                            render={({ field }) => (
                                                                <input {...field} value={field.value || ""} type="text" placeholder="Conta" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8 w-full" />
                                                            )}
                                                        />
                                                    </div>
                                                </div>
                                            </TabsContent>

                                            <TabsContent value="pix" className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-4 outline-none">
                                                <div className="flex flex-col gap-2">
                                                    <Controller
                                                        name="beneficiary"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input {...field} type="text" placeholder="Beneficiário" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8" />
                                                        )}
                                                    />
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Controller
                                                        name="payment_pix_key"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input {...field} value={field.value || ""} type="text" placeholder="Chave PIX" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8" />
                                                        )}
                                                    />
                                                </div>
                                            </TabsContent>

                                            <TabsContent value="boleto" className="mt-2 grid grid-cols-1 gap-4 outline-none">
                                                <div className="flex flex-col gap-2">
                                                    <Controller
                                                        name="barcode"
                                                        control={form.control}
                                                        render={({ field }) => (
                                                            <input {...field} value={field.value || ""} type="text" placeholder="Código de Barras" className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-1.5 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors h-8" />
                                                        )}
                                                    />
                                                </div>
                                            </TabsContent>
                                        </Tabs>
                                    )}
                                />
                            </div>

                            {/* Textarea */}
                            <div className="flex flex-col gap-1.5">
                                <label className="text-sm text-gray-600 dark:text-gray-300">Observações</label>
                                <textarea 
                                    rows={4} 
                                    placeholder="Detalhes adicionais sobre o lançamento" 
                                    className="bg-transparent border border-gray-300 dark:border-[#444] rounded-md px-4 py-3 text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-gray-400 focus:ring-0 transition-colors resize-y"
                                    {...form.register("observation")}
                                ></textarea>
                            </div>



                            {/* Submit Button */}
                            <div className="flex flex-col gap-3 mt-4">
                                <Button 
                                    onClick={form.handleSubmit(onSubmit)} 
                                    disabled={isPending} 
                                    className="w-full bg-black text-white dark:bg-white dark:text-black font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white focus:ring-offset-2 dark:focus:ring-offset-[#222] py-1.5 text-sm"
                                >
                                    {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                    {isEditMode ? "Salvar Alterações" : "Enviar"}
                                </Button>
                            </div>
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
            <span className="text-xs font-medium text-gray-400 dark:text-gray-500 dark:text-gray-400 dark:text-gray-500 dark:text-gray-400 mb-0.5 md:mb-0 transition-colors uppercase tracking-wider">{label}</span>
            <div className={cn(
                "md:col-span-2 text-sm font-semibold text-gray-900 dark:text-black dark:text-white",
                isHighlight && "text-sm font-bold text-[#1e2952] dark:text-blue-400"
            )}>
                {value}
            </div>
        </div>
    );
}

