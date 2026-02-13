import {
    Sheet,
    SheetContent,
} from "@/components/ui/sheet";
import { FinancialPosting } from "@/types/finance";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
    X,
    CheckCircle2,
    Copy,
    FileText,
    FileDown,
    MoreHorizontal,
    Calendar,
    Tag,
    Info,
    User,
    Barcode,
    DollarSign
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ReactNode } from "react";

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
    if (!posting) return null;

    const copyBarcode = () => {
        if (posting.barcode) {
            navigator.clipboard.writeText(posting.barcode);
            toast.success("Código de barras copiado!");
        }
    };

    // Colors as defined in user design
    const PRIMARY_COLOR = "#13ec5b";

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className="w-full max-w-sm bg-white dark:bg-[#102216] shadow-2xl p-0 border-none flex flex-col focus:ring-0 outline-none"
            >
                {/* Header Section */}
                <div className="px-6 pt-10 pb-4 flex items-start justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                                Lançamento #{posting.id}
                            </h1>
                            <span
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide"
                                style={{
                                    backgroundColor: `${PRIMARY_COLOR}33`, // bg-primary/20
                                    color: posting.status === 'paid' ? '#15803d' : '#854d0e' // green-700 or amber-800
                                }}
                            >
                                {posting.status === "paid" ? "Pago" : posting.status === "overdue" ? "Atrasado" : "Pendente"}
                            </span>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Criado em {format(new Date(posting.created_at || new Date()), "dd MMM yyyy", { locale: ptBR })}
                        </p>
                    </div>
                    <button
                        onClick={() => onOpenChange(false)}
                        className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                    >
                        <X size={20} className="text-gray-500 dark:text-gray-400" />
                    </button>
                </div>

                {/* Tabs Section */}
                <div className="px-6 border-b border-gray-100 dark:border-gray-800">
                    <nav aria-label="Tabs" className="flex space-x-8">
                        <button className="border-b-2 py-3 px-1 text-sm font-medium text-gray-900 dark:text-white" style={{ borderColor: PRIMARY_COLOR }}>
                            Visão Geral
                        </button>
                    </nav>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar">
                    {/* Section: Descrição */}
                    <section>
                        <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                            Descrição
                        </h2>
                        <div className="grid grid-cols-2 gap-y-4 gap-x-4">
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Título</label>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{posting.title}</p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Categoria</label>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{posting.category}</p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Data de Vencimento</label>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">
                                    {format(new Date(posting.due_date), "dd MMM yyyy", { locale: ptBR })}
                                </p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Status</label>
                                <p className="text-sm font-medium flex items-center gap-1" style={{ color: posting.status === 'paid' ? PRIMARY_COLOR : '#f59e0b' }}>
                                    {posting.status === 'paid' ? (
                                        <CheckCircle2 size={14} />
                                    ) : (
                                        <Info size={14} />
                                    )}
                                    {posting.status === "paid" ? "Pago" : posting.status === "overdue" ? "Atrasado" : "Pendente"}
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Section: Dados de Pagamento */}
                    <section className="bg-[#f6f8f6] dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-800">
                        <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                            Dados de Pagamento
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Código de Barras</label>
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-mono text-gray-700 dark:text-gray-300">
                                        {posting.barcode || "Não informado"}
                                    </p>
                                    {posting.barcode && (
                                        <Copy
                                            size={16}
                                            className="text-gray-400 cursor-pointer hover:text-[#13ec5b] transition-colors"
                                            onClick={copyBarcode}
                                        />
                                    )}
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Beneficiário</label>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{posting.beneficiary}</p>
                            </div>
                            <div className="pt-2 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
                                <label className="text-sm font-semibold text-gray-900 dark:text-white">Valor</label>
                                <p className="text-xl font-bold text-gray-900 dark:text-white">
                                    {new Intl.NumberFormat("pt-BR", {
                                        style: "currency",
                                        currency: "BRL",
                                    }).format(posting.amount)}
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Section: Outros */}
                    <section>
                        <h2 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                            Outros
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Observação</label>
                                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                                    {posting.observation || "Sem observações."}
                                </p>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-3">Anexos</label>
                                <div className="space-y-2">
                                    {posting.attachments && posting.attachments.length > 0 ? (
                                        posting.attachments.map((file, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                                                <div className="flex items-center gap-3">
                                                    <FileText size={18} className="text-red-500" />
                                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                                        {file.name}
                                                    </span>
                                                </div>
                                                <button
                                                    className="p-1.5 rounded-lg transition-colors"
                                                    style={{ backgroundColor: `${PRIMARY_COLOR}1A`, color: '#15803d' }}
                                                >
                                                    <FileDown size={20} />
                                                </button>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-xs text-gray-400 italic">Nenhum anexo.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>
                </div>

                {/* Footer Section */}
                <div className="p-6 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-[#102216]">
                    <div className="grid grid-cols-2 gap-4">
                        <button className="px-4 py-3 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-xl font-semibold text-sm hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                            Editar
                        </button>
                        <button
                            className="px-4 py-3 rounded-xl font-semibold text-sm hover:opacity-90 transition-opacity text-gray-900"
                            style={{ backgroundColor: PRIMARY_COLOR }}
                        >
                            {posting.status === "paid" ? "Marcar Pendente" : "Marcar Pago"}
                        </button>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    );
}
