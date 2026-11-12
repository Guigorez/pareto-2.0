'use client';

import { Input } from "@/components/ui/input"
import React, { useState } from 'react';
import {
    Download,
    FileText,
    Paperclip,
    Send,
    User,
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

export function VariationTimeline({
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
        <div className="flex flex-col h-full bg-card border border-border/80 rounded-2xl overflow-hidden shadow-sm font-sans">
            {/* Minimalist Header - NO PILLS, NO TABS */}
            <header className="px-4 py-3 border-b border-border/50 bg-background flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                    <h3 className="text-xs font-semibold text-foreground tracking-tight truncate">
                        Notas da Operação · {REAL_OPERATION_CONTEXT.name}
                    </h3>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                    {REAL_OPERATION_CONTEXT.status}
                </span>
            </header>

            {/* Bubble Feed - Clear contrast between background and bubbles */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#f0f2f5] dark:bg-[#0f1012]">
                {messages.map((msg) => {
                    // Centered System Metadata
                    if (msg.isSystemEvent) {
                        return (
                            <div key={msg.id} className="py-2 text-center">
                                <span className="text-xs text-muted-foreground/90 font-medium px-3 py-1 rounded-full bg-white/70 dark:bg-zinc-800/70 border border-border/50 shadow-2xs">
                                    {msg.content}
                                </span>
                            </div>
                        );
                    }

                    const isMe = msg.author.isCurrentUser;

                    return (
                        <div
                            key={msg.id}
                            className={cn(
                                "flex items-end gap-2.5 max-w-[85%]",
                                isMe ? "ml-auto justify-end" : "mr-auto justify-start"
                            )}
                        >
                            {/* Avatar on the left for incoming messages */}
                            {!isMe && (
                                <Avatar className="h-7 w-7 shrink-0 mb-0.5 ring-1 ring-border/40 shadow-xs">
                                    <AvatarImage src={msg.author.avatar} alt={msg.author.name} />
                                    <AvatarFallback className="text-[10px] font-bold bg-muted text-foreground">
                                        <User className="h-3.5 w-3.5 text-muted-foreground" />
                                    </AvatarFallback>
                                </Avatar>
                            )}

                            {/* Bubble */}
                            <div className="flex flex-col gap-1 min-w-0">
                                <div
                                    className={cn(
                                        "relative px-4 py-3 rounded-2xl shadow-xs leading-relaxed text-xs transition-colors",
                                        isMe
                                            ? "bg-blue-600 text-white rounded-br-xs"
                                            : "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-700/80 rounded-bl-xs"
                                    )}
                                >
                                    <p className="whitespace-pre-wrap break-words pr-2">
                                        {msg.content}
                                    </p>

                                    {/* Document Attachment Card */}
                                    {msg.attachment && (
                                        <div
                                            className={cn(
                                                "mt-2.5 flex items-center justify-between p-2 rounded-xl border text-xs",
                                                isMe
                                                    ? "bg-white/10 border-white/20 text-white"
                                                    : "bg-background border-border/60 text-foreground"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                                <span className="truncate font-medium text-[11px]">
                                                    {msg.attachment.name}
                                                </span>
                                            </div>
                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                className="h-5 w-5 hover:bg-black/10 dark:hover:bg-white/10"
                                                onClick={() => toast.info(`Download de ${msg.attachment?.name}`)}
                                            >
                                                <Download className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    )}

                                    {/* Inline Timestamp in bottom-right corner */}
                                    <div
                                        className={cn(
                                            "mt-1 text-right text-[10px] tabular-nums",
                                            isMe ? "text-blue-100/80" : "text-muted-foreground"
                                        )}
                                    >
                                        {new Date(msg.createdAt).toLocaleTimeString('pt-BR', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })}
                                    </div>
                                </div>

                                {/* Reactions */}
                                {msg.reactions && msg.reactions.length > 0 && (
                                    <div className={cn("flex items-center gap-1 px-1", isMe && "justify-end")}>
                                        {msg.reactions.map((rx, idx) => (
                                            <BareButton
                                                key={idx}
                                                onClick={() => onReact(msg.id, rx.emoji)}
                                                className={cn(
                                                    "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] border cursor-pointer",
                                                    rx.hasReacted
                                                        ? "bg-primary/10 border-primary/30 text-primary font-bold"
                                                        : "bg-card border-border text-muted-foreground"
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

            {/* Bottom Input Box - Matching Reference Photo */}
            <div className="p-3.5 border-t border-border/50 bg-background">
                <div className="card-surface-elevated relative rounded-2xl border border-border/80 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15 bg-card transition-all p-1.5">
                    <Input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Write a message to the team..."
                        className="w-full h-9 px-3 text-xs bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />

                    <div className="flex items-center justify-between px-2 pt-1 border-t border-border/30">
                        <BareButton
                            type="button"
                            onClick={() => toast.info('Anexar fatura ou documento')}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            title="Anexar arquivo"
                        >
                            <Paperclip className="h-3.5 w-3.5" />
                        </BareButton>

                        <Button
                            size="sm"
                            className="h-7 px-3 text-xs rounded-xl gap-1 bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                            disabled={!inputText.trim()}
                            onClick={handleSend}
                        >
                            <span>Enviar</span>
                            <Send className="h-2.5 w-2.5" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
