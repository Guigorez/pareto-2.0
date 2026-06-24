import { mockPostings } from "./mockData";
import { format, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

/*
    VarA: Clean Data Table (Vercel Style)
    Aesthetic: Absolute black, muted text, pure borders, tabular-nums.
*/

export function PostingsVarA() {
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

    return (
        <div className="w-full max-w-5xl mx-auto">
            {/* Base Panel */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                
                {/* Panel Header */}
                <div className="px-8 py-6 border-b border-white/[0.08] bg-[#000] flex items-center justify-between">
                    <div>
                        <h2 className="text-[#ededed] font-medium text-[16px]">Lançamentos</h2>
                        <p className="text-white/40 text-[13px] mt-1">Lista estruturada com precisão técnica.</p>
                    </div>
                    <div>
                        <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-sm">
                            Exportar CSV
                        </button>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-[#050505] border-b border-white/[0.08]">
                            <tr>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Vencimento</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Descrição</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Favorecido</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium">Status</th>
                                <th className="px-8 py-3 text-white/40 text-[12px] font-medium text-right">Valor</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.04]">
                            {mockPostings.map((posting) => {
                                const status = getStatusSemantic(posting);
                                const dueDate = new Date(posting.due_date + "T00:00:00");
                                
                                return (
                                    <tr key={posting.id} className="hover:bg-white/[0.02] transition-colors group">
                                        <td className="px-8 py-4 whitespace-nowrap">
                                            <div className="flex flex-col">
                                                <span className="text-[#ededed] font-mono tabular-nums text-[13px]">
                                                    {format(dueDate, "dd/MM/yyyy")}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-4">
                                            <span className="text-[#ededed] font-medium text-[14px]">
                                                {posting.title}
                                            </span>
                                        </td>
                                        <td className="px-8 py-4">
                                            <span className="text-white/60 text-[13px]">
                                                {posting.beneficiary}
                                            </span>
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
                                            <span className="font-mono tabular-nums text-[#ededed] text-[14px]">
                                                {formatCurrency(posting.amount)}
                                            </span>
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
