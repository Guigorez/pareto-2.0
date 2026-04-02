import {
    Sheet,
    SheetContent,
    SheetTitle,
} from "@/components/ui/sheet";
import { FinancialPosting, PostingCreate, PostingUpdate, PostingType, Attachment, DRESubcategory } from "@/types/finance";
import api from "@/services/api";
import { format, startOfMonth, subMonths } from "date-fns";
import {
    X,
    Plus,
    QrCode,
    CloudUpload,
    Check,
    FileText,
    Trash2,
    Loader2,
    ChevronsUpDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCreatePosting, useUpdatePosting, useCategories, useDRESubcategories } from "@/hooks/use-finance";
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
    due_date: z.string().min(1, "Data de vencimento é obrigatória"),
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

// Converte número para string no formato brasileiro: 1234.56 -> "1.234,56"
function numberToFormString(value: number | undefined | null): string {
    if (value == null || value === 0) return "";
    const fixed = Number(value).toFixed(2);
    const [intPart, decPart] = fixed.split(".");
    const intFormatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${intFormatted},${decPart}`;
}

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

    const [selectedType, setSelectedType] = useState<"payable" | "receivable">("payable");
    const [isUploading, setIsUploading] = useState(false);
    const [showAdditionalFees, setShowAdditionalFees] = useState(false);

    // Combobox state
    const [openCategory, setOpenCategory] = useState(false);
    const [categorySearch, setCategorySearch] = useState("");

    const form = useForm<CreatePostingForm>({
        resolver: zodResolver(createPostingSchema),
        defaultValues: {
            type: "payable",
            title: "",
            category_id: null,
            dre_subcategory: null,
            competence_date: defaultCompetenceDate(),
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

    // Quando abre no modo edição, popula o form com os dados do posting
    useEffect(() => {
        if (open && editPosting) {
            const type = editPosting.type as "payable" | "receivable";
            setSelectedType(type);
            const hasFees = (editPosting.fines ?? 0) > 0 || (editPosting.interest ?? 0) > 0;
            setShowAdditionalFees(hasFees);

            form.reset({
                type,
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
        } else if (open && !editPosting) {
            // Reset ao abrir no modo criação
            setSelectedType("payable");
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
        }
    }, [open, editPosting]);

    const attachments = form.watch("attachments");

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // 5MB limit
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
            // Reset input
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
            const cleanAmount = data.amount.replace(/\./g, "").replace(",", ".");
            const amountFloat = parseFloat(cleanAmount);

            const cleanFines = data.fines ? data.fines.replace(/\./g, "").replace(",", ".") : "0";
            const finesFloat = parseFloat(cleanFines) || 0;

            const cleanInterest = data.interest ? data.interest.replace(/\./g, "").replace(",", ".") : "0";
            const interestFloat = parseFloat(cleanInterest) || 0;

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
                toast.success("Lançamento criado com sucesso!");
            }

            form.reset();
            onOpenChange(false);
        } catch (error) {
            toast.error(isEditMode ? "Erro ao atualizar lançamento" : "Erro ao criar lançamento");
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

    // Derive display name for the selected category
    const selectedCategoryId = form.watch("category_id");
    const selectedCategoryName = categories.find(c => c.id === selectedCategoryId)?.name ?? null;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className="w-full max-w-sm bg-white dark:bg-[#102216] shadow-2xl p-0 border-none flex flex-col focus:ring-0 outline-none overflow-hidden"
            >
                {/* Header */}
                <div className="px-6 pt-10 pb-4 flex items-center justify-between shrink-0">
                    <SheetTitle className="text-xl font-bold text-gray-900 dark:text-white">
                        {isEditMode ? "Editar Lançamento" : "Novo Lançamento"}
                    </SheetTitle>
                    <button
                        onClick={() => onOpenChange(false)}
                        className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                    >
                        <X size={20} className="text-gray-500 dark:text-gray-400" />
                    </button>
                </div>

                {/* Form Content */}
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex-1 flex flex-col min-h-0">
                    <div className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar">
                        <div className="flex items-center justify-between mb-4 px-1">
                            <span className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-widest bg-red-50 dark:bg-red-400/10 px-2 py-1 rounded">Saída / Despesa</span>
                        </div>
                        {/* Section: Descrição */}
                        <section>
                            <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">Descrição</h2>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Título</label>
                                    <input
                                        className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3"
                                        placeholder="Ex: Conta de Luz"
                                        type="text"
                                        {...form.register("title")}
                                    />
                                    {form.formState.errors.title && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.title.message}</p>}
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Categoria</label>
                                        <Controller
                                            name="category_id"
                                            control={form.control}
                                            render={({ field }) => (
                                                <Popover open={openCategory} onOpenChange={setOpenCategory}>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            aria-expanded={openCategory}
                                                            className={cn(
                                                                "w-full justify-between rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white font-normal hover:bg-transparent h-[42px] px-3",
                                                                !selectedCategoryName && "text-muted-foreground"
                                                            )}
                                                            disabled={isLoadingCategories}
                                                        >
                                                            {selectedCategoryName || "Selecione"}
                                                            {isLoadingCategories ? (
                                                                <Loader2 className="ml-2 h-4 w-4 shrink-0 opacity-50 animate-spin" />
                                                            ) : (
                                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                            )}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-[300px] p-0" align="start">
                                                        <Command>
                                                            <CommandInput
                                                                placeholder="Buscar categoria..."
                                                                value={categorySearch}
                                                                onValueChange={setCategorySearch}
                                                            />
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
                                                                                <Check
                                                                                    className={cn(
                                                                                        "h-4 w-4",
                                                                                        cat.id === field.value ? "opacity-100" : "opacity-0"
                                                                                    )}
                                                                                />
                                                                                <div
                                                                                    className="w-2 h-2 rounded-full shrink-0"
                                                                                    style={{ backgroundColor: cat.color }}
                                                                                />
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
                                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Vencimento</label>
                                        <input
                                            className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3"
                                            type="date"
                                            {...form.register("due_date")}
                                        />
                                        {form.formState.errors.due_date && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.due_date.message}</p>}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Competencia (mes/ano)</label>
                                    <input
                                        className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3"
                                        type="month"
                                        {...form.register("competence_date")}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Subcategoria DRE</label>
                                    <Controller
                                        name="dre_subcategory"
                                        control={form.control}
                                        render={({ field }) => (
                                            <select
                                                className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3 outline-none"
                                                value={field.value ?? ""}
                                                onChange={(e) => field.onChange(e.target.value || null)}
                                            >
                                                <option value="">Não classificado</option>
                                                {dreSubcategories.map((item) => (
                                                    <option key={item.code} value={item.code}>{item.label}</option>
                                                ))}
                                                <option value="impostos_real">Impostos (Real Pago)</option>
                                            </select>
                                        )}
                                    />
                                </div>
                            </div>
                        </section>

                        {/* Section: Dados de Pagamento */}
                        <section className="bg-[#f6f8f6] dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-800">
                            <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">Dados de Pagamento</h2>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Código de Barras ou Pix</label>
                                    <div className="relative">
                                        <input
                                            className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3 pr-10 font-mono"
                                            placeholder="0000.0000.0000.0000"
                                            type="text"
                                            {...form.register("barcode")}
                                        />
                                        <button type="button" className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-[#13ec5b] transition-colors">
                                            <QrCode size={18} />
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Favorecido</label>
                                    <input
                                        className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3"
                                        placeholder="Nome da empresa ou pessoa"
                                        type="text"
                                        {...form.register("beneficiary")}
                                    />
                                    {form.formState.errors.beneficiary && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.beneficiary.message}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Valor</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                            <span className="text-gray-500 text-sm">R$</span>
                                        </div>
                                        <Controller
                                            name="amount"
                                            control={form.control}
                                            render={({ field }) => (
                                                <input
                                                    className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 pl-9 pr-3 font-semibold text-gray-900 dark:text-white"
                                                    placeholder="0,00"
                                                    type="text"
                                                    value={field.value}
                                                    onChange={(e) => handleAmountChange(e, field.onChange)}
                                                />
                                            )}
                                        />
                                    </div>
                                    {form.formState.errors.amount && <p className="text-[10px] text-red-500 mt-1">{form.formState.errors.amount.message}</p>}
                                </div>

                                {!showAdditionalFees ? (
                                    <button
                                        type="button"
                                        onClick={() => setShowAdditionalFees(true)}
                                        className="text-xs text-[#13ec5b] hover:underline font-medium flex items-center gap-1"
                                    >
                                        <Plus size={12} /> Adicionar Multa e Juros
                                    </button>
                                ) : (
                                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Multa</label>
                                            <div className="relative">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                    <span className="text-gray-500 text-sm">R$</span>
                                                </div>
                                                <Controller
                                                    name="fines"
                                                    control={form.control}
                                                    render={({ field }) => (
                                                        <input
                                                            className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 pl-9 pr-3 text-gray-900 dark:text-white"
                                                            placeholder="0,00"
                                                            type="text"
                                                            value={field.value}
                                                            onChange={(e) => handleAmountChange(e, field.onChange)}
                                                        />
                                                    )}
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Juros</label>
                                            <div className="relative">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                    <span className="text-gray-500 text-sm">R$</span>
                                                </div>
                                                <Controller
                                                    name="interest"
                                                    control={form.control}
                                                    render={({ field }) => (
                                                        <input
                                                            className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 pl-9 pr-3 text-gray-900 dark:text-white"
                                                            placeholder="0,00"
                                                            type="text"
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
                        </section>

                        {/* Section: Outros */}
                        <section>
                            <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">Outros</h2>
                            <div className="space-y-6">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Observações</label>
                                    <textarea
                                        className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3 resize-none"
                                        placeholder="Detalhes adicionais sobre o lançamento..."
                                        rows={3}
                                        {...form.register("observation")}
                                    ></textarea>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">Anexos</label>
                                    <div
                                        onClick={() => document.getElementById("file-upload")?.click()}
                                        className={cn(
                                            "border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg p-6 flex flex-col items-center justify-center text-center hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer group relative",
                                            isUploading && "opacity-50 pointer-events-none"
                                        )}
                                    >
                                        <input
                                            id="file-upload"
                                            type="file"
                                            className="hidden"
                                            accept="image/png,image/jpeg,application/pdf"
                                            onChange={handleFileUpload}
                                        />

                                        {isUploading ? (
                                            <Loader2 size={24} className="text-[#13ec5b] animate-spin mb-2" />
                                        ) : (
                                            <CloudUpload size={24} className="text-gray-400 group-hover:text-[#13ec5b] mb-2" />
                                        )}

                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                            {isUploading ? "Enviando..." : "Clique para fazer upload"}
                                        </p>
                                        <p className="text-[10px] text-gray-400 mt-1">PDF, PNG ou JPG até 5MB</p>
                                    </div>

                                    {/* Attachments List */}
                                    {attachments && attachments.length > 0 && (
                                        <div className="mt-3 space-y-2">
                                            {attachments.map((file, index) => (
                                                <div key={index} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-800">
                                                    <div className="flex items-center gap-2 overflow-hidden">
                                                        <div 
                                                            className="h-8 w-8 rounded-lg bg-white dark:bg-gray-700 flex items-center justify-center shrink-0 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                downloadFile(file.url, file.name);
                                                            }}
                                                            title="Baixar anexo"
                                                        >
                                                            <FileText size={14} className="text-[#13ec5b]" />
                                                        </div>
                                                        <span 
                                                            className="text-xs text-gray-600 dark:text-gray-300 truncate max-w-[180px] cursor-pointer hover:text-[#13ec5b] hover:underline transition-colors"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                downloadFile(file.url, file.name);
                                                            }}
                                                            title="Baixar anexo"
                                                        >
                                                            {file.name}
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeAttachment(index)}
                                                        className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-gray-400 hover:text-red-500 rounded-md transition-colors"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                {!isEditMode && (
                                <div>
                                    <div className="flex items-center gap-2 mb-4">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-medium text-gray-900 dark:text-white">Recorrência</h3>
                                            <input
                                                type="checkbox"
                                                className="rounded border-gray-300 text-[#13ec5b] focus:ring-[#13ec5b]"
                                                {...form.register("is_recurrent")}
                                            />
                                        </div>
                                        <div className="flex-grow border-t border-gray-200 dark:border-gray-700 ml-2"></div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Período</label>
                                            <select
                                                className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3 outline-none disabled:opacity-50"
                                                {...form.register("recurrence_period")}
                                                disabled={!form.watch("is_recurrent")}
                                            >
                                                <option value="monthly">Mensal</option>
                                                <option value="weekly">Semanal</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Repetições</label>
                                            <input
                                                className="w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white focus:border-[#13ec5b] focus:ring-[#13ec5b] text-sm py-2.5 px-3 disabled:opacity-50"
                                                min="1"
                                                placeholder="1x"
                                                type="number"
                                                {...form.register("recurrence_count")}
                                                disabled={!form.watch("is_recurrent")}
                                            />
                                        </div>
                                    </div>
                                </div>
                                )}
                            </div>
                        </section>
                    </div>

                    {/* Footer Actions */}
                    <div className="p-6 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-[#102216] shrink-0">
                        <button
                            type="submit"
                            disabled={isPending}
                            className="w-full py-3.5 bg-[#13ec5b] text-gray-900 rounded-xl font-bold text-sm hover:opacity-90 transition-opacity shadow-lg shadow-[#13ec5b]/20 flex items-center justify-center gap-2 group disabled:opacity-50"
                        >
                            <Check size={18} className="group-hover:scale-110 transition-transform" />
                            {isPending
                                ? (isEditMode ? "Salvando..." : "Criando...")
                                : (isEditMode ? "Salvar Alterações" : "Salvar Lançamento")
                            }
                        </button>
                    </div>
                </form>
            </SheetContent>
        </Sheet>
    );
}
