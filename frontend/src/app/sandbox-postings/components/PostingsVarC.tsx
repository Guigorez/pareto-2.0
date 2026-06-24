import { mockPostings } from "./mockData";
import { format, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

/*
    VarC: Monthly Summary Cards (Dashboard Approach)
    Aesthetic: Large cards per month, glows behind totals, tabular-nums for aggregated values, inline list.
*/

export function PostingsVarC() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    const getStatusSemantic = (posting: typeof mockPostings[0]) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        if (posting.status === "paid") {
            return { label: "Pago", color: "text-[#4ade80]", indicator: "bg-[#4ade80]" };
        }
        if (isBefore(dueDate, today)) {
            return { label: "Vencido", color: "text-red-400", indicator: "bg-red-400" };
        }
        if (isToday(dueDate)) {
            return { label: "Hoje", color: "text-[#f5a623]", indicator: "bg-[#f5a623]" };
        }
        return { label: "Pendente", color: "text-white/60", indicator: "bg-white/30" };
    };

    // Group postings by Month-Year
    const grouped = mockPostings.reduce((acc, posting) => {
        const date = new Date(posting.due_date + "T00:00:00");
        const monthKey = format(date, "MMMM yyyy", { locale: ptBR });
        
        if (!acc[monthKey]) {
            acc[monthKey] = { items: [], totalPaid: 0, totalPending: 0 };
        }
        acc[monthKey].items.push(posting);
        
        if (posting.status === "paid") {
            acc[monthKey].totalPaid += posting.amount;
        } else {
            acc[monthKey].totalPending += posting.amount;
        }
        
        return acc;
    }, {} as Record<string, { items: typeof mockPostings, totalPaid: number, totalPending: number }>);

    // Hardcode some colors for the glows just to give a dashboard feel
    const glowColors = ["#0070f3", "#f5a623", "#4ade80"];

    return (
        <div className="w-full max-w-5xl mx-auto space-y-10">
            <div className="flex flex-col gap-1 mb-8 px-4">
                <h2 className="text-[16px] font-medium text-[#ededed]">Visão Mensal</h2>
                <p className="text-[13px] text-white/40">Resumo macro do fluxo de caixa e detalhamento em linha.</p>
            </div>

            {Object.entries(grouped).map(([monthKey, data], index) => {
                const glowColor = glowColors[index % glowColors.length];
                
                // Sort items by due date within the month
                const sortedItems = [...data.items].sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());

                return (
                    <div key={monthKey} className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl relative">
                        {/* Glow effect for the summary area */}
                        <div className="absolute top-0 left-1/4 w-[400px] h-[200px] rounded-full blur-[120px] opacity-[0.15] pointer-events-none" style={{ backgroundColor: glowColor }} />
                        
                        {/* Month Header / Summary */}
                        <div className="px-10 py-10 border-b border-white/[0.08] relative z-10 flex items-center justify-between">
                            <div>
                                <h3 className="text-[20px] font-medium text-[#ededed] capitalize mb-4">
                                    {monthKey}
                                </h3>
                                <div className="flex gap-12">
                                    <div className="flex flex-col gap-1">
                                        <span className="text-white/40 text-[10px] uppercase tracking-wider">Pendente (A Pagar)</span>
                                        <span className="font-mono tabular-nums text-[24px] font-medium text-[#ededed]">
                                            {formatCurrency(data.totalPending)}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <span className="text-white/40 text-[10px] uppercase tracking-wider">Pago (Liquidado)</span>
                                        <span className="font-mono tabular-nums text-[24px] font-medium text-white/60">
                                            {formatCurrency(data.totalPaid)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="hidden md:block text-right">
                                <div className="w-24 h-24 rounded-full border-4 border-white/[0.04] border-t-white/20 flex items-center justify-center">
                                    <span className="text-white/40 text-[12px] font-mono">
                                        {Math.round((data.totalPaid / (data.totalPaid + data.totalPending || 1)) * 100)}%
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Inline List */}
                        <div className="bg-[#000] relative z-10">
                            {sortedItems.map((posting, idx) => {
                                const status = getStatusSemantic(posting);
                                const dueDate = new Date(posting.due_date + "T00:00:00");
                                const isLast = idx === sortedItems.length - 1;

                                return (
                                    <div key={posting.id} className={`flex items-center justify-between px-10 py-4 hover:bg-white/[0.02] transition-colors ${!isLast ? 'border-b border-white/[0.04]' : ''}`}>
                                        <div className="flex items-center gap-6 w-1/2">
                                            <div className="w-16 flex flex-col">
                                                <span className="text-[#ededed] font-mono tabular-nums text-[13px]">
                                                    {format(dueDate, "dd MMM", { locale: ptBR })}
                                                </span>
                                            </div>
                                            <div className="flex flex-col truncate">
                                                <span className="text-[#ededed] text-[14px] font-medium truncate">
                                                    {posting.title}
                                                </span>
                                                <span className="text-white/40 text-[12px] truncate">
                                                    {posting.beneficiary}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-end gap-12 w-1/2">
                                            <div className="flex items-center gap-2 w-24">
                                                <div className={`w-1.5 h-1.5 rounded-full ${status.indicator}`} />
                                                <span className={`text-[12px] ${status.color}`}>
                                                    {status.label}
                                                </span>
                                            </div>
                                            <div className="font-mono tabular-nums text-[14px] font-medium text-[#ededed] w-32 text-right">
                                                {formatCurrency(posting.amount)}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
