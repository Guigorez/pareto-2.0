import { useState } from "react";
import { mockPostings } from "./mockData";
import { format, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

/*
    VarB: The Split View (Master-Detail)
    Aesthetic: Vercel dark mode, high productivity layout.
    Left: List with hover/active states. Right: Detailed pane.
*/

export function PostingsVarB() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [selectedId, setSelectedId] = useState<number>(mockPostings[0].id);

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

    const selectedPosting = mockPostings.find(p => p.id === selectedId) || mockPostings[0];
    const selectedStatus = getStatusSemantic(selectedPosting);
    const selectedDueDate = new Date(selectedPosting.due_date + "T00:00:00");

    return (
        <div className="w-full max-w-6xl mx-auto h-[700px] flex gap-6">
            
            {/* Left Pane: List */}
            <div className="w-1/3 flex flex-col border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                <div className="px-6 py-5 border-b border-white/[0.08] bg-[#000]">
                    <h2 className="text-[#ededed] font-medium text-[15px]">Fila de Lançamentos</h2>
                    <p className="text-white/40 text-[12px] mt-1">7 itens pendentes ou pagos</p>
                </div>
                
                <div className="flex-1 overflow-y-auto">
                    {mockPostings.map((posting) => {
                        const isActive = posting.id === selectedId;
                        const status = getStatusSemantic(posting);
                        const dueDate = new Date(posting.due_date + "T00:00:00");

                        return (
                            <button
                                key={posting.id}
                                onClick={() => setSelectedId(posting.id)}
                                className={`w-full text-left px-6 py-4 border-b border-white/[0.04] transition-colors flex justify-between items-center ${
                                    isActive ? "bg-white/[0.06]" : "hover:bg-white/[0.02]"
                                }`}
                            >
                                <div className="flex flex-col gap-1">
                                    <span className="text-[#ededed] text-[14px] font-medium truncate max-w-[180px]">
                                        {posting.title}
                                    </span>
                                    <span className="text-white/40 text-[12px] tabular-nums font-mono">
                                        {format(dueDate, "dd MMM", { locale: ptBR })}
                                    </span>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    <span className="font-mono tabular-nums text-[13px] text-[#ededed]">
                                        {formatCurrency(posting.amount)}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        <div className={`w-1.5 h-1.5 rounded-full ${status.indicator}`} />
                                        <span className={`text-[10px] uppercase tracking-wider ${status.color}`}>
                                            {status.label}
                                        </span>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Right Pane: Detailed View */}
            <div className="flex-1 flex flex-col border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl relative">
                {/* Glow behind detail header */}
                <div className="absolute top-0 right-0 w-[400px] h-[300px] bg-white/5 rounded-full blur-[100px] pointer-events-none" />

                <div className="px-10 py-8 border-b border-white/[0.08] bg-transparent relative z-10 flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <div className={`w-2 h-2 rounded-full ${selectedStatus.indicator}`} />
                            <span className={`text-[11px] uppercase tracking-wider font-medium ${selectedStatus.color}`}>
                                {selectedStatus.label}
                            </span>
                        </div>
                        <h2 className="text-[24px] font-medium text-[#ededed] leading-tight max-w-lg">
                            {selectedPosting.title}
                        </h2>
                        <p className="text-white/50 text-[14px] mt-2">
                            {selectedPosting.beneficiary}
                        </p>
                    </div>
                    <div className="text-right">
                        <div className="font-mono tabular-nums text-[28px] font-medium text-[#ededed]">
                            {formatCurrency(selectedPosting.amount)}
                        </div>
                        <div className="text-white/40 text-[13px] mt-1">
                            Vencimento: <span className="text-[#ededed] font-mono tabular-nums">{format(selectedDueDate, "dd/MM/yyyy")}</span>
                        </div>
                    </div>
                </div>

                <div className="flex-1 p-10 relative z-10">
                    <div className="grid grid-cols-2 gap-y-8 gap-x-12">
                        {/* Detail Block */}
                        <div className="flex flex-col gap-1">
                            <span className="text-white/40 text-[10px] uppercase tracking-wider">Criado em</span>
                            <span className="text-[#ededed] text-[14px] font-mono tabular-nums">
                                {format(new Date(selectedPosting.created_at + "T00:00:00"), "dd/MM/yyyy")}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-white/40 text-[10px] uppercase tracking-wider">Tipo</span>
                            <span className="text-[#ededed] text-[14px]">
                                {selectedPosting.type === 'payable' ? 'Despesa / A Pagar' : 'Receita / A Receber'}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-white/40 text-[10px] uppercase tracking-wider">ID do Lançamento</span>
                            <span className="text-[#ededed] text-[14px] font-mono">
                                #{String(selectedPosting.id).padStart(5, '0')}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-white/40 text-[10px] uppercase tracking-wider">Anexos</span>
                            <button className="text-white/80 hover:text-white transition-colors text-[14px] text-left underline decoration-white/20 underline-offset-4">
                                Visualizar Fatura (PDF)
                            </button>
                        </div>
                    </div>

                    <div className="mt-12 pt-8 border-t border-white/[0.08]">
                        <div className="flex items-center gap-3">
                            <button className="bg-[#ededed] text-black px-6 py-2.5 rounded-lg font-medium text-[13px] hover:bg-white transition-colors">
                                Marcar como Pago
                            </button>
                            <button className="border border-white/10 px-6 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-[#ededed] text-[13px]">
                                Editar Lançamento
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
