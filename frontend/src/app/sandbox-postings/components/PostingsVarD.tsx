import { mockPostings } from "./mockData";
import { format, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

/*
    VarD: The Compact Ledger
    Aesthetic: Ultra-dense spreadsheet-like view. Small text, low padding.
*/

export function PostingsVarD() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const getStatusSemantic = (posting: typeof mockPostings[0]) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        if (posting.status === "paid") return { label: "Pago", color: "text-[#4ade80]" };
        if (isBefore(dueDate, today)) return { label: "Vencido", color: "text-red-400" };
        if (isToday(dueDate)) return { label: "Hoje", color: "text-[#f5a623]" };
        return { label: "Pendente", color: "text-white/40" };
    };

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    return (
        <div className="w-full max-w-5xl mx-auto">
            <div className="border border-white/[0.08] bg-[#0a0a0a] overflow-hidden">
                <div className="px-4 py-2 bg-[#050505] border-b border-white/[0.08] flex items-center justify-between">
                    <h2 className="text-[#ededed] font-medium text-[13px]">Ledger Compacto</h2>
                    <span className="text-white/40 text-[11px] uppercase tracking-wider font-mono">
                        {mockPostings.length} Linhas
                    </span>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-[#050505] border-b border-white/[0.04]">
                            <tr>
                                <th className="px-4 py-1.5 text-white/30 text-[10px] uppercase tracking-wider font-mono">ID</th>
                                <th className="px-4 py-1.5 text-white/30 text-[10px] uppercase tracking-wider font-mono">Data</th>
                                <th className="px-4 py-1.5 text-white/30 text-[10px] uppercase tracking-wider font-mono">Descrição</th>
                                <th className="px-4 py-1.5 text-white/30 text-[10px] uppercase tracking-wider font-mono">Favorecido</th>
                                <th className="px-4 py-1.5 text-white/30 text-[10px] uppercase tracking-wider font-mono">Status</th>
                                <th className="px-4 py-1.5 text-white/30 text-[10px] uppercase tracking-wider font-mono text-right">Valor (R$)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.02]">
                            {mockPostings.map((posting) => {
                                const status = getStatusSemantic(posting);
                                const dueDate = new Date(posting.due_date + "T00:00:00");
                                
                                return (
                                    <tr key={posting.id} className="hover:bg-white/[0.02] transition-colors cursor-default">
                                        <td className="px-4 py-1.5 whitespace-nowrap text-white/20 text-[11px] font-mono tabular-nums">
                                            {String(posting.id).padStart(4, '0')}
                                        </td>
                                        <td className="px-4 py-1.5 whitespace-nowrap text-[#ededed] text-[12px] font-mono tabular-nums">
                                            {format(dueDate, "dd/MM/yyyy")}
                                        </td>
                                        <td className="px-4 py-1.5 whitespace-nowrap text-white/80 text-[12px]">
                                            {posting.title}
                                        </td>
                                        <td className="px-4 py-1.5 whitespace-nowrap text-white/50 text-[12px]">
                                            {posting.beneficiary}
                                        </td>
                                        <td className="px-4 py-1.5 whitespace-nowrap text-[11px] uppercase tracking-wider font-mono">
                                            <span className={status.color}>{status.label}</span>
                                        </td>
                                        <td className="px-4 py-1.5 whitespace-nowrap text-right text-[#ededed] text-[12px] font-mono tabular-nums">
                                            {formatCurrency(posting.amount).replace('R$', '').trim()}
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
