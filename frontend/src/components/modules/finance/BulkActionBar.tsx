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
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="bg-white px-4 py-2.5 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.08)] flex items-center gap-4 border border-gray-200/80">
                <div className="flex items-center gap-2.5 pl-2">
                    <div className="bg-gray-100 text-gray-900 px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold border border-gray-200/50">
                        {selectedCount}
                    </div>
                    <span className="text-[13px] font-medium text-gray-600 tracking-tight">Selecionados</span>
                </div>

                <div className="w-px h-4 bg-gray-200" />

                <div className="flex items-center gap-1.5">
                    {showPay && (
                        <Button
                            variant="default"
                            onClick={onPay}
                            className="h-8 px-4 bg-black hover:bg-gray-800 text-white gap-1.5 font-medium text-[13px] rounded-full transition-all shadow-sm active:scale-95"
                        >
                            <CheckCircle size={14} />
                            Pagar
                        </Button>
                    )}
                    
                    {showRevert && onRevert && (
                        <Button
                            variant="outline"
                            onClick={onRevert}
                            className="h-8 px-4 bg-white border-gray-200 hover:bg-gray-50 text-gray-700 gap-1.5 font-medium text-[13px] rounded-full transition-all shadow-sm active:scale-95"
                        >
                            <RotateCcw size={14} />
                            Retornar
                        </Button>
                    )}

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onDelete}
                        className="h-8 px-3 hover:bg-red-50 text-red-600 hover:text-red-700 gap-1.5 font-medium text-[13px] rounded-full transition-colors"
                    >
                        <Trash2 size={14} />
                        Excluir
                    </Button>
                </div>

                <div className="w-px h-4 bg-gray-200" />

                <Button
                    variant="ghost"
                    size="icon"
                    onClick={onClear}
                    className="h-8 w-8 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                >
                    <X size={16} />
                </Button>
            </div>
        </div>
    );
}
