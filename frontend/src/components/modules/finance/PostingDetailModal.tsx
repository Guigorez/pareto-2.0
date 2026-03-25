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
    Trash2,
    Edit3,
    ArrowUpRight,
    Share2,
    MoreVertical,
    Download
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
            toast.success("Código copiado!");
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
            toast.success(`Marcado como ${newStatus === "paid" ? "pago" : "pendente"}!`);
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

    const PRIMARY_COLOR = "#13ec5b"; // Acid Emerald

    const totalAmount = Number(posting.amount) + Number(posting.fines || 0) + Number(posting.interest || 0);

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className="w-full max-w-sm bg-[#fafafa] dark:bg-[#050505] p-0 border-l border-slate-200 dark:border-slate-800 flex flex-col focus:ring-0 outline-none rounded-none"
            >
                {/* Header Section - Action Bar */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-black">
                    <SheetTitle className="text-sm font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Transaction details
                    </SheetTitle>
                    <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500"><Download size={16} /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500"><Share2 size={16} /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500"><MoreVertical size={16} /></Button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar">
                    {/* Hero: Amount Section */}
                    <div className="px-6 py-10 bg-white dark:bg-[#0a0a0a] border-b border-slate-100 dark:border-slate-900">
                        <p className="text-[10px] font-bold text-slate-400 dark:text-slate-600 uppercase tracking-widest mb-1">Amount</p>
                        <div className="flex items-baseline gap-1 font-mono">
                            <span className="text-4xl font-black text-slate-900 dark:text-white">
                                {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totalAmount).split(',')[0]}
                            </span>
                            <span className="text-xl font-bold text-slate-400 dark:text-slate-600">
                                ,{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totalAmount).split(',')[1]}
                            </span>
                        </div>
                    </div>

                    {/* Metadata Grid */}
                    <div className="p-6 space-y-6">
                        <div className="space-y-4">
                            <DetailItem icon={<div className="font-mono text-slate-400">#</div>} label="Invoice no." value={`INV-${posting.id}`} />
                            <DetailItem icon={<ArrowUpRight size={14} className="text-slate-400" />} label="Transaction type" value={posting.type === 'payable' ? "Payout" : "Income"} />
                            <DetailItem 
                                icon={<div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />} 
                                label="Status" 
                                value={
                                    <span className={cn(
                                        "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide flex items-center gap-1",
                                        posting.status === 'paid' 
                                            ? "bg-emerald-50 text-emerald-700 border border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20" 
                                            : "bg-rose-50 text-rose-700 border border-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20"
                                    )}>
                                        {posting.status === 'paid' && <CheckCircle2 size={10} />}
                                        {posting.status === "paid" ? "Approved" : posting.status === "overdue" ? "Overdue" : "Pending"}
                                    </span>
                                } 
                            />
                            <DetailItem icon={<div className="w-3.5 h-3.5 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />} label="Sender" value={posting.beneficiary} />
                            <DetailItem icon={<FileText size={14} className="text-slate-400" />} label="Category" value={posting.category_name ?? "General"} />
                            {posting.barcode && (
                                <DetailItem 
                                    icon={<Copy size={14} className="text-slate-400 cursor-pointer" onClick={copyBarcode} />} 
                                    label="Reference" 
                                    value={<span className="font-mono truncate max-w-[150px]">{posting.barcode}</span>} 
                                />
                            )}
                            <DetailItem 
                                icon={<div className="font-mono text-slate-400 text-xs">D</div>} 
                                label="Date" 
                                value={format(new Date(posting.due_date + "T00:00:00"), "dd MMM yyyy, HH:mm", { locale: ptBR })} 
                            />
                        </div>

                        {/* Expandable Section: Notes */}
                        <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                            <details className="group">
                                <summary className="flex items-center justify-between cursor-pointer list-none text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                    Additional details
                                    <ChevronIcon />
                                </summary>
                                <div className="mt-4 p-4 bg-white dark:bg-[#0a0a0a] border border-slate-100 dark:border-slate-900 rounded-lg">
                                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed italic">
                                        {posting.observation || "No additional information provided for this transaction."}
                                    </p>
                                </div>
                            </details>
                        </div>

                        {/* Attachments */}
                        <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-4">Attachments</p>
                            <div className="space-y-2">
                                {posting.attachments && posting.attachments.length > 0 ? (
                                    posting.attachments.map((file, idx) => (
                                        <div key={idx} className="flex items-center justify-between p-3 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-8 h-8 flex items-center justify-center bg-rose-50 dark:bg-rose-500/10 rounded">
                                                    <FileText size={16} className="text-rose-500" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{file.name}</p>
                                                    <p className="text-[10px] text-slate-400 uppercase tracking-tighter">347 KB</p> 
                                                </div>
                                            </div>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => downloadFile(file.url, file.name)}>
                                                <FileDown size={14} />
                                            </Button>
                                        </div>
                                    ))
                                ) : (
                                    <div className="h-20 flex items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                                        <p className="text-[10px] text-slate-300 dark:text-slate-700 font-bold uppercase tracking-widest leading-none">No attachments</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Actions - Brutalist Style */}
                <div className="p-4 grid grid-cols-2 gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-black">
                    <Button
                        variant="ghost"
                        className="h-10 text-xs font-bold uppercase tracking-widest border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-none"
                        onClick={handleEditOpen}
                    >
                        <Edit3 size={14} className="mr-2" /> Edit
                    </Button>
                    <Button
                        className="h-10 text-xs font-bold uppercase tracking-widest text-black hover:opacity-90 rounded-none transition-all active:scale-95"
                        style={{ backgroundColor: PRIMARY_COLOR }}
                        onClick={handleToggleStatus}
                        disabled={isUpdating}
                    >
                        <CheckCircle2 size={14} className="mr-2" /> 
                        {posting.status === "paid" ? "Repay" : "Approve"}
                    </Button>
                    <Button
                        variant="ghost"
                        className="col-span-2 h-10 text-[10px] font-bold uppercase tracking-widest text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-none"
                        onClick={handleDelete}
                        disabled={isDeleting}
                    >
                        <Trash2 size={12} className="mr-2" /> Delete Transaction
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
            </SheetContent>
        </Sheet>
    );
}

function DetailItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-center gap-3">
            <div className="w-4 flex items-center justify-center">{icon}</div>
            <div className="flex-1 flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">{label}</span>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{value}</div>
            </div>
        </div>
    );
}

function ChevronIcon() {
    return (
        <svg 
            width="12" height="12" viewBox="0 0 12 12" fill="none" 
            className="transition-transform group-open:rotate-180"
        >
            <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
    );
}
