'use client';

import { Textarea } from "@/components/ui/textarea"
import React, { useState } from 'react';
import {
    CheckCircle2,
    Download,
    FileText,
    Paperclip,
    Send,
    TrendingUp,
} from 'lucide-react';
import {
    type SandboxMessage,
    REAL_OPERATION_CONTEXT,
} from '../mock-data';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BareButton, Button } from "@/components/ui/button";
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface VariationProps {
    messages: SandboxMessage[];
    onSendMessage: (content: string) => void;
    onReact: (messageId: number, emoji: string) => void;
}

export function VariationTerminal({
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

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="flex flex-col h-full bg-background border border-border/80 rounded-2xl overflow-hidden shadow-sm font-sans">
            {/* Header: Linear Issue Style */}
            <header className="px-4 py-3 border-b border-border/60 bg-muted/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-muted-foreground">#38</span>
                    <h3 className="text-xs font-semibold text-foreground tracking-tight">
                        Histórico & Notas · {REAL_OPERATION_CONTEXT.name}
                    </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
                    <span>Câmbio R$ {REAL_OPERATION_CONTEXT.exchangeRate.toFixed(2)}</span>
                    <span>·</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {REAL_OPERATION_CONTEXT.status}
                    </span>
                </div>
            </header>

            {/* Linear Timeline Thread - NO BUBBLES */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6 relative before:absolute before:left-7.5 before:top-6 before:bottom-6 before:w-px before:bg-border/60">
                {messages.map((msg) => {
                    // System Audit Node
                    if (msg.isSystemEvent) {
                        return (
                            <div key={msg.id} className="relative flex items-center gap-3.5 pl-1.5 z-10">
                                <div className="h-5 w-5 rounded-full bg-background border-2 border-emerald-500/70 flex items-center justify-center shrink-0">
                                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                </div>
                                <div className="flex-1 text-xs text-muted-foreground">
                                    <span className="font-medium text-foreground">{msg.content}</span>
                                </div>
                            </div>
                        );
                    }

                    // Editorial Comment Node
                    return (
                        <div key={msg.id} className="relative flex items-start gap-3.5 pl-1 z-10 group">
                            {/* Author Avatar on vertical thread */}
                            <Avatar className="h-6 w-6 shrink-0 mt-0.5 ring-2 ring-background">
                                <AvatarImage src={msg.author.avatar} alt={msg.author.name} />
                                <AvatarFallback className="text-[10px] font-bold bg-muted text-foreground">
                                    {msg.author.name.slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>

                            {/* Comment Body */}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-xs font-semibold text-foreground tracking-tight">
                                        {msg.author.name}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                        {msg.author.role}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground/80 font-mono ml-auto">
                                        {new Date(msg.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>

                                <p className="text-xs text-foreground/90 leading-relaxed break-words whitespace-pre-wrap">
                                    {msg.content}
                                </p>

                                {/* Document Card */}
                                {msg.attachment && (
                                    <div className="mt-2.5 flex items-center justify-between p-2 rounded-lg border border-border/80 bg-card hover:bg-muted/40 transition-colors">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <FileText className="h-4 w-4 text-purple-500 shrink-0" />
                                            <div className="min-w-0">
                                                <span className="text-xs font-medium text-foreground truncate block">
                                                    {msg.attachment.name}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground font-mono">
                                                    {msg.attachment.size} · Documento Oficial
                                                </span>
                                            </div>
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
                                            onClick={() => toast.info(`Baixando ${msg.attachment?.name}...`)}
                                        >
                                            <Download className="h-3 w-3" />
                                            <span>Baixar</span>
                                        </Button>
                                    </div>
                                )}

                                {/* Reactions */}
                                {msg.reactions && msg.reactions.length > 0 && (
                                    <div className="mt-2 flex items-center gap-1">
                                        {msg.reactions.map((rx, idx) => (
                                            <BareButton
                                                key={idx}
                                                onClick={() => onReact(msg.id, rx.emoji)}
                                                className={cn(
                                                    "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border transition-colors cursor-pointer",
                                                    rx.hasReacted ? "bg-primary/10 border-primary/30 text-primary font-bold" : "bg-card border-border text-muted-foreground"
                                                )}
                                            >
                                                <span>{rx.emoji}</span>
                                                <span>{rx.count}</span>
                                            </BareButton>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Editorial Composer (Notion/Linear style) */}
            <div className="p-3.5 border-t border-border/60 bg-muted/10">
                <div className="card-surface-elevated rounded-xl border border-border bg-card p-2 focus-within:border-primary/60 transition-colors">
                    <Textarea
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Deixe uma nota ou comentário sobre a operação... (Ctrl+Enter para enviar)"
                        rows={2}
                        className="w-full resize-none bg-transparent px-1.5 pt-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />

                    <div className="flex items-center justify-between pt-2 border-t border-border/40 px-1">
                        <BareButton
                            type="button"
                            onClick={() => toast.info('Anexar arquivo de fatura ou packing list')}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted transition-colors cursor-pointer"
                        >
                            <Paperclip className="h-3.5 w-3.5" />
                            <span>Anexo</span>
                        </BareButton>

                        <Button
                            size="sm"
                            className="h-7 px-3 text-xs gap-1.5 rounded-lg"
                            disabled={!inputText.trim()}
                            onClick={handleSend}
                        >
                            <span>Comentar</span>
                            <Send className="h-3 w-3" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
