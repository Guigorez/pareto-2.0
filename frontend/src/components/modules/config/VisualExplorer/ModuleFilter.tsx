import { BareButton } from "@/components/ui/button"
import { cn } from "@/lib/utils";
import { Check, Filter } from "lucide-react";

interface ModuleFilterProps {
    availableModules: string[];
    selectedModules: string[];
    onToggleModule: (module: string) => void;
}

const getModuleColor = (module: string) => {
    switch (module.toLowerCase()) {
        case 'vendas': return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/15';
        case 'estoque': return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/15';
        case 'compras': return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/15';
        default: return 'bg-zinc-100 text-zinc-700 dark:bg-[#18181b] dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800/80 hover:bg-zinc-200/70 dark:hover:bg-zinc-800';
    }
}

export function ModuleFilter({ availableModules, selectedModules, onToggleModule }: ModuleFilterProps) {
    if (availableModules.length === 0) return null;

    return (
        <div className="flex items-center gap-2 bg-zinc-50/70 dark:bg-[#18181b] p-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center gap-1.5 px-2 py-0.5 border-r border-zinc-200/80 dark:border-zinc-800/80 mr-1">
                <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground">Filtros</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
                {availableModules.map(module => {
                    const isSelected = selectedModules.includes(module);
                    return (
                        <BareButton
                            key={module}
                            type="button"
                            onClick={() => onToggleModule(module)}
                            className={cn(
                                "flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer",
                                isSelected
                                    ? getModuleColor(module)
                                    : "bg-transparent text-muted-foreground border-transparent hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
                            )}
                        >
                            {module}
                            {isSelected && <Check className="w-3 h-3" />}
                        </BareButton>
                    )
                })}
            </div>
        </div>
    );
}
