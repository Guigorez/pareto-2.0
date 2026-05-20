import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Check, Filter } from "lucide-react";

interface ModuleFilterProps {
    availableModules: string[];
    selectedModules: string[];
    onToggleModule: (module: string) => void;
}

const getModuleColor = (module: string) => {
    switch (module.toLowerCase()) {
        case 'vendas': return 'bg-slate-900 text-white dark:bg-slate-800 dark:text-slate-100 border-slate-900 dark:border-slate-700 hover:bg-slate-800';
        case 'estoque': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-200 dark:hover:bg-emerald-900/50';
        case 'compras': return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-200 dark:hover:bg-amber-900/50';
        case 'sync': return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800';
        case 'crm': return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800';
        default: return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800';
    }
}

export function ModuleFilter({ availableModules, selectedModules, onToggleModule }: ModuleFilterProps) {
    if (availableModules.length === 0) return null;

    return (
        <div className="flex items-center gap-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-1.5 rounded-lg border shadow-sm">
            <div className="flex items-center gap-1.5 px-2 py-0.5 border-r border-border mr-1">
                <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground">Filtros</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
                {availableModules.map(module => {
                    const isSelected = selectedModules.includes(module);
                    return (
                        <button
                            key={module}
                            onClick={() => onToggleModule(module)}
                            className={cn(
                                "flex items-center gap-1.5 text-[10px] font-medium px-2 py-1 rounded-full border transition-all",
                                isSelected
                                    ? getModuleColor(module)
                                    : "bg-transparent text-muted-foreground border-transparent hover:bg-muted"
                            )}
                        >
                            {module}
                            {isSelected && <Check className="w-3 h-3" />}
                        </button>
                    )
                })}

                {selectedModules.length < availableModules.length && (
                    <button
                        onClick={() => {
                            // Select All logic would be external or here
                            // For simplicity, user can just click them
                        }}
                        className="text-[10px] text-muted-foreground hover:text-foreground underline decoration-dotted ml-1"
                    >

                    </button>
                )}
            </div>
        </div>
    );
}
