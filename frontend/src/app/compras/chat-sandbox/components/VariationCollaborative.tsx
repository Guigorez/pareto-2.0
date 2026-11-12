'use client';

import { Input } from "@/components/ui/input"
import React, { useState } from 'react';
import {
    CheckCircle2,
    Download,
    FileText,
    Paperclip,
    Send,
    Smile,
} from 'lucide-react';
import {
    type SandboxMessage,
    REAL_OPERATION_CONTEXT,
} from '../mock-data';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { BareButton, Button } from "@/components/ui/button";
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface VariationProps {
    messages: SandboxMessage[];
    onSendMessage: (content: string) => void;
    onReact: (messageId: number, emoji: string) => void;
}

export function VariationCollaborative({
    messages,
    onSendMessage,
    onReact,
}: VariationProps) {
    const [inputText, setInputText] = useState('');

    const handleSend = () => {
        if (!inputText.trim()) return;
        onSendMessage(inputText);
        setInputText('');
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="flex flex-col h-full bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl overflow-hidden shadow-xs font-sans">
            {/* Header: Clean Bento Style */}
            <header className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-md bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-xs font-bold font-mono tabular-nums">
                        C5
                    </div>
                    <div>
                        <h3 className="text-xs font-semibold text-foreground tracking-tight">
                            Registro de Ocorrências · {REAL_OPERATION_CONTEXT.name}
                        </h3>
                    </div>
                </div>
                <Badge variant="outline" className="text-[10px] font-mono tabular-nums bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80">
                    {messages.length} notas
                </Badge>
            </header>

            {/* Structured Card Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-50/40 dark:bg-[#131316]/60">
                {messages.map((msg) => {
                    // System Milestone Card
                    if (msg.isSystemEvent) {
                        return (
                            <div
                                key={msg.id}
                                className="card-surface-elevated rounded-xl border border-emerald-500/25 bg-white dark:bg-[#131316] p-3 shadow-xs"
                            >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <div className="flex items-center gap-1.5">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                        <span className="text-xs font-semibold text-foreground">
                                            {msg.systemEvent?.title || 'Marco do Sistema'}
                                        </span>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                                        {new Date(msg.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {msg.content}
                                </p>
                                {msg.systemEvent?.highlightValue && (
                                    <div className="mt-2 text-[10px] font-mono tabular-nums font-medium px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 text-foreground inline-block">
                                        {msg.systemEvent.highlightValue}
                                    </div>
                                )}
                            </div>
                        );
                    }

                    // Structured Note Card
                    return (
                        <div
                            key={msg.id}
                            className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3.5 shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                        >
                            {/* Card Header: Author Info + Role Pill */}
                            <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-zinc-200/60 dark:border-zinc-800/60">
                                <div className="flex items-center gap-2 min-w-0">
                                    <Avatar className="h-6 w-6 ring-1 ring-border">
                                        <AvatarImage src={msg.author.avatar} alt={msg.author.name} />
                                        <AvatarFallback className="text-[10px] font-bold">
                                            {msg.author.name.slice(0, 2).toUpperCase()}
                                        </AvatarFallback>
                                    </Avatar>
                                    <span className="text-xs font-semibold text-foreground truncate">
                                        {msg.author.name}
                                    </span>
                                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-muted-foreground font-medium">
                                        {msg.author.role}
                                    </span>
                                </div>

                                <span className="text-[10px] text-muted-foreground font-mono tabular-nums shrink-0">
                                    {new Date(msg.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>

                            {/* Card Body */}
                            <p className="text-xs text-foreground/90 leading-relaxed break-words whitespace-pre-wrap">
                                {msg.content}
                            </p>

                            {/* Document File Card inside */}
                            {msg.attachment && (
                                <div className="mt-3 flex items-center justify-between p-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <FileText className="h-4 w-4 text-indigo-500 shrink-0" />
                                        <div className="min-w-0">
                                            <span className="text-xs font-medium text-foreground truncate block">
                                                {msg.attachment.name}
                                            </span>
                                            <span className="text-[10px] text-muted-foreground font-mono">
                                                {msg.attachment.size}
                                            </span>
                                        </div>
                                    </div>
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                        onClick={() => toast.info(`Download de ${msg.attachment?.name}`)}
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            )}

                            {/* Card Footer: Reactions */}
                            <div className="mt-2.5 pt-2 flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1">
                                    {msg.reactions?.map((rx, idx) => (
                                        <BareButton
                                            key={idx}
                                            onClick={() => onReact(msg.id, rx.emoji)}
                                            className={cn(
                                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer",
                                                rx.hasReacted ? "bg-primary/10 border-primary/30 text-primary font-bold" : "bg-muted/40 border-border text-muted-foreground"
                                            )}
                                        >
                                            <span>{rx.emoji}</span>
                                            <span>{rx.count}</span>
                                        </BareButton>
                                    ))}
                                    <BareButton
                                        onClick={() => onReact(msg.id, '👍')}
                                        className="h-6 w-6 rounded hover:bg-muted text-muted-foreground flex items-center justify-center text-xs transition-colors cursor-pointer"
                                        title="Adicionar reação"
                                    >
                                        <Smile className="h-3 w-3" />
                                    </BareButton>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Bottom Composer */}
            <div className="p-3 border-t border-border bg-card">
                <div className="flex items-center gap-2">
                    <BareButton
                        type="button"
                        onClick={() => toast.info('Anexar fatura ou comprovante')}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Anexar arquivo"
                    >
                        <Paperclip className="h-4 w-4" />
                    </BareButton>

                    <div className="relative flex-1">
                        <Input
                            type="text"
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Registrar nota na operação..."
                            className="w-full h-9 px-3 text-xs bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60"
                        />
                    </div>

                    <Button
                        size="sm"
                        className="h-9 px-3.5 text-xs rounded-xl gap-1.5"
                        disabled={!inputText.trim()}
                        onClick={handleSend}
                    >
                        <span>Salvar</span>
                        <Send className="h-3 w-3" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
