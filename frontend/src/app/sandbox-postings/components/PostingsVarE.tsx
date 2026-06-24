import { mockPostings } from "./mockData";
import { format, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

/*
    VarE: The Grouped Statement
    Aesthetic: Grouped by date, resembling a bank statement.
    Sticky headers for dates, clean indented rows for items.
*/

export function PostingsVarE() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const getStatusSemantic = (posting: typeof mockPostings[0]) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        if (posting.status === "paid") return { label: "Pago", color: "text-[#4ade80]" };
        if (isBefore(dueDate, today)) return { label: "Vencido", color: "text-red-400" };
        if (isToday(dueDate)) return { label: "Hoje", color: "text-[#f5a623]" };
        return { label: "Pendente", color: "text-white/60" };
    };

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    // Sort ascending by date
    const sortedPostings = [...mockPostings].sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());

    // Group by Date String
    const grouped = sortedPostings.reduce((acc, posting) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        const dateKey = format(dueDate, "yyyy-MM-dd");
        if (!acc[dateKey]) acc[dateKey] = { date: dueDate, items: [] };
        acc[dateKey].items.push(posting);
        return acc;
    }, {} as Record<string, { date: Date, items: typeof mockPostings }>);

    return (
        <div className="w-full max-w-4xl mx-auto">
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                
                {Object.values(grouped).map((group, idx) => (
                    <div key={idx} className="relative">
                        {/* Sticky Date Header */}
                        <div className="sticky top-0 z-10 px-6 py-2 bg-[#050505]/95 backdrop-blur-sm border-b border-t border-white/[0.08] flex items-center justify-between first:border-t-0">
                            <span className="text-white/60 text-[12px] uppercase tracking-wider font-mono">
                                {format(group.date, "dd MMM yyyy", { locale: ptBR })}
                            </span>
                            {isToday(group.date) && (
                                <span className="text-[#f5a623] text-[10px] uppercase tracking-widest font-bold bg-[#f5a623]/10 px-2 py-0.5 rounded-full">
                                    Hoje
                                </span>
                            )}
                        </div>

                        {/* Items */}
                        <div className="divide-y divide-white/[0.02]">
                            {group.items.map((posting) => {
                                const status = getStatusSemantic(posting);
                                return (
                                    <div key={posting.id} className="px-6 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors group">
                                        <div className="flex flex-col">
                                            <span className="text-[#ededed] text-[14px] font-medium">
                                                {posting.title}
                                            </span>
                                            <span className="text-white/40 text-[13px]">
                                                {posting.beneficiary}
                                            </span>
                                        </div>
                                        
                                        <div className="flex items-center gap-8">
                                            <span className={`text-[12px] ${status.color}`}>
                                                {status.label}
                                            </span>
                                            <span className="font-mono tabular-nums text-[#ededed] text-[14px] font-medium w-24 text-right">
                                                {formatCurrency(posting.amount)}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}

            </div>
        </div>
    );
}
