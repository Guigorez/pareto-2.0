/**
 * PROPOSAL B: "Dialog Native"
 * The minimal dialog approach. No extra chrome.
 * Uses exact page tokens but in a tight, centered card.
 * Labels match sidebar sections (text-[10px] tracking-[0.2em]).
 * Action button matches "Nova Operação" toolbar button exactly.
 */
export function ProposalTwo() {
    return (
        <div className="w-full max-w-[460px] bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
            {/* Title area — clean, no background */}
            <div className="px-6 pt-6 pb-4">
                <h2 className="text-[14px] font-bold tracking-tight text-slate-900">
                    Nova Operação de Importação
                </h2>
                <p className="text-[11px] text-slate-400 mt-1">
                    Preencha os dados para iniciar o planejamento.
                </p>
            </div>

            {/* Divider — same as page border-slate-100 */}
            <div className="border-t border-slate-100" />

            {/* Fields */}
            <div className="px-6 py-5 space-y-5">
                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                        Nome da Operação *
                    </label>
                    <input
                        type="text"
                        placeholder="Ex: Operação Verão 2025"
                        className="w-full h-9 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                            Container *
                        </label>
                        <select className="w-full h-9 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 bg-white text-slate-700 transition-all">
                            <option>40' HC</option>
                            <option>20' Dry</option>
                            <option>40' Dry</option>
                            <option>LCL</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                            Câmbio Inicial
                        </label>
                        <input
                            type="text"
                            placeholder="5.45"
                            className="w-full h-9 px-3 text-[12px] font-mono rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all"
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                        Descrição
                    </label>
                    <textarea
                        placeholder="Notas sobre a operação..."
                        className="w-full h-16 p-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white resize-none transition-all"
                    />
                </div>
            </div>

            {/* Footer — exact "Nova Operação" button pattern */}
            <div className="border-t border-slate-100" />
            <div className="flex items-center justify-end gap-3 px-6 py-4">
                <button className="text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors">
                    Cancelar
                </button>
                <button className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 transition-all shadow-sm flex items-center gap-2">
                    <span className="text-[14px] leading-none">+</span>
                    Criar Operação
                </button>
            </div>
        </div>
    )
}
