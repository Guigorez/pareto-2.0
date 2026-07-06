'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Trash2, X, Info, ChevronRight, ChevronDown, Lock, Unlock, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function SandboxDeletePage() {
    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans p-8 md:p-16 selection:bg-white/10">
            <div className="max-w-xl mx-auto space-y-16">
                
                <header className="border-b border-white/[0.08] pb-6 mb-12">
                    <h1 className="text-2xl font-bold tracking-tight mb-2">Design System: Delete Dialogs</h1>
                    <p className="text-white/50 text-sm">Explorando 5 variações de alertas de exclusão baseados no Vercel Visual Guidelines.</p>
                </header>

                {/* Variation 1: Classic Vercel Modal (Static Mockup) */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 1: Classic Vercel Modal</div>
                    <div className="relative border border-white/[0.08] bg-[#000000] rounded-2xl p-16 flex items-center justify-center overflow-hidden">
                        {/* Fake backdrop */}
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-0" />
                        
                        {/* Modal Box */}
                        <div className="relative z-10 w-full max-w-md bg-[#0a0a0a] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden">
                            <div className="p-6">
                                <h3 className="text-xl font-semibold mb-2">Delete Project</h3>
                                <p className="text-sm text-white/60 leading-relaxed mb-6">
                                    The project <span className="font-mono text-white/80 bg-white/5 px-1.5 py-0.5 rounded">pareto-os-core</span> will be permanently deleted. This action is irreversible and can not be undone.
                                </p>
                                <div className="bg-[#050505] border border-white/5 rounded-lg p-3 flex items-start gap-3 mb-6">
                                    <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                                    <p className="text-xs text-white/50 leading-relaxed">
                                        All deployments, domains, and environment variables will be lost immediately.
                                    </p>
                                </div>
                            </div>
                            <div className="bg-[#050505] border-t border-white/[0.08] p-4 flex justify-end gap-3">
                                <Button variant="ghost" className="text-white/60 hover:text-white hover:bg-white/5">Cancel</Button>
                                <Button className="bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20">Delete Project</Button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Variation 2: Danger Zone Inline */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 2: Inline Danger Zone</div>
                    <div className="border border-red-500/20 bg-red-500/[0.02] rounded-2xl p-6 transition-all hover:border-red-500/40 relative overflow-hidden">
                        {/* Subtle red glow */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-red-500/5 rounded-full blur-[80px] pointer-events-none" />
                        
                        <div className="relative z-10">
                            <h3 className="text-lg font-semibold text-[#ededed] mb-1">Delete Workspace</h3>
                            <p className="text-sm text-white/50 mb-6 max-w-2xl">
                                Permanently remove your workspace and all of its contents from the Pareto platform. This action is not reversible.
                            </p>
                            
                            <div className="flex items-center justify-between pt-6 border-t border-red-500/10">
                                <div className="text-xs text-white/40">
                                    Please be certain.
                                </div>
                                <Button className="bg-[#f43f5e] hover:bg-[#e11d48] text-white shadow-[0_0_15px_rgba(244,63,94,0.3)]">
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Delete Workspace
                                </Button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Variation 3: Verification Input Style */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 3: Verification Input</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl overflow-hidden relative">
                        <div className="p-6">
                            <h3 className="text-[#ededed] font-medium mb-2">Deletar Integração ERP</h3>
                            <p className="text-sm text-white/50 mb-6">
                                Você está prestes a deletar a integração <span className="font-mono text-white/80">bling-api-v2</span>. Digite o nome da integração para confirmar.
                            </p>
                            
                            <div className="space-y-3 max-w-md">
                                <label className="text-xs text-white/40 uppercase tracking-widest font-mono">Verificação</label>
                                <input 
                                    type="text" 
                                    className="w-full bg-[#000000] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm font-mono text-[#ededed] focus:outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/50 transition-all placeholder:text-white/20"
                                    placeholder="bling-api-v2"
                                />
                            </div>
                        </div>
                        <div className="bg-[#050505] border-t border-white/[0.08] px-6 py-4 flex items-center justify-between">
                            <span className="text-xs text-white/40">A ação será executada imediatamente.</span>
                            <Button disabled className="bg-white/5 text-white/30 border border-white/5">Confirmar Exclusão</Button>
                        </div>
                    </div>
                </section>

                {/* Variation 4: Minimalist Alert (Toast/Card hybrid) */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 4: Minimalist Alert Banner</div>
                    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-xl p-4 flex items-start gap-4 shadow-xl">
                        <div className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center shrink-0 border border-red-500/20">
                            <AlertTriangle className="w-4 h-4 text-[#f43f5e]" />
                        </div>
                        <div className="flex-1 min-w-0 pt-1">
                            <div className="flex items-center justify-between mb-1">
                                <h4 className="text-sm font-semibold text-[#ededed]">Remover Produto</h4>
                                <button className="text-white/30 hover:text-white/60"><X className="w-4 h-4" /></button>
                            </div>
                            <p className="text-xs text-white/50 leading-relaxed mb-4">
                                Tem certeza que deseja remover o produto <span className="font-mono text-white/80">SKU-9921</span> do planejamento de compras? Os dados históricos serão preservados.
                            </p>
                            <div className="flex gap-2">
                                <Button size="sm" variant="ghost" className="h-8 text-xs text-white/60 hover:text-white hover:bg-white/5">Cancelar</Button>
                                <Button size="sm" className="h-8 text-xs bg-[#f43f5e] hover:bg-[#e11d48] text-white">Remover</Button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Variation 5: The "Hold to Confirm" (Progressive interaction) */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 5: Hold to Confirm</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-8 text-center flex flex-col items-center relative overflow-hidden">
                        {/* Background glow triggered by hold (simulated as static here) */}
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-red-500/10 rounded-full blur-[100px] pointer-events-none" />
                        
                        <div className="w-12 h-12 rounded-full bg-[#050505] border border-white/[0.08] mb-6 flex items-center justify-center relative z-10">
                            <Trash2 className="w-5 h-5 text-white/40" />
                        </div>
                        
                        <h3 className="text-lg font-semibold text-[#ededed] mb-2 relative z-10">Zerar Banco de Dados</h3>
                        <p className="text-sm text-white/50 max-w-sm mb-8 relative z-10">
                            Isso limpará todas as tabelas de lançamento do mês atual. 
                        </p>

                        <button className="relative z-10 group overflow-hidden rounded-lg bg-black border border-red-500/30 px-8 py-3 transition-all hover:border-red-500/60 shadow-[0_0_20px_rgba(244,63,94,0.15)]">
                            <span className="relative z-10 text-sm font-semibold text-red-400 group-hover:text-red-300">Pressione e segure para excluir</span>
                            {/* Fake progress bar simulating the hold */}
                            <div className="absolute top-0 left-0 bottom-0 w-1/3 bg-red-500/20 z-0" />
                        </button>
                    </div>
                </section>

                {/* Variation 6: Slider/Swipe to Delete */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 6: Slider to Delete (Anti-Accident)</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-6 flex items-center justify-between shadow-xl">
                        <div>
                            <h3 className="text-sm font-semibold text-[#ededed]">Desativar Servidor</h3>
                            <p className="text-xs text-white/50">Esta ação derrubará as conexões ativas.</p>
                        </div>
                        
                        {/* Fake Slider Track */}
                        <div className="w-64 h-12 bg-[#000000] border border-white/[0.08] rounded-full flex items-center p-1 relative overflow-hidden">
                            <div className="absolute inset-0 bg-gradient-to-r from-red-500/0 via-red-500/5 to-red-500/10 pointer-events-none" />
                            {/* Fake Slider Thumb */}
                            <div className="h-10 w-10 bg-white rounded-full flex items-center justify-center shadow-md z-10 shrink-0 border border-slate-200">
                                <ChevronRight className="w-5 h-5 text-slate-800" />
                            </div>
                            <span className="absolute inset-0 flex items-center justify-center text-xs font-medium text-white/40 pointer-events-none ml-6">
                                Deslize para desativar
                            </span>
                        </div>
                    </div>
                </section>

                {/* Variation 7: Double Confirmation Flow (Inline Expansion) */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 7: Double Confirmation Flow</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-6 shadow-xl space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-sm font-semibold text-[#ededed]">Remover Membro</h3>
                                <p className="text-xs text-white/50">clara@pareto.io perderá acesso ao painel.</p>
                            </div>
                            <Button size="sm" variant="ghost" className="h-8 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-transparent hover:border-red-500/20">Remover</Button>
                        </div>
                        
                        {/* Expanded State Mock */}
                        <div className="border-t border-white/[0.08] pt-4 mt-2">
                            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
                                <h4 className="text-sm font-medium text-red-400 mb-1 flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4" /> Tem certeza absoluta?
                                </h4>
                                <p className="text-xs text-red-400/70 mb-4">
                                    Isso invalidará os tokens de sessão atuais e revogará todas as chaves de API associadas a este usuário.
                                </p>
                                <div className="flex justify-end gap-2">
                                    <Button size="sm" variant="ghost" className="h-8 text-xs text-white/60 hover:text-white hover:bg-white/5">Cancelar</Button>
                                    <Button size="sm" className="h-8 text-xs bg-[#f43f5e] hover:bg-[#e11d48] text-white">Sim, remover membro</Button>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Variation 8: Timed Undo (Ghost Deletion) */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 8: Timed Undo (Instant Action)</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-6 shadow-xl space-y-4">
                        <div className="flex items-center justify-between opacity-40 grayscale pointer-events-none">
                            <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10" />
                                <div>
                                    <h3 className="text-sm font-semibold text-[#ededed] line-through">Campanha de Black Friday</h3>
                                    <p className="text-xs text-white/50">Inativa • 1.2M impressões</p>
                                </div>
                            </div>
                            <Button size="sm" variant="ghost" className="h-8 text-xs text-red-400">Remover</Button>
                        </div>
                        
                        {/* Undo Toast Mock */}
                        <div className="mt-4 bg-white/[0.03] border border-white/[0.08] rounded-lg p-3 flex items-center justify-between relative overflow-hidden">
                            <div className="flex items-center gap-3 relative z-10">
                                <Info className="w-4 h-4 text-white/40" />
                                <span className="text-xs text-white/60">Campanha excluída.</span>
                            </div>
                            <button className="relative z-10 flex items-center gap-2 text-xs font-medium text-[#ededed] hover:text-white bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-md transition-colors border border-white/5">
                                <RotateCcw className="w-3.5 h-3.5" />
                                Desfazer exclusão
                            </button>
                            
                            {/* Depleting progress bar */}
                            <div className="absolute bottom-0 left-0 h-0.5 bg-white/20 w-[60%]" />
                        </div>
                    </div>
                </section>

                {/* Variation 9: Lock/Unlock to Delete */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 9: Lock/Unlock Safeguard</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-6 shadow-xl flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-semibold text-[#ededed]">Apagar Histórico de Logs</h3>
                            <p className="text-xs text-white/50">Ação restrita apenas a administradores.</p>
                        </div>
                        
                        <div className="flex bg-[#000000] border border-white/[0.08] rounded-lg overflow-hidden p-1 shadow-inner">
                            <button className="flex items-center gap-2 px-3 py-2 rounded-md bg-white/5 text-white/40 hover:text-white hover:bg-white/10 transition-colors text-xs font-medium">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Desbloquear para excluir</span>
                            </button>
                            {/* Mocking the unlocked state side-by-side or as an alternative? We'll just show the locked state */}
                            {/* If it was unlocked, the button would look like this: 
                                <button className="flex items-center gap-2 px-4 py-2 rounded-md bg-red-500/10 text-red-400 border border-red-500/20 text-xs font-medium">
                                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                                </button>
                            */}
                        </div>
                    </div>
                </section>

                {/* Variation 10: Multi-Select Batch Delete */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 10: Batch Delete (Floating Action Bar)</div>
                    <div className="border border-white/[0.08] bg-[#000000] rounded-2xl h-48 relative overflow-hidden shadow-xl flex items-end justify-center pb-6">
                        {/* Fake background content */}
                        <div className="absolute inset-0 p-6 space-y-4 opacity-20">
                            {[1,2,3].map(i => (
                                <div key={i} className="flex items-center gap-4">
                                    <div className="w-4 h-4 rounded border border-white/40 bg-white/20" />
                                    <div className="h-4 w-48 bg-white/10 rounded" />
                                </div>
                            ))}
                        </div>

                        {/* Floating Action Bar */}
                        <div className="relative z-10 flex items-center justify-between bg-[#0a0a0a] border border-white/[0.12] rounded-full px-4 py-2 min-w-[320px] shadow-[0_10px_40px_rgba(0,0,0,0.8)] backdrop-blur-xl">
                            <div className="flex items-center gap-3">
                                <div className="bg-[#0070f3] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">3</div>
                                <span className="text-xs font-medium text-white/80">itens selecionados</span>
                            </div>
                            <div className="flex items-center gap-2 border-l border-white/10 pl-3 ml-1">
                                <button className="p-1.5 text-white/40 hover:text-white/80 hover:bg-white/5 rounded-md transition-colors"><X className="w-4 h-4" /></button>
                                <button className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-md text-xs font-medium transition-colors">
                                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Variation 11: Universal Dynamic Delete Component (Concept) */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 11: Universal Dynamic Component (State Adaptable)</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-6 shadow-xl space-y-8">
                        <div className="mb-2">
                            <h3 className="text-sm font-semibold text-[#ededed]">Conceito: Um único componente, múltiplas faces</h3>
                            <p className="text-xs text-white/50">O mesmo componente `ParetoDelete` se adapta dependendo da prop `severity`.</p>
                        </div>

                        {/* Severity: LOW */}
                        <div className="space-y-2">
                            <div className="text-[10px] font-mono text-blue-400">{'<ParetoDelete severity="low" itemName="Tag de Filtro" />'}</div>
                            <div className="bg-[#050505] border border-white/5 rounded-lg p-3 flex justify-between items-center">
                                <span className="text-sm text-white/80">Tag de Filtro</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-white/40">Tem certeza?</span>
                                    <Button size="sm" className="h-6 text-[10px] bg-red-500/10 hover:bg-red-500/20 text-red-400 px-2">Sim</Button>
                                </div>
                            </div>
                        </div>

                        {/* Severity: MEDIUM */}
                        <div className="space-y-2">
                            <div className="text-[10px] font-mono text-yellow-400">{'<ParetoDelete severity="medium" itemName="Painel de Vendas" />'}</div>
                            <div className="bg-[#000000] border border-white/[0.08] rounded-xl p-4 w-full max-w-sm">
                                <h4 className="text-sm font-semibold text-[#ededed] mb-1">Excluir Painel de Vendas?</h4>
                                <p className="text-xs text-white/50 mb-4">Esta ação não poderá ser desfeita.</p>
                                <div className="flex gap-2">
                                    <Button size="sm" variant="ghost" className="h-7 text-xs flex-1">Cancelar</Button>
                                    <Button size="sm" className="h-7 text-xs bg-[#f43f5e] hover:bg-[#e11d48] text-white flex-1">Excluir</Button>
                                </div>
                            </div>
                        </div>

                        {/* Severity: CRITICAL */}
                        <div className="space-y-2">
                            <div className="text-[10px] font-mono text-red-400">{'<ParetoDelete severity="critical" itemName="Integração Bancária" requireInput={true} />'}</div>
                            <div className="bg-[#000000] border border-red-500/20 rounded-xl p-4 w-full max-w-sm relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full blur-[40px] pointer-events-none" />
                                <h4 className="text-sm font-semibold text-red-400 mb-1 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> Exclusão Crítica</h4>
                                <p className="text-xs text-white/50 mb-3">Digite <span className="text-white font-mono">confirmar</span> para apagar.</p>
                                <input type="text" placeholder="confirmar" className="w-full bg-[#050505] border border-white/10 rounded px-3 py-1.5 text-xs font-mono text-white mb-3 focus:outline-none focus:border-red-500/50" />
                                <Button size="sm" className="w-full h-8 text-xs bg-red-500/10 text-red-400 border border-red-500/20" disabled>Deletar Integração</Button>
                            </div>
                        </div>

                    </div>
                </section>

                {/* Variation 12: Contextual Popover Delete */}
                <section>
                    <div className="text-xs font-mono tracking-widest text-white/30 uppercase mb-4">Var 12: Contextual Popover (No modals)</div>
                    <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl p-16 shadow-xl flex items-center justify-center relative">
                        
                        {/* Mocking a table row */}
                        <div className="flex items-center justify-between w-full max-w-sm bg-[#050505] border border-white/5 rounded-lg px-4 py-3">
                            <span className="text-sm text-white/80">Relatório Fiscal_v2.pdf</span>
                            
                            {/* The Popover triggering button */}
                            <div className="relative">
                                {/* Button active state */}
                                <button className="p-1.5 bg-red-500/10 text-red-400 rounded-md ring-1 ring-red-500/20 flex items-center justify-center">
                                    <Trash2 className="w-4 h-4" />
                                </button>

                                {/* The Popover Content (simulated open) */}
                                <div className="absolute right-0 top-full mt-2 w-48 bg-[#000000] border border-white/[0.12] rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.8)] p-1 z-20">
                                    <div className="px-3 py-2 border-b border-white/5 mb-1">
                                        <p className="text-xs font-medium text-[#ededed]">Remover arquivo?</p>
                                    </div>
                                    <div className="flex flex-col gap-0.5">
                                        <button className="text-left px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10 rounded-md transition-colors font-medium">Excluir permanentemente</button>
                                        <button className="text-left px-3 py-1.5 text-xs text-white/50 hover:bg-white/5 hover:text-white rounded-md transition-colors">Cancelar</button>
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </section>

            </div>
        </div>
    )
}
