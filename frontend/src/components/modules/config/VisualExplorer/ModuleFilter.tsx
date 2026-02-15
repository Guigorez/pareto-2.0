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
        case 'vendas': return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-200 dark:hover:bg-blue-900/50';
        case 'estoque': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-200 dark:hover:bg-emerald-900/50';
        case 'compras': return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-200 dark:hover:bg-amber-900/50';
        case 'sync': return 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200 dark:border-purple-800 hover:bg-purple-200 dark:hover:bg-purple-900/50';
        case 'crm': return 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-200 dark:hover:bg-rose-900/50';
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
