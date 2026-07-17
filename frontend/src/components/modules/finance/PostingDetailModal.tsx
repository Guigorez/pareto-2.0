"use client";

import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogHeader,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FinancialPosting } from "@/types/finance";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn, downloadFile } from "@/lib/utils";
import {
    CheckCircle2,
    Copy,
    FileText,
    FileDown,
    Trash2,
    Edit3,
    ArrowUpRight,
    Calendar,
    User,
    Tag,
    Hash,
    ChevronDown,
    X,
    Share2,
    MoreVertical,
    Download,
    UploadCloud,
    Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useUpdatePosting, useDeletePosting } from "@/hooks/use-finance";
import { useAppConfig } from "@/hooks/use-app-config";
import { useState, useRef } from "react";
import api from "@/services/api";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { CreatePostingSheet } from "./CreatePostingSheet";
import { toPng } from "html-to-image";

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
    const whatsappTemplateConfigTransferencia = useAppConfig('whatsapp_posting_template_transferencia');
    const whatsappTemplateConfigPix = useAppConfig('whatsapp_posting_template_pix');
    const whatsappTemplateConfigBoleto = useAppConfig('whatsapp_posting_template_boleto');
    const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [paymentDate, setPaymentDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
    const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
    const [paymentReceipt, setPaymentReceipt] = useState<{name: string; url: string} | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const modalRef = useRef<HTMLDivElement>(null);

    if (!posting) return null;

    const safeDateFormat = (dateStr: string | null | undefined, formatStr: string) => {
        if (!dateStr) return "-";
        try {
            let finalDateStr = dateStr;
            // Handle month-only formats (yyyy-MM)
            if (/^\d{4}-\d{2}$/.test(dateStr)) {
                finalDateStr = `${dateStr}-01`;
            }
            // Ensure time part for consistent local parsing if not ISO
            if (!finalDateStr.includes("T") && !finalDateStr.includes(":")) {
                finalDateStr = `${finalDateStr}T00:00:00`;
            }
            const d = new Date(finalDateStr);
            if (isNaN(d.getTime())) return "-";
            return format(d, formatStr, { locale: ptBR });
        } catch (e) {
            return "-";
        }
    };

    const copyBarcode = () => {
        if (posting.barcode) {
            navigator.clipboard.writeText(posting.barcode);
            toast.success("Código copiado!");
        }
    };



    const handleToggleStatus = async () => {
        if (!posting) return;
        
        if (posting.status === "paid") {
            // Already paid, back to pending
            try {
                await updatePosting({
                    id: posting.id,
                    data: { status: "pending", payment_date: null }
                });
                toast.success("Marcado como pendente!");
                onOpenChange(false);
            } catch (error) {
                toast.error("Erro ao atualizar status");
            }
        } else {
            // Pending, open the payment confirmation modal
            setPaymentDate(format(new Date(), "yyyy-MM-dd"));
            setPaymentReceipt(null);
            setIsPaymentModalOpen(true);
        }
    };

    const handleConfirmPayment = async () => {
        if (!posting) return;
        try {
            const newAttachments = paymentReceipt ? [...posting.attachments, paymentReceipt] : posting.attachments;
            await updatePosting({
                id: posting.id,
                data: {
                    status: "paid",
                    payment_date: paymentDate,
                    attachments: newAttachments
                }
            });
            toast.success("Marcado como pago com sucesso!");
            setIsPaymentModalOpen(false);
            onOpenChange(false);
        } catch (error) {
            toast.error("Erro ao confirmar pagamento");
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Arquivo muito grande. Máximo de 5MB.");
            return;
        }

        try {
            setIsUploadingReceipt(true);
            const formData = new FormData();
            formData.append("file", file);

            const response = await api.post("/finance/upload", formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });

            setPaymentReceipt(response.data);
            toast.success("Comprovante anexado!");
        } catch (error) {
            console.error("Upload error:", error);
            toast.error("Erro ao enviar comprovante.");
        } finally {
            setIsUploadingReceipt(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleRemoveAttachment = async (index: number) => {
        if (!posting.attachments) return;
        try {
            const newAttachments = posting.attachments.filter((_, i) => i !== index);
            await updatePosting({
                id: posting.id,
                data: { attachments: newAttachments }
            });
            toast.success("Anexo removido!");
        } catch (error) {
            toast.error("Erro ao remover anexo");
        }
    };

    const handleDelete = async () => {
        setIsConfirmDeleteOpen(true);
    };

    const executeDelete = async () => {
        try {
            await deletePosting(posting.id);
            toast.success("Lançamento excluído!");
            onOpenChange(false);
        } catch (error) {
            toast.error("Erro ao excluir lançamento");
        }
    };

    const handleEditOpen = () => {
        onOpenChange(false);
        setTimeout(() => setIsEditOpen(true), 150);
    };

    const handleDownloadScreenshot = async () => {
        if (!modalRef.current) return;
        
        try {
            const dataUrl = await toPng(modalRef.current, {
                cacheBust: true,
                backgroundColor: "#ffffff",
                style: {
                    borderRadius: "0",
                },
            });
            
            const link = document.createElement("a");
            link.download = `comprovante-${posting.beneficiary.toLowerCase().replace(/\s+/g, "-")}-${format(new Date(), "yyyy-MM-dd")}.png`;
            link.href = dataUrl;
            link.click();
            toast.success("Comprovante gerado com sucesso!");
        } catch (err) {
            console.error("Screenshot error:", err);
            toast.error("Erro ao gerar comprovante");
        }
    };

    const handleWhatsAppShare = () => {
        if (!posting) return;

        const date = safeDateFormat(posting.due_date, "dd/MM/yyyy");
        const amount = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totalAmount);
        
        const method = posting.payment_method || "transferencia";
        const tpl = method === "transferencia" 
            ? whatsappTemplateConfigTransferencia?.value || "*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nBanco: {{bank}}\nAgência: {{agency}}\nConta: {{account}}\n\n~{{observation}}~"
            : method === "pix"
            ? whatsappTemplateConfigPix?.value || "*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nChave PIX: {{pix_key}}\n\n~{{observation}}~"
            : whatsappTemplateConfigBoleto?.value || "*{{title}}*\nVencimento: *{{due_date}}*\n\n> {{observation}}\n\nValor: *{{amount}}*\n{{barcode}}";
        
        const message = tpl
            .replace(/\{\{title\}\}/g, posting.title || "Detalhes do Lançamento")
            .replace(/\{\{amount\}\}/g, amount)
            .replace(/\{\{due_date\}\}/g, date)
            .replace(/\{\{beneficiary\}\}/g, posting.beneficiary || "-")
            .replace(/\{\{category\}\}/g, posting.category_name || "-")
            .replace(/\{\{barcode\}\}/g, posting.barcode || "-")
            .replace(/\{\{pix_key\}\}/g, posting.payment_pix_key || "-")
            .replace(/\{\{bank\}\}/g, posting.payment_bank || "-")
            .replace(/\{\{agency\}\}/g, posting.payment_agency || "-")
            .replace(/\{\{account\}\}/g, posting.payment_account || "-")
            .replace(/\{\{observation\}\}/g, posting.observation || "-");

        const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
        window.open(waUrl, "_blank");
    };

    const totalAmount = Number(posting.amount) + Number(posting.fines || 0) + Number(posting.interest || 0);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showCloseButton={false}
                className="sm:max-w-xl p-0 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-xl gap-0"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4">
                    <DialogTitle className="text-base font-semibold text-gray-900 dark:text-white">
                        Detalhes do Lançamento
                    </DialogTitle>
                    <div className="flex items-center gap-1">
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="w-8 h-8 text-gray-500 hover:text-[#25D366] dark:text-gray-400 dark:hover:text-[#25D366] transition-colors"
                            onClick={handleWhatsAppShare}
                        >
                            <svg viewBox="0 0 24 24" width={18} height={18} fill="currentColor">
                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                            </svg>
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="w-8 h-8 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                            onClick={handleDownloadScreenshot}
                        >
                            <Download size={16} />
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="w-8 h-8 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
                                    <MoreVertical size={16} />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                                <DropdownMenuItem 
                                    className="flex items-center gap-2 cursor-pointer"
                                    onClick={handleEditOpen}
                                >
                                    <Edit3 size={14} />
                                    Editar Lançamento
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                    className="flex items-center gap-2 cursor-pointer text-rose-500 focus:text-rose-500 focus:bg-rose-50"
                                    onClick={handleDelete}
                                >
                                    <Trash2 size={14} />
                                    Excluir Lançamento
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <div className="w-px h-4 bg-gray-200 dark:bg-gray-800 mx-1" />
                        <button
                            onClick={() => onOpenChange(false)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="max-h-[75vh] overflow-y-auto w-full no-scrollbar">
                    <div ref={modalRef} className="px-6 pb-6 pt-2 bg-white dark:bg-[#0a0a0a]">
                        {/* Hero Amount */}
                        <div className="pb-6">
                            <p className="text-[13px] font-medium text-gray-500 dark:text-gray-400 mb-1">Valor</p>
                            <div className="flex items-baseline gap-0.5">
                                <span className="text-[40px] leading-none font-bold text-gray-900 dark:text-white tracking-tighter tabular-nums">
                                    {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totalAmount).split(',')[0]}
                                </span>
                                <span className="text-lg font-bold text-gray-400 tabular-nums">
                                    ,{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totalAmount).split(',')[1]}
                                </span>
                            </div>
                        </div>

                        {/* Dados */}
                        <div className="flex flex-col space-y-1 pb-6">
                            <DetailRow
                                icon={<Hash size={16} className="text-gray-400" />}
                                label="Invoice no."
                                value={`INV-${posting.id}`}
                            />
                            <DetailRow
                                icon={<Tag size={16} className="text-gray-400" />}
                                label="Tipo de transação"
                                value={posting.type === 'payable' ? "A Pagar" : "A Receber"}
                            />
                            <DetailRow
                                icon={<div className="w-4 h-4 rounded-full border-2 border-dashed border-gray-300 dark:border-gray-600" />}
                                label="Status"
                                value={
                                    <span className={cn(
                                        "px-2.5 py-0.5 rounded-full text-xs font-medium flex items-center gap-1.5 w-fit border",
                                        posting.status === 'paid'
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20"
                                            : "bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700"
                                    )}>
                                        {posting.status === 'paid' && <CheckCircle2 size={12} />}
                                        {posting.status === "paid" ? "Pago" : posting.status === "overdue" ? "Vencido" : "Pendente"}
                                    </span>
                                }
                            />
                            <DetailRow
                                icon={<User size={16} className="text-gray-400" />}
                                label="Favorecido"
                                value={posting.beneficiary}
                            />
                            <DetailRow
                                icon={<Tag size={16} className="text-gray-400" />}
                                label="Categoria"
                                value={posting.category_name ?? "Sem categoria"}
                            />
                            <DetailRow
                                icon={<Calendar size={16} className="text-gray-400" />}
                                label="Vencimento"
                                value={<span className="px-2 py-0.5 rounded-full border border-gray-200 dark:border-gray-800 text-xs font-semibold">{safeDateFormat(posting.due_date, "dd MMM yyyy")}</span>}
                            />
                        </div>

                        {/* Outros (Billing info) */}
                        <div className="pb-6">
                            <details className="group bg-gray-50 dark:bg-[#111] rounded-xl overflow-hidden" open>
                                <summary className="flex items-center justify-between cursor-pointer px-5 py-4 text-sm font-semibold text-gray-900 dark:text-white list-none">
                                    Outros
                                    <ChevronDown size={16} className="text-gray-400 transition-transform group-open:rotate-180" />
                                </summary>
                                <div className="px-5 pb-5 pt-1">
                                    <div className="h-px w-full bg-gray-200 dark:bg-gray-800 mb-4" />
                                    <div className="space-y-3">
                                        {posting.competence_date && (
                                            <div className="flex justify-between items-start gap-4">
                                                <span className="text-[13px] text-gray-500">Competência</span>
                                                <span className="text-[13px] font-medium text-gray-900 dark:text-white text-right">{safeDateFormat(posting.competence_date, "MMMM 'de' yyyy")}</span>
                                            </div>
                                        )}
                                        {posting.barcode && (
                                            <div className="flex justify-between items-start gap-4">
                                                <span className="text-[13px] text-gray-500">Código / PIX</span>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[13px] font-medium text-gray-900 dark:text-white text-right break-all max-w-[200px] truncate">{posting.barcode}</span>
                                                    <Copy size={12} className="text-gray-400 cursor-pointer hover:text-gray-600" onClick={copyBarcode} />
                                                </div>
                                            </div>
                                        )}
                                        {(posting.fines && posting.fines > 0) ? (
                                            <div className="flex justify-between items-start gap-4">
                                                <span className="text-[13px] text-gray-500">Multas e Juros</span>
                                                <span className="text-[13px] font-medium text-gray-900 dark:text-white text-right">R$ {Number(Number(posting.fines) + Number(posting.interest || 0)).toFixed(2)}</span>
                                            </div>
                                        ) : null}
                                        {posting.observation && (
                                            <div className="flex flex-col gap-1 mt-2 pt-2 border-t border-gray-100 dark:border-gray-800/50">
                                                <span className="text-[13px] text-gray-500">Observações</span>
                                                <span className="text-[13px] font-medium text-gray-900 dark:text-white leading-relaxed">{posting.observation}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </details>
                        </div>

                        {/* Attachments */}
                        <div className="pb-6">
                            <p className="text-[13px] font-medium text-gray-500 mb-3 px-1">Anexos</p>
                            <div className="space-y-2">
                                {posting.attachments && posting.attachments.length > 0 ? (
                                    posting.attachments.map((file, idx) => (
                                        <div key={idx} className="flex flex-row items-start justify-between p-3 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-xl hover:shadow-sm transition-all shadow-sm">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-8 h-8 flex items-center justify-center bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <FileText size={16} className="text-gray-400" />
                                                </div>
                                                <span className="text-[13px] font-medium text-gray-900 dark:text-white break-all leading-tight">{file.name}</span>
                                            </div>
                                            <div className="flex flex-row items-center gap-2">
                                                <span className="text-[11px] text-gray-400 font-medium">1 MB</span>
                                                <div className="w-px h-4 bg-gray-200 dark:bg-gray-800 mx-1" />
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-gray-900">
                                                            <MoreVertical size={16} />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-32">
                                                        <DropdownMenuItem 
                                                            className="flex items-center gap-2 cursor-pointer"
                                                            onClick={() => downloadFile(file.url, file.name)}
                                                        >
                                                            <FileDown size={14} className="text-gray-500" />
                                                            Baixar
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem 
                                                            className="flex items-center gap-2 cursor-pointer text-rose-500 focus:text-rose-500 focus:bg-rose-50"
                                                            onClick={() => handleRemoveAttachment(idx)}
                                                        >
                                                            <Trash2 size={14} />
                                                            Excluir
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="px-2">
                                        <p className="text-[13px] text-gray-400">Nenhum anexo</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-900 flex items-center justify-center bg-gray-50/50 dark:bg-gray-900/10">
                    <Button
                        size="sm"
                        className="h-10 w-full bg-black hover:bg-gray-800 text-white gap-2 font-medium text-[14px] rounded-md transition-all shadow-sm"
                        onClick={handleToggleStatus}
                        disabled={isUpdating}
                    >
                        <CheckCircle2 size={16} />
                        {posting.status === "paid" ? "Marcar Pendente" : "Marcar como Pago"}
                    </Button>
                </div>

                <ConfirmDialog
                    isOpen={isConfirmDeleteOpen}
                    onClose={() => setIsConfirmDeleteOpen(false)}
                    onConfirm={executeDelete}
                    title="Excluir Lançamento"
                    description={`Tem certeza que deseja remover "${posting.title}"?`}
                />

                <CreatePostingSheet
                    open={isEditOpen}
                    onOpenChange={setIsEditOpen}
                    editPosting={posting}
                />
            </DialogContent>

            <Dialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
                <DialogContent className="sm:max-w-md p-6 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-xl">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">Confirmar Pagamento</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-6 mt-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Data do Pagamento</label>
                            <input 
                                type="date" 
                                value={paymentDate}
                                onChange={(e) => setPaymentDate(e.target.value)}
                                className="flex h-10 w-full rounded-md border border-gray-200 dark:border-gray-800 bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-white"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Comprovante</label>
                            {!paymentReceipt ? (
                                <div 
                                    className={cn(
                                        "border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer",
                                        isUploadingReceipt 
                                            ? "border-blue-400 bg-blue-50 dark:bg-blue-900/10" 
                                            : "border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700"
                                    )}
                                    onClick={() => !isUploadingReceipt && fileInputRef.current?.click()}
                                >
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        className="hidden"
                                        onChange={handleFileUpload}
                                    />
                                    <div className="flex flex-col items-center gap-2">
                                        {isUploadingReceipt ? (
                                            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                                        ) : (
                                            <UploadCloud className="w-8 h-8 text-gray-400 dark:text-gray-500" />
                                        )}
                                        <div className="text-sm">
                                            {isUploadingReceipt ? (
                                                <span className="text-blue-500 font-medium">Enviando arquivo...</span>
                                            ) : (
                                                <span className="text-gray-500 dark:text-gray-400">Clique para anexar o comprovante (Opcional)</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between p-3 border border-gray-200 dark:border-gray-800 rounded-lg bg-gray-50 dark:bg-gray-900/50 text-sm">
                                    <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300 truncate">
                                        <FileText size={16} className="text-emerald-500 shrink-0" />
                                        <span className="truncate">{paymentReceipt.name}</span>
                                    </div>
                                    <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-8 w-8 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 shrink-0"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setPaymentReceipt(null);
                                        }}
                                    >
                                        <X size={14} />
                                    </Button>
                                </div>
                            )}
                        </div>
                        <Button 
                            className="w-full h-10 mt-2 bg-black hover:bg-gray-800 text-white gap-2 font-medium text-[14px] rounded-md transition-all shadow-sm"
                            onClick={handleConfirmPayment}
                            disabled={isUpdating || isUploadingReceipt}
                        >
                            <CheckCircle2 size={16} />
                            Confirmar Pagamento
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </Dialog>
    );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-center gap-4 py-2.5">
            <div className="w-5 flex items-center justify-center shrink-0">{icon}</div>
            <div className="flex-1 flex items-center justify-between gap-4">
                <span className="text-[13px] text-gray-500 shrink-0">{label}</span>
                <div className="text-[13px] font-medium text-gray-900 dark:text-white text-right">{value}</div>
            </div>
        </div>
    );
}
