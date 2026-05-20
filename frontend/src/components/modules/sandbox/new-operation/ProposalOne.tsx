/**
 * PROPOSAL A: "Inline Panel"
 * Feels like an expanded row from the table itself.
 * Uses the exact same design tokens as PurchasesExplorer:
 * - bg-slate-50/30 header, border-slate-100 separators
 * - text-[10px] uppercase tracking labels
 * - h-9 inputs with border-slate-200
 * - The "Abrir Detalhes →" ghost button pattern
 */
export function ProposalOne() {
    return (
        <div className="w-full max-w-[520px]">
            {/* Header — mirrors the table header bg-slate-50/30 */}
            <div className="flex items-center justify-between px-6 py-3 bg-slate-50/30 border border-slate-100 border-b-0 rounded-t-lg">
                <div className="flex items-center gap-3">
                    <h2 className="text-[14px] font-bold tracking-tight text-slate-900">
                        Nova Operação
                    </h2>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-100">
                        CRIAÇÃO
                    </span>
                </div>
            </div>

            {/* Body — white, same as expanded detail panel */}
            <div className="bg-white border-x border-slate-100 px-6 py-6 space-y-5">
                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                        Nome da Operação *
                    </label>
                    <input
                        type="text"
                        placeholder="Ex: Operação Verão 2025"
                        className="w-full h-9 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-400 bg-white transition-all"
                    />
                </div>

                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                        Tipo de Container *
                    </label>
                    <select className="w-full h-9 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 bg-white text-slate-700 transition-all">
                        <option>40' High Cube (HC)</option>
                        <option>20' Dry Standard</option>
                        <option>40' Dry Standard</option>
                        <option>LCL (Carga Fracionada)</option>
                    </select>
                </div>

                <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                        Descrição
                    </label>
                    <textarea
                        placeholder="Notas sobre a operação..."
                        className="w-full h-20 p-3 text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-400 bg-white resize-none transition-all"
                    />
                </div>
            </div>

            {/* Footer — mirrors the table's bottom row separator */}
            <div className="flex items-center justify-between px-6 py-3 bg-slate-50/30 border border-slate-100 border-t-0 rounded-b-lg">
                <button className="text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors">
                    Cancelar
                </button>
                <button className="h-8 px-5 text-[11px] font-semibold rounded-md border border-slate-200 text-slate-600 hover:border-slate-400 hover:text-slate-900 transition-colors">
                    Criar Operação →
                </button>
            </div>
        </div>
    )
}
