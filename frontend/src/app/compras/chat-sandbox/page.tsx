'use client';

import React, { useState } from 'react';
import {
    CheckCircle2,
    Columns3,
    FileText,
    Grid,
    Layout,
    MessageSquare,
    Moon,
    Paperclip,
    RefreshCw,
    Send,
    Sliders,
    Sparkles,
    Sun,
    TrendingUp,
} from 'lucide-react';
import {
    INITIAL_MESSAGES,
    MOCK_USERS,
    REAL_OPERATION_CONTEXT,
    type SandboxMessage,
} from './mock-data';
import { VariationTimeline } from './components/VariationTimeline';
import { VariationTerminal } from './components/VariationTerminal';
import { VariationCollaborative } from './components/VariationCollaborative';
import { VariationAppleMessenger } from './components/VariationAppleMessenger';
import { VariationSlateDark } from './components/VariationSlateDark';
import { VariationWarmPaper } from './components/VariationWarmPaper';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type ActiveViewMode = 'v1' | 'v2' | 'v3' | 'v4' | 'v5' | 'v6' | 'split';
type ContainerWidthMode = 'sidebar' | 'medium' | 'full';

export default function ChatSandboxPage() {
    const [messages, setMessages] = useState<SandboxMessage[]>(INITIAL_MESSAGES);
    const [viewMode, setViewMode] = useState<ActiveViewMode>('v2');
    const [widthMode, setWidthMode] = useState<ContainerWidthMode>('sidebar');

    const currentUser = MOCK_USERS[0]; // Matheus Sampaio

    const handleSendMessage = (content: string) => {
        const newMessage: SandboxMessage = {
            id: Date.now(),
            author: currentUser,
            content,
            createdAt: new Date().toISOString(),
            reactions: [],
        };

        setMessages((prev) => [...prev, newMessage]);
        toast.success('Mensagem enviada');
    };

    const handleReact = (messageId: number, emoji: string) => {
        setMessages((prev) =>
            prev.map((msg) => {
                if (msg.id !== messageId) return msg;
                const existingReactions = msg.reactions || [];
                const found = existingReactions.find((r) => r.emoji === emoji);

                if (found) {
                    if (found.hasReacted) {
                        return {
                            ...msg,
                            reactions: existingReactions
                                .map((r) =>
                                    r.emoji === emoji
                                        ? { ...r, count: r.count - 1, hasReacted: false }
                                        : r
                                )
                                .filter((r) => r.count > 0),
                        };
                    }
                    return {
                        ...msg,
                        reactions: existingReactions.map((r) =>
                            r.emoji === emoji
                                ? { ...r, count: r.count + 1, hasReacted: true }
                                : r
                        ),
                    };
                }

                return {
                    ...msg,
                    reactions: [...existingReactions, { emoji, count: 1, hasReacted: true }],
                };
            })
        );
    };

    const handleSimulateRealEvent = (
        type: 'phase' | 'approval' | 'document' | 'mention'
    ) => {
        let eventMsg: SandboxMessage;

        if (type === 'phase') {
            eventMsg = {
                id: Date.now(),
                author: {
                    id: 'system',
                    name: 'Sistema Pareto',
                    email: 'system@pareto.io',
                    role: 'Sistema',
                    status: 'online',
                },
                content: 'Fase da operação alterada para Embarcado por Fernando Nery · Hoje às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                createdAt: new Date().toISOString(),
                isSystemEvent: true,
            };
            toast.info('Simulação: Evento de avanço de fase gerado');
        } else if (type === 'approval') {
            eventMsg = {
                id: Date.now(),
                author: {
                    id: 'system',
                    name: 'Sistema Pareto',
                    email: 'system@pareto.io',
                    role: 'Sistema',
                    status: 'online',
                },
                content: 'Aprovação executiva formalizada pela Diretoria (FOB US$ 68.400) · Hoje às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                createdAt: new Date().toISOString(),
                isSystemEvent: true,
                systemEvent: {
                    title: 'Operação Aprovada',
                    badge: 'Aprovada',
                    highlightValue: 'FOB: US$ 68.400,00',
                },
            };
            toast.success('Simulação: Aprovação da Diretoria registrada');
        } else if (type === 'document') {
            eventMsg = {
                id: Date.now(),
                author: MOCK_USERS[1], // Fernando
                content: 'Acabei de anexar a Commercial Invoice final e o Packing List da fábrica de Ningbo na aba de Anexos da operação.',
                createdAt: new Date().toISOString(),
                attachment: {
                    id: `doc_${Date.now()}`,
                    name: 'Commercial_Invoice_INV-8902.pdf',
                    docType: 'ci',
                    size: '348 KB',
                    url: '#',
                },
                reactions: [{ emoji: '📄', count: 1, hasReacted: true }],
            };
            toast.info('Simulação: Documento anexado por Fernando Nery');
        } else {
            eventMsg = {
                id: Date.now(),
                author: MOCK_USERS[2], // Camila
                content: '@Matheus Sampaio o banco acabou de enviar a confirmação da remessa do sinal (30%). Câmbio liquidado.',
                createdAt: new Date().toISOString(),
                reactions: [{ emoji: '💵', count: 2, hasReacted: true }],
            };
            toast.info('Simulação: Mensagem de Camila para Matheus');
        }

        setMessages((prev) => [...prev, eventMsg]);
    };

    const handleReset = () => {
        setMessages(INITIAL_MESSAGES);
        toast.info('Histórico restaurado para o estado inicial');
    };

    return (
        <div className="flex flex-col min-h-screen bg-muted/20 text-foreground pb-12">
            {/* Top Operational Workbench Control Bar */}
            <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md px-4 py-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 max-w-7xl mx-auto">
                    {/* Title & Context */}
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                            <MessageSquare className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-foreground">
                                    6 Variações de Design · Chat & Diário da Operação
                                </h1>
                                <Badge variant="secondary" className="text-[10px] font-mono">
                                    {REAL_OPERATION_CONTEXT.name}
                                </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Balões com contraste nítido em relação ao fundo · Sem abas, sem pills e sem ruído
                            </p>
                        </div>
                    </div>

                    {/* View Switcher & Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Variation Switcher Tabs */}
                        <div className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-xs font-medium overflow-x-auto max-w-full">
                            <button
                                onClick={() => setViewMode('v1')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap",
                                    viewMode === 'v1'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                V1 · Balões
                            </button>

                            <button
                                onClick={() => setViewMode('v2')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap",
                                    viewMode === 'v2'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                V2 · Linear (Sem Balão)
                            </button>

                            <button
                                onClick={() => setViewMode('v3')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap",
                                    viewMode === 'v3'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                V3 · Bento Cards
                            </button>

                            <button
                                onClick={() => setViewMode('v4')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap font-medium text-blue-600 dark:text-blue-400",
                                    viewMode === 'v4'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "hover:text-foreground"
                                )}
                            >
                                V4 · Apple Pro
                            </button>

                            <button
                                onClick={() => setViewMode('v5')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap font-medium text-emerald-600 dark:text-emerald-400",
                                    viewMode === 'v5'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "hover:text-foreground"
                                )}
                            >
                                V5 · FinTech Dark
                            </button>

                            <button
                                onClick={() => setViewMode('v6')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap font-medium text-amber-700 dark:text-amber-400",
                                    viewMode === 'v6'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "hover:text-foreground"
                                )}
                            >
                                V6 · Warm Paper
                            </button>

                            <button
                                onClick={() => setViewMode('split')}
                                className={cn(
                                    "px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap flex items-center gap-1",
                                    viewMode === 'split'
                                        ? "bg-background text-foreground shadow-xs font-semibold"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Columns3 className="h-3 w-3" />
                                <span>Comparar Lado a Lado</span>
                            </button>
                        </div>

                        {/* Width Size Switcher */}
                        {viewMode !== 'split' && (
                            <div className="hidden sm:inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-xs font-medium">
                                <button
                                    onClick={() => setWidthMode('sidebar')}
                                    className={cn(
                                        "px-2.5 py-1.5 rounded-md transition-colors cursor-pointer",
                                        widthMode === 'sidebar'
                                            ? "bg-background text-foreground shadow-xs font-semibold"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                    title="Exata largura do painel lateral atual (380px)"
                                >
                                    Sidebar (380px)
                                </button>
                                <button
                                    onClick={() => setWidthMode('medium')}
                                    className={cn(
                                        "px-2.5 py-1.5 rounded-md transition-colors cursor-pointer",
                                        widthMode === 'medium'
                                            ? "bg-background text-foreground shadow-xs font-semibold"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                    title="Largura média (600px)"
                                >
                                    Médio (600px)
                                </button>
                                <button
                                    onClick={() => setWidthMode('full')}
                                    className={cn(
                                        "px-2.5 py-1.5 rounded-md transition-colors cursor-pointer",
                                        widthMode === 'full'
                                            ? "bg-background text-foreground shadow-xs font-semibold"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                    title="Largura total (100%)"
                                >
                                    100%
                                </button>
                            </div>
                        )}

                        <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs text-muted-foreground"
                            onClick={handleReset}
                        >
                            <RefreshCw className="h-3 w-3" />
                            <span>Resetar</span>
                        </Button>
                    </div>
                </div>

                {/* Real-World Action Simulator Bar */}
                <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border/40 max-w-7xl mx-auto overflow-x-auto text-xs">
                    <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                            Injetar Eventos:
                        </span>
                        <button
                            onClick={() => handleSimulateRealEvent('phase')}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 font-medium hover:bg-muted transition-colors cursor-pointer text-xs"
                        >
                            <TrendingUp className="h-3.5 w-3.5 text-blue-500" />
                            <span>Avanço de Fase</span>
                        </button>
                        <button
                            onClick={() => handleSimulateRealEvent('approval')}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 font-medium hover:bg-muted transition-colors cursor-pointer text-xs"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Aprovação da Diretoria</span>
                        </button>
                        <button
                            onClick={() => handleSimulateRealEvent('document')}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 font-medium hover:bg-muted transition-colors cursor-pointer text-xs"
                        >
                            <FileText className="h-3.5 w-3.5 text-purple-500" />
                            <span>Anexo de Fatura (CI)</span>
                        </button>
                        <button
                            onClick={() => handleSimulateRealEvent('mention')}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 font-medium hover:bg-muted transition-colors cursor-pointer text-xs"
                        >
                            <MessageSquare className="h-3.5 w-3.5 text-amber-500" />
                            <span>Mensagem da Camila</span>
                        </button>
                    </div>

                    <div className="text-[11px] text-muted-foreground shrink-0 pl-2">
                        Enviando como: <strong className="text-foreground">{currentUser.name}</strong>
                    </div>
                </div>
            </header>

            {/* Main Content Area */}
            <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col">
                {/* Single Variation View */}
                {viewMode !== 'split' && (
                    <div className="flex-1 flex flex-col items-center justify-start">
                        {/* Variation Description Card */}
                        <div className="w-full max-w-3xl mb-4 p-3.5 rounded-xl border border-border bg-card shadow-2xs flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                                    {viewMode === 'v1' && <MessageSquare className="h-5 w-5 text-blue-500" />}
                                    {viewMode === 'v2' && <Layout className="h-5 w-5 text-emerald-500" />}
                                    {viewMode === 'v3' && <Sliders className="h-5 w-5 text-purple-500" />}
                                    {viewMode === 'v4' && <Sparkles className="h-5 w-5 text-blue-500" />}
                                    {viewMode === 'v5' && <Moon className="h-5 w-5 text-emerald-400" />}
                                    {viewMode === 'v6' && <Sun className="h-5 w-5 text-amber-500" />}
                                </div>
                                <div>
                                    <h2 className="text-xs font-bold text-foreground">
                                        {viewMode === 'v1' && 'Variação 1: Balões Modernos (Fundo Cinza #f0f2f5 vs Balões Brancos e Azuis)'}
                                        {viewMode === 'v2' && 'Variação 2: Linear Editorial (Totalmente sem Balões, Trilha Contínua)'}
                                        {viewMode === 'v3' && 'Variação 3: Bento Cards (Cards Operacionais Estruturados com Bordas)'}
                                        {viewMode === 'v4' && 'Variação 4: Apple / iMessage Pro (Fundo Slate Frio #e8ecf2 + Balão Branco Puro vs Azul iOS)'}
                                        {viewMode === 'v5' && 'Variação 5: FinTech Dark Slate (Fundo Escuro #111215 + Balão Esmeralda vs Grafite)'}
                                        {viewMode === 'v6' && 'Variação 6: Warm Paper / Telegram Pro (Fundo Aquecido #f4f1ea + Balão Índigo vs Branco Pérola)'}
                                    </h2>
                                    <p className="text-[11px] text-muted-foreground">
                                        {viewMode === 'v1' && 'Fundo do chat em tom cinza suave (#f0f2f5) destacando os balões brancos dos colegas e azul vibrante para você. Timestamp no canto interno do balão.'}
                                        {viewMode === 'v2' && 'Abordagem editorial para executivos: zero balões, texto corrido com tipografia apurada e avatares conectados por trilha vertical.'}
                                        {viewMode === 'v3' && 'Cada mensagem ou evento é um card contido com identificação formal (avatar + cargo) e borda de destaque esmeralda para auditoria.'}
                                        {viewMode === 'v4' && 'Inspirado no iOS/macOS: fundo frio acinzentado, balões brancos puros com sombra suave e balão azul gradiente para suas mensagens.'}
                                        {viewMode === 'v5' && 'Inspirado em terminais de alta performance e Raycast Dark: fundo grafite profundo com balões em contraste verde esmeralda e carvão fosco.'}
                                        {viewMode === 'v6' && 'Estilo clássico de diário de bordo com fundo levemente aquecido (#f4f1ea), balões em azul índigo profundo e branco pérola.'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Interactive Container with selected width */}
                        <div
                            className={cn(
                                "w-full transition-all duration-200 h-[680px]",
                                widthMode === 'sidebar' && "max-w-[380px]",
                                widthMode === 'medium' && "max-w-[600px]",
                                widthMode === 'full' && "max-w-3xl"
                            )}
                        >
                            {viewMode === 'v1' && (
                                <VariationTimeline
                                    messages={messages}
                                    onSendMessage={handleSendMessage}
                                    onReact={handleReact}
                                />
                            )}
                            {viewMode === 'v2' && (
                                <VariationTerminal
                                    messages={messages}
                                    onSendMessage={handleSendMessage}
                                    onReact={handleReact}
                                />
                            )}
                            {viewMode === 'v3' && (
                                <VariationCollaborative
                                    messages={messages}
                                    onSendMessage={handleSendMessage}
                                    onReact={handleReact}
                                />
                            )}
                            {viewMode === 'v4' && (
                                <VariationAppleMessenger
                                    messages={messages}
                                    onSendMessage={handleSendMessage}
                                    onReact={handleReact}
                                />
                            )}
                            {viewMode === 'v5' && (
                                <VariationSlateDark
                                    messages={messages}
                                    onSendMessage={handleSendMessage}
                                    onReact={handleReact}
                                />
                            )}
                            {viewMode === 'v6' && (
                                <VariationWarmPaper
                                    messages={messages}
                                    onSendMessage={handleSendMessage}
                                    onReact={handleReact}
                                />
                            )}
                        </div>
                    </div>
                )}

                {/* Multi-view Side-by-Side Comparison */}
                {viewMode === 'split' && (
                    <div className="flex-1 flex flex-col gap-4">
                        <div className="p-3 rounded-lg border border-border bg-card text-xs text-muted-foreground flex items-center justify-between">
                            <span>
                                💡 <strong>Visualização Comparativa de Balões & Contrastes</strong>: Veja as 3 variações com maior contraste de fundo lado a lado na largura padrão (380px).
                            </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 h-[720px]">
                            {/* Column 1: V1 Balões Modernos */}
                            <div className="flex flex-col h-full">
                                <div className="mb-2 flex items-center justify-between px-1">
                                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                        <MessageSquare className="h-3.5 w-3.5 text-blue-500" />
                                        V1 · Balões (#f0f2f5)
                                    </span>
                                    <Badge variant="outline" className="text-[10px]">Messenger</Badge>
                                </div>
                                <div className="flex-1 min-h-0">
                                    <VariationTimeline
                                        messages={messages}
                                        onSendMessage={handleSendMessage}
                                        onReact={handleReact}
                                    />
                                </div>
                            </div>

                            {/* Column 2: V4 Apple Pro */}
                            <div className="flex flex-col h-full">
                                <div className="mb-2 flex items-center justify-between px-1">
                                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                        <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                                        V4 · Apple Pro (Slate Frio)
                                    </span>
                                    <Badge variant="outline" className="text-[10px]">iOS / macOS</Badge>
                                </div>
                                <div className="flex-1 min-h-0">
                                    <VariationAppleMessenger
                                        messages={messages}
                                        onSendMessage={handleSendMessage}
                                        onReact={handleReact}
                                    />
                                </div>
                            </div>

                            {/* Column 3: V6 Warm Paper */}
                            <div className="flex flex-col h-full">
                                <div className="mb-2 flex items-center justify-between px-1">
                                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                        <Sun className="h-3.5 w-3.5 text-amber-500" />
                                        V6 · Warm Paper (Índigo)
                                    </span>
                                    <Badge variant="outline" className="text-[10px]">Diário Quente</Badge>
                                </div>
                                <div className="flex-1 min-h-0">
                                    <VariationWarmPaper
                                        messages={messages}
                                        onSendMessage={handleSendMessage}
                                        onReact={handleReact}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
