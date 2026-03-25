import { FinancialPosting } from "@/types/finance";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { MonthSection } from "./MonthSection";

interface YearSectionProps {
    year: string;
    months: Record<string, { label: string; postings: FinancialPosting[] }>;
    isExpanded: boolean;
    onToggleExpand: (year: string) => void;
    expandedMonths: Set<string>;
    onToggleMonth: (monthKey: string) => void;
    selectedIds: Set<number>;
    onToggleSelectOne: (id: number) => void;
    onToggleSelectAll: (ids: number[], checked: boolean) => void;
    onMarkAsPaid: (posting: FinancialPosting) => void;
    onDelete: (posting: FinancialPosting | any) => void;
    onEdit: (posting: FinancialPosting) => void;
    onSelect: (posting: FinancialPosting) => void;
    onCopyWhatsApp: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; isOverdue: boolean };
}

export function YearSection({
    year,
    months,
    isExpanded,
    onToggleExpand,
    expandedMonths,
    onToggleMonth,
    selectedIds,
    onToggleSelectOne,
    onToggleSelectAll,
    onMarkAsPaid,
    onDelete,
    onEdit,
    onSelect,
    onCopyWhatsApp,
    getStatus
}: YearSectionProps) {
    const totalPostings = Object.values(months).reduce((acc, m) => acc + m.postings.length, 0);

    return (
        <div className="space-y-4">
            <div
                className="flex items-center gap-4 px-2 cursor-pointer group/year"
                onClick={() => onToggleExpand(year)}
            >
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 transition-transform duration-200"
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleExpand(year);
                    }}
                >
                    <ChevronRight 
                        size={20} 
                        className={cn(
                            "transition-all duration-200 text-slate-400 group-hover/year:text-blue-500",
                            isExpanded ? "rotate-90 text-blue-500" : "rotate-0"
                        )} 
                    />
                </Button>
                
                <h2 className={cn(
                    "text-base font-bold uppercase tracking-widest transition-colors",
                    isExpanded ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"
                )}>
                    Ano {year}
                </h2>

                <BadgeYear count={totalPostings} active={isExpanded} />
                
                <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800 group-hover/year:bg-blue-100 dark:group-hover/year:bg-blue-900/30" />
            </div>

            {isExpanded && (
                <div className="pl-6 space-y-6 border-l-2 border-slate-100 dark:border-slate-800/50 ml-5 animate-in fade-in slide-in-from-left-2 duration-300">
                    {Object.entries(months)
                        .sort((a, b) => b[0].localeCompare(a[0]))
                        .map(([monthKey, { label, postings }]) => (
                            <MonthSection
                                key={monthKey}
                                sortKey={monthKey}
                                label={label.split(' ')[0]} // Only the month name
                                postings={postings}
                                isExpanded={expandedMonths.has(monthKey)}
                                onToggleExpand={onToggleMonth}
                                selectedIds={selectedIds}
                                onToggleSelectOne={onToggleSelectOne}
                                onToggleSelectAll={onToggleSelectAll}
                                onMarkAsPaid={onMarkAsPaid}
                                onDelete={onDelete}
                                onEdit={onEdit}
                                onSelect={onSelect}
                                onCopyWhatsApp={onCopyWhatsApp}
                                getStatus={getStatus}
                            />
                        ))}
                </div>
            )}
        </div>
    );
}

function BadgeYear({ count, active }: { count: number; active: boolean }) {
    return (
        <span className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded-full transition-all",
            active 
                ? "bg-blue-600 text-white shadow-md shadow-blue-500/20" 
                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
        )}>
            {count} {count === 1 ? 'item' : 'itens'}
        </span>
    );
}
