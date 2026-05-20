/**
 * PROPOSAL C: "Sidebar Form"
 * Looks like a section from the left sidebar (Distribuição, Composição).
 * Same exact spacing, typography, and density.
 * Action is a full-width subtle button at the bottom.
 */
export function ProposalThree() {
    return (
        <div className="w-full max-w-[320px] bg-slate-50/30 border border-slate-100 rounded-lg overflow-hidden">
            {/* Section header — identical to sidebar sections */}
            <div className="p-6 border-b border-slate-100">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                    Nova Operação
                </h3>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                    Inicie um novo processo de importação.
                </p>
            </div>

            {/* Fields — tight spacing like sidebar metrics */}
            <div className="p-6 space-y-4 bg-white">
                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-1.5">
                        Nome *
                    </label>
                    <input
                        type="text"
                        placeholder="Operação Verão 2025"
                        className="w-full h-8 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 placeholder:text-slate-300 bg-white transition-all"
                    />
                </div>

                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-1.5">
                        Container *
                    </label>
                    <select className="w-full h-8 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 bg-white text-slate-700 transition-all">
                        <option>40' High Cube (HC)</option>
                        <option>20' Dry Standard</option>
                        <option>40' Dry Standard</option>
                    </select>
                </div>

                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-1.5">
                        Notas
                    </label>
                    <textarea
                        placeholder="Opcional..."
                        className="w-full h-14 p-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 placeholder:text-slate-300 bg-white resize-none transition-all"
                    />
                </div>
            </div>

            {/* Actions — full-width bottom buttons */}
            <div className="p-4 border-t border-slate-100 space-y-2">
                <button className="w-full h-9 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 transition-all shadow-sm flex items-center justify-center gap-2">
                    <span className="text-[14px] leading-none">+</span>
                    Criar Operação
                </button>
                <button className="w-full h-8 text-[11px] font-medium text-slate-400 hover:text-slate-600 transition-colors">
                    Cancelar
                </button>
            </div>
        </div>
    )
}
