import {
    Sheet,
    SheetContent,
    SheetTitle,
} from "@/components/ui/sheet";
import { FinancialPosting } from "@/types/finance";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn, downloadFile } from "@/lib/utils";
import {
    CheckCircle2,
    Copy,
    FileText,
    FileDown,
    Calendar,
    Tag,
    Info,
    Barcode,
    Trash2,
    Edit3,
    AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
    useUpdatePosting,
    useDeletePosting
} from "@/hooks/use-finance";
import { useState } from "react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { CreatePostingSheet } from "./CreatePostingSheet";

interface PostingDetailModalProps {
    posting: FinancialPosting | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function PostingDetailModal({
    posting,
    open,
    onOpenChange,
}: PostingDetailModalProps) {
    const { mutateAsync: updatePosting, isPending: isUpdating } = useUpdatePosting();
    const { mutateAsync: deletePosting, isPending: isDeleting } = useDeletePosting();
    const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);

    if (!posting) return null;

    const copyBarcode = () => {
        if (posting.barcode) {
            navigator.clipboard.writeText(posting.barcode);
            toast.success("Código de barras copiado!");
        }
    };

    const handleToggleStatus = async () => {
        try {
            const newStatus = posting.status === "paid" ? "pending" : "paid";
            const paymentDate = newStatus === "paid" ? format(new Date(), "yyyy-MM-dd") : null;

            await updatePosting({
                id: posting.id,
                data: { status: newStatus, payment_date: paymentDate }
            });
            toast.success(`Lançamento marcado como ${newStatus === "paid" ? "pago" : "pendente"}!`);
        } catch (error) {
            toast.error("Erro ao atualizar status");
        }
    };

    const handleDelete = async () => {
        setIsConfirmDeleteOpen(true);
    };

    const executeDelete = async () => {
        try {
            await deletePosting(posting.id);
            toast.success("Lançamento excluído com sucesso!");
            onOpenChange(false);
        } catch (error) {
            toast.error("Erro ao excluir lançamento");
        }
    };

    const handleEditOpen = () => {
        onOpenChange(false);
        // Pequeno delay para a animação de fechar não colidir com a de abrir
        setTimeout(() => setIsEditOpen(true), 150);
    };

    const PRIMARY_COLOR = "#13ec5b";

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className="w-full max-w-sm bg-white dark:bg-[#102216] shadow-2xl p-0 border-none flex flex-col focus:ring-0 outline-none"
            >
                {/* Header Section - Only Shadcn Close Button */}
                <div className="px-6 pt-10 pb-4 flex items-start justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <SheetTitle className="text-xl font-bold text-gray-900 dark:text-white">
                                Detalhes do Lançamento
                            </SheetTitle>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            #{posting.id} • Criado em {format(new Date(posting.created_at || new Date()), "dd MMM yyyy", { locale: ptBR })}
                        </p>
                    </div>
                </div>

                {/* Status Indicator Bar */}
                <div className="px-6 py-2 bg-gray-50 dark:bg-gray-900/50 border-y border-gray-100 dark:border-gray-800 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Status Atual</span>
                    <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border"
                        style={{
                            backgroundColor: posting.status === 'paid' ? `${PRIMARY_COLOR}22` : '#fee2e2',
                            color: posting.status === 'paid' ? '#15803d' : '#ef4444',
                            borderColor: posting.status === 'paid' ? `${PRIMARY_COLOR}44` : '#fecaca'
                        }}
                    >
                        {posting.status === "paid" ? "Pago" : posting.status === "overdue" ? "Atrasado" : "Pendente"}
                    </span>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar">
                    {/* Section: Descrição */}
                    <section>
                        <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                            Descrição
                        </h2>
                        <div className="grid grid-cols-2 gap-y-4 gap-x-4">
                            <div className="col-span-2">
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Título</label>
                                <p className="text-sm font-bold text-gray-900 dark:text-white">{posting.title}</p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Categoria</label>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{posting.category_name ?? "—"}</p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Vencimento</label>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">
                                    {format(new Date(posting.due_date + "T00:00:00"), "dd MMM yyyy", { locale: ptBR })}
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Section: Dados de Pagamento */}
                    <section className="bg-[#f6f8f6] dark:bg-gray-800/20 p-5 rounded-2xl border border-gray-100 dark:border-gray-800">
                        <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                            Financeiro
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Favorecido</label>
                                <p className="text-sm font-bold text-gray-900 dark:text-white">{posting.beneficiary}</p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Código / Pix</label>
                                <div className="flex items-center justify-between bg-white dark:bg-gray-900 p-2 rounded-lg border border-gray-200 dark:border-gray-800">
                                    <p className="text-xs font-mono text-gray-600 dark:text-gray-400 truncate max-w-[200px]">
                                        {posting.barcode || "Não informado"}
                                    </p>
                                    {posting.barcode && (
                                        <Copy
                                            size={14}
                                            className="text-gray-400 cursor-pointer hover:text-[#13ec5b] transition-colors"
                                            onClick={copyBarcode}
                                        />
                                    )}
                                </div>
                            </div>
                            {((posting.fines ?? 0) > 0 || (posting.interest ?? 0) > 0) && (
                                <div className="space-y-2 pt-4 border-t border-gray-200 dark:border-gray-700">
                                    <div className="flex justify-between items-center">
                                        <label className="text-xs text-gray-500 dark:text-gray-400">Valor Base</label>
                                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(posting.amount))}
                                        </p>
                                    </div>
                                    {(posting.fines ?? 0) > 0 && (
                                        <div className="flex justify-between items-center">
                                            <label className="text-xs text-gray-500 dark:text-gray-400">Multa</label>
                                            <p className="text-sm font-medium text-red-500 dark:text-red-400">
                                                + {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(posting.fines || 0))}
                                            </p>
                                        </div>
                                    )}
                                    {(posting.interest ?? 0) > 0 && (
                                        <div className="flex justify-between items-center">
                                            <label className="text-xs text-gray-500 dark:text-gray-400">Juros</label>
                                            <p className="text-sm font-medium text-red-500 dark:text-red-400">
                                                + {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(posting.interest || 0))}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                            <div className="pt-4 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
                                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">Valor Total</label>
                                <p className="text-2xl font-black text-gray-900 dark:text-white" style={{ color: posting.status === 'paid' ? PRIMARY_COLOR : undefined }}>
                                    {new Intl.NumberFormat("pt-BR", {
                                        style: "currency",
                                        currency: "BRL",
                                    }).format(Number(posting.amount) + Number(posting.fines || 0) + Number(posting.interest || 0))}
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Section: Outros */}
                    <section>
                        <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                            Anotações & Arquivos
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Observação</label>
                                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed bg-gray-50 dark:bg-gray-900/50 p-3 rounded-lg border border-gray-100 dark:border-gray-800 italic">
                                    {posting.observation || "Sem observações."}
                                </p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-3">Anexos</label>
                                <div className="space-y-2">
                                    {posting.attachments && posting.attachments.length > 0 ? (
                                        posting.attachments.map((file, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                                                <div className="flex items-center gap-3">
                                                    <FileText size={18} className="text-red-500" />
                                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                                        {file.name}
                                                    </span>
                                                </div>
                                                <button
                                                    className="p-1.5 rounded-lg transition-colors hover:scale-110"
                                                    style={{ backgroundColor: `${PRIMARY_COLOR}1A`, color: '#15803d' }}
                                                    onClick={() => downloadFile(file.url, file.name)}
                                                >
                                                    <FileDown size={20} />
                                                </button>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-100 dark:border-gray-800 rounded-xl">
                                            <p className="text-[10px] text-gray-400 font-medium uppercase tracking-widest">Nenhum anexo</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>
                </div>

                {/* Footer Section - Actions */}
                <div className="p-6 border-t border-gray-100 dark:border-gray-800 bg-white/80 dark:bg-[#102216]/80 backdrop-blur-md">
                    <div className="grid grid-cols-2 gap-3 mb-3">
                        <Button
                            variant="outline"
                            className="h-11 rounded-xl font-bold text-xs border-gray-200 dark:border-gray-800 hover:bg-gray-50 active:scale-95 transition-all"
                            onClick={handleEditOpen}
                        >
                            <Edit3 size={14} className="mr-2" /> Editar
                        </Button>
                        <Button
                            className="h-11 rounded-xl font-bold text-xs text-gray-900 active:scale-95 transition-all shadow-lg shadow-[#13ec5b]/20"
                            style={{ backgroundColor: PRIMARY_COLOR }}
                            onClick={handleToggleStatus}
                            disabled={isUpdating}
                        >
                            <CheckCircle2 size={14} className="mr-2" />
                            {posting.status === "paid" ? "Pendente" : "Pagar"}
                        </Button>
                    </div>
                    <Button
                        variant="ghost"
                        className="w-full h-11 rounded-xl font-bold text-xs text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all"
                        onClick={handleDelete}
                        disabled={isDeleting}
                    >
                        <Trash2 size={14} className="mr-2" /> Excluir Lançamento
                    </Button>
                </div>
            </SheetContent>

            <ConfirmDialog
                isOpen={isConfirmDeleteOpen}
                onClose={() => setIsConfirmDeleteOpen(false)}
                onConfirm={executeDelete}
                title="Excluir Lançamento"
                description={`Tem certeza que deseja remover o lançamento "${posting.title}"? Esta ação não pode ser desfeita.`}
            />

            <CreatePostingSheet
                open={isEditOpen}
                onOpenChange={setIsEditOpen}
                editPosting={posting}
            />
        </Sheet>
    );
}
