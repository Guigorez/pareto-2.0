import { Button } from "@/components/ui/button";
import { CheckCircle, Trash2, X } from "lucide-react";

interface BulkActionBarProps {
    selectedCount: number;
    onPay: () => void;
    onDelete: () => void;
    onClear: () => void;
}

export function BulkActionBar({
    selectedCount,
    onPay,
    onDelete,
    onClear
}: BulkActionBarProps) {
    if (selectedCount === 0) return null;

    return (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 px-6 py-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] flex items-center gap-6 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                    <div className="h-11 w-11 bg-blue-600 rounded-lg flex items-center justify-center font-bold text-xs text-white">
                        {selectedCount}
                    </div>
                    <span className="text-sm font-semibold tracking-tight">Selecionados</span>
                </div>

                <div className="w-px h-[24px] bg-[#e2e8f0] dark:bg-slate-800" />

                <div className="flex items-center gap-2">
                    <Button
                        variant="default"
                        onClick={onPay}
                        className="h-11 px-4 bg-blue-600 hover:bg-blue-700 text-white gap-2 font-semibold text-xs transition-all shadow-md active:scale-95" /* primary CTA */
                    >
                        <CheckCircle size={16} />
                        Pagar
                    </Button>

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onDelete}
                        className="h-11 hover:bg-rose-100 dark:hover:bg-rose-500/10 text-rose-700 dark:text-rose-400 gap-2 font-semibold text-xs"
                    >
                        <Trash2 size={16} />
                        Excluir
                    </Button>
                </div>

                <div className="w-px h-[24px] bg-[#e2e8f0] dark:bg-slate-800" />

                <Button
                    variant="ghost"
                    size="icon"
                    onClick={onClear}
                    className="h-11 w-11 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600"
                >
                    <X size={18} />
                </Button>
            </div>
        </div>
    );
}
