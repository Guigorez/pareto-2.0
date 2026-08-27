import { Button } from "@/components/ui/button";
import { CheckCircle, Trash2, X, RotateCcw } from "lucide-react";

interface BulkActionBarProps {
    selectedCount: number;
    onPay: () => void;
    onRevert?: () => void;
    onDelete: () => void;
    onClear: () => void;
    showPay?: boolean;
    showRevert?: boolean;
}

export function BulkActionBar({
    selectedCount,
    onPay,
    onRevert,
    onDelete,
    onClear,
    showPay = true,
    showRevert = false
}: BulkActionBarProps) {
    if (selectedCount === 0) return null;

    return (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="bg-zinc-900 text-white dark:bg-zinc-950 px-4 py-2 rounded-2xl shadow-xl flex items-center gap-3.5 border border-zinc-800 backdrop-blur-md">
                <div className="flex items-center gap-2 pl-1">
                    <div className="bg-white/15 text-white px-2 py-0.5 rounded-full font-mono text-[11px] font-bold border border-white/10">
                        {selectedCount}
                    </div>
                    <span className="text-xs font-medium text-zinc-300 tracking-tight">selecionados</span>
                </div>

                <div className="w-px h-4 bg-zinc-700" />

                <div className="flex items-center gap-1.5">
                    {showPay && (
                        <Button
                            size="sm"
                            onClick={onPay}
                            className="h-7 px-3 bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5 font-semibold text-xs rounded-lg transition-all shadow-2xs active:scale-95 cursor-pointer"
                        >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Pagar</span>
                        </Button>
                    )}
                    
                    {showRevert && onRevert && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={onRevert}
                            className="h-7 px-3 bg-zinc-800 border-zinc-700 hover:bg-zinc-700 text-zinc-200 gap-1.5 font-medium text-xs rounded-lg transition-all shadow-2xs active:scale-95 cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retornar</span>
                        </Button>
                    )}

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onDelete}
                        className="h-7 px-2.5 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 gap-1.5 font-medium text-xs rounded-lg transition-colors cursor-pointer"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                    </Button>
                </div>

                <div className="w-px h-4 bg-zinc-700" />

                <Button
                    variant="ghost"
                    size="icon"
                    onClick={onClear}
                    className="h-6 w-6 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                    <X className="w-3.5 h-3.5" />
                </Button>
            </div>
        </div>
    );
}
