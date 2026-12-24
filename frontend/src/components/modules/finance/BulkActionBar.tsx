import { Button } from "@/components/ui/button";
import { CheckCircle, Trash2, X, RotateCcw } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import { cn } from "@/lib/utils";
import styles from "./BulkActionBar.module.css";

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
    const reducedMotion = useReducedMotion() ?? false;

    return (
        <AnimatePresence>
            {selectedCount > 0 && (
                <motion.div
                    initial={reducedMotion ? { opacity: 0 } : { y: 44, opacity: 0, scale: 0.92 }}
                    animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1, scale: 1 }}
                    exit={
                        reducedMotion
                            ? { opacity: 0, transition: { duration: 0 } }
                            : { y: 28, opacity: 0, scale: 0.94, transition: { duration: 0.2, ease: AURORA_EASE } }
                    }
                    transition={
                        reducedMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 360, damping: 28, mass: 0.9 }
                    }
                    className={cn(
                        styles.barPosition,
                        "fixed left-1/2 -translate-x-1/2 z-50 pointer-events-auto max-w-[calc(100vw-1.5rem)]",
                    )}
                >
                    <div
                        className={cn(
                            "bg-[#18181b] text-white px-3.5 sm:px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-2.5 sm:gap-3.5 border border-zinc-800 select-none overflow-x-auto no-scrollbar",
                            styles.inner,
                        )}
                    >
                        <div className={cn("flex items-center gap-2 pl-1", styles.summary)}>
                            <motion.div
                                key={selectedCount}
                                initial={reducedMotion ? { scale: 1 } : { scale: 0.6 }}
                                animate={{ scale: 1 }}
                                transition={
                                    reducedMotion
                                        ? { duration: 0 }
                                        : { type: "spring", stiffness: 520, damping: 24, mass: 0.7 }
                                }
                                className="bg-[#7753d9]/25 text-[#b095ff] px-2 py-0.5 rounded-full font-mono tabular-nums text-[11px] font-bold border border-[#7753d9]/40"
                            >
                                {selectedCount}
                            </motion.div>
                            <span className="text-xs font-medium text-zinc-300 tracking-tight">selecionados</span>
                        </div>

                        <div className={cn("w-px h-4 bg-zinc-700", styles.divider)} />

                        <div className={cn("flex items-center gap-1.5", styles.actions)}>
                            {showPay && (
                                <Button
                                    size="sm"
                                    onClick={onPay}
                                    className="px-3 bg-[#7753d9] hover:bg-[#8668e0] text-white gap-1.5 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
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
                                    className="px-3 bg-zinc-800 border-zinc-700 hover:bg-zinc-700 text-[#72d8b2] hover:text-[#8ee6c6] gap-1.5 font-medium text-xs rounded-lg transition-all cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Retornar</span>
                                </Button>
                            )}

                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={onDelete}
                                className="px-2.5 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 gap-1.5 font-medium text-xs rounded-lg transition-colors cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Excluir</span>
                            </Button>
                        </div>

                        <div className={cn("w-px h-4 bg-zinc-700", styles.divider)} />

                        <div className={styles.clearWrap}>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onClear}
                                className={cn(
                                    "h-6 w-6 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer",
                                    styles.clearButton,
                                )}
                            >
                                <X className="w-3.5 h-3.5" />
                            </Button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
