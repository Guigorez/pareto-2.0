import { mockPostings } from "./mockData";
import { format, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

/*
    VarF: The Analytical Table
    Aesthetic: Micro-metrics at the top, followed by a clean table.
    The table includes inline visual data (micro progress bars relative to the max value).
*/

export function PostingsVarF() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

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

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    // Calculate metrics
    let totalPaid = 0;
    let totalPending = 0;
    let totalOverdue = 0;
    let maxAmount = 0;

    mockPostings.forEach(p => {
        const dueDate = new Date(p.due_date + "T00:00:00");
        if (p.amount > maxAmount) maxAmount = p.amount;

        if (p.status === "paid") totalPaid += p.amount;
        else {
            totalPending += p.amount;
            if (isBefore(dueDate, today)) totalOverdue += p.amount;
        }
    });

    return (
        <div className="w-full max-w-5xl mx-auto space-y-6">
            
            {/* Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-xl p-5 shadow-lg relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-red-400 rounded-full blur-[60px] opacity-10 pointer-events-none" />
                    <span className="text-white/40 text-[11px] uppercase tracking-wider font-mono">Atrasado</span>
                    <div className="font-mono tabular-nums text-[24px] font-medium text-[#ededed] mt-2">
                        {formatCurrency(totalOverdue)}
                    </div>
                </div>
                
                <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-xl p-5 shadow-lg relative overflow-hidden">
                    <span className="text-white/40 text-[11px] uppercase tracking-wider font-mono">A Pagar</span>
                    <div className="font-mono tabular-nums text-[24px] font-medium text-[#ededed] mt-2">
                        {formatCurrency(totalPending)}
                    </div>
                </div>

                <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-xl p-5 shadow-lg relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-[#4ade80] rounded-full blur-[60px] opacity-10 pointer-events-none" />
                    <span className="text-white/40 text-[11px] uppercase tracking-wider font-mono">Liquidado</span>
                    <div className="font-mono tabular-nums text-[24px] font-medium text-white/60 mt-2">
                        {formatCurrency(totalPaid)}
                    </div>
                </div>
            </div>

            {/* Table Panel */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                <div className="px-8 py-5 border-b border-white/[0.08] bg-[#000]">
                    <h2 className="text-[#ededed] font-medium text-[15px]">Detalhamento Analítico</h2>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-[#050505] border-b border-white/[0.08]">
                            <tr>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Vencimento</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Descrição</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Status</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium text-right">Impacto & Valor</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.04]">
                            {mockPostings.map((posting) => {
                                const status = getStatusSemantic(posting);
                                const dueDate = new Date(posting.due_date + "T00:00:00");
                                const percentage = maxAmount > 0 ? (posting.amount / maxAmount) * 100 : 0;
                                
                                return (
                                    <tr key={posting.id} className="hover:bg-white/[0.02] transition-colors group">
                                        <td className="px-8 py-4 whitespace-nowrap">
                                            <span className="text-[#ededed] font-mono tabular-nums text-[13px]">
                                                {format(dueDate, "dd/MM/yyyy")}
                                            </span>
                                        </td>
                                        <td className="px-8 py-4">
                                            <span className="text-[#ededed] font-medium text-[14px]">
                                                {posting.title}
                                            </span>
                                            <div className="text-white/40 text-[12px] mt-0.5">
                                                {posting.beneficiary}
                                            </div>
                                        </td>
                                        <td className="px-8 py-4">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-1.5 h-1.5 rounded-full ${status.indicator}`} />
                                                <span className={`text-[13px] ${status.color}`}>
                                                    {status.label}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-4 text-right">
                                            <div className="flex flex-col items-end gap-1.5">
                                                <span className="font-mono tabular-nums text-[#ededed] text-[14px]">
                                                    {formatCurrency(posting.amount)}
                                                </span>
                                                <div className="w-24 h-1 bg-white/[0.04] rounded-full overflow-hidden">
                                                    <div 
                                                        className={`h-full rounded-full ${status.indicator}`} 
                                                        style={{ width: `${percentage}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
