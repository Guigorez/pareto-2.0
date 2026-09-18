'use client';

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
import { Button } from '@/components/ui/button';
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
        <div className="flex flex-col h-full bg-muted/20 border border-border/80 rounded-2xl overflow-hidden shadow-sm font-sans">
            {/* Header: Clean Bento Style */}
            <header className="px-4 py-3 border-b border-border bg-card flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-md bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center text-xs font-bold font-mono">
                        C5
                    </div>
                    <div>
                        <h3 className="text-xs font-bold text-foreground tracking-tight">
                            Registro de Ocorrências · {REAL_OPERATION_CONTEXT.name}
                        </h3>
                    </div>
                </div>
                <Badge variant="outline" className="text-[10px] bg-background">
                    {messages.length} notas
                </Badge>
            </header>

            {/* Structured Card Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/30">
                {messages.map((msg) => {
                    // System Milestone Card with Accent Border
                    if (msg.isSystemEvent) {
                        return (
                            <div
                                key={msg.id}
                                className="rounded-xl border border-border/80 border-l-4 border-l-emerald-500 bg-card p-3 shadow-2xs"
                            >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <div className="flex items-center gap-1.5">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                        <span className="text-xs font-semibold text-foreground">
                                            {msg.systemEvent?.title || 'Marco do Sistema'}
                                        </span>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground font-mono">
                                        {new Date(msg.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {msg.content}
                                </p>
                                {msg.systemEvent?.highlightValue && (
                                    <div className="mt-2 text-[10px] font-mono font-medium px-2 py-1 rounded bg-muted text-foreground inline-block">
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
                            className="rounded-xl border border-border/80 bg-card p-3.5 shadow-2xs hover:border-border transition-all"
                        >
                            {/* Card Header: Author Info + Role Pill */}
                            <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-border/40">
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
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-muted text-muted-foreground font-medium">
                                        {msg.author.role}
                                    </span>
                                </div>

                                <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                    {new Date(msg.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>

                            {/* Card Body */}
                            <p className="text-xs text-foreground/90 leading-relaxed break-words whitespace-pre-wrap">
                                {msg.content}
                            </p>

                            {/* Document File Card inside */}
                            {msg.attachment && (
                                <div className="mt-3 flex items-center justify-between p-2 rounded-lg border border-border bg-muted/40">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <FileText className="h-4 w-4 text-purple-500 shrink-0" />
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
                                        <button
                                            key={idx}
                                            onClick={() => onReact(msg.id, rx.emoji)}
                                            className={cn(
                                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer",
                                                rx.hasReacted ? "bg-primary/10 border-primary/30 text-primary font-bold" : "bg-muted/40 border-border text-muted-foreground"
                                            )}
                                        >
                                            <span>{rx.emoji}</span>
                                            <span>{rx.count}</span>
                                        </button>
                                    ))}
                                    <button
                                        onClick={() => onReact(msg.id, '👍')}
                                        className="h-6 w-6 rounded hover:bg-muted text-muted-foreground flex items-center justify-center text-xs transition-colors cursor-pointer"
                                        title="Adicionar reação"
                                    >
                                        <Smile className="h-3 w-3" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Bottom Composer */}
            <div className="p-3 border-t border-border bg-card">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => toast.info('Anexar fatura ou comprovante')}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Anexar arquivo"
                    >
                        <Paperclip className="h-4 w-4" />
                    </button>

                    <div className="relative flex-1">
                        <input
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
