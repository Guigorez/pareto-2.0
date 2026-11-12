'use client';

import { Input } from "@/components/ui/input"
import React, { useState } from 'react';
import {
    Check,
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

export function VariationAppleMessenger({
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
        <div className="flex flex-col h-full bg-[#e8ecf2] dark:bg-[#111317] border border-border/80 rounded-2xl overflow-hidden shadow-sm font-sans">
            {/* Header: macOS / iOS Minimalist Navigation Bar */}
            <header className="px-4 py-3 border-b border-border/40 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-md flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-white text-[11px] font-bold">
                        C5
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-xs font-semibold text-foreground tracking-tight truncate">
                            {REAL_OPERATION_CONTEXT.name}
                        </h3>
                        <p className="text-[10px] text-muted-foreground truncate">
                            {REAL_OPERATION_CONTEXT.supplier}
                        </p>
                    </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/20">
                    {REAL_OPERATION_CONTEXT.status}
                </span>
            </header>

            {/* Bubble Feed - High Contrast Cold Slate Background */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {messages.map((msg) => {
                    if (msg.isSystemEvent) {
                        return (
                            <div key={msg.id} className="py-1 text-center">
                                <span className="text-[11px] text-muted-foreground font-medium px-3 py-1 rounded-full bg-white/60 dark:bg-zinc-800/60 border border-border/40 shadow-2xs">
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
                                "flex items-end gap-2 max-w-[85%]",
                                isMe ? "ml-auto justify-end" : "mr-auto justify-start"
                            )}
                        >
                            {!isMe && (
                                <Avatar className="h-7 w-7 shrink-0 mb-0.5 ring-2 ring-white dark:ring-zinc-900 shadow-xs">
                                    <AvatarImage src={msg.author.avatar} alt={msg.author.name} />
                                    <AvatarFallback className="text-[10px] font-bold">
                                        <User className="h-3.5 w-3.5" />
                                    </AvatarFallback>
                                </Avatar>
                            )}

                            <div className="flex flex-col gap-1 min-w-0">
                                {!isMe && (
                                    <span className="text-[10px] font-medium text-muted-foreground px-1">
                                        {msg.author.name} · {msg.author.role}
                                    </span>
                                )}

                                {/* High contrast bubble */}
                                <div
                                    className={cn(
                                        "relative px-4 py-2.5 rounded-2xl text-xs leading-relaxed transition-all shadow-xs",
                                        isMe
                                            ? "bg-gradient-to-b from-blue-500 to-blue-600 text-white rounded-br-sm"
                                            : "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-700/80 rounded-bl-sm"
                                    )}
                                >
                                    <p className="whitespace-pre-wrap break-words pr-1.5">{msg.content}</p>

                                    {/* Document Card */}
                                    {msg.attachment && (
                                        <div
                                            className={cn(
                                                "mt-2 flex items-center justify-between p-2 rounded-xl border text-xs",
                                                isMe
                                                    ? "bg-white/15 border-white/25 text-white"
                                                    : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-foreground"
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

                                    {/* Timestamp */}
                                    <div
                                        className={cn(
                                            "mt-1 text-right text-[10px] tabular-nums",
                                            isMe ? "text-blue-100/90" : "text-muted-foreground"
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
                                                    "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] border cursor-pointer shadow-2xs",
                                                    rx.hasReacted ? "bg-blue-600 text-white border-blue-600 font-bold" : "bg-white dark:bg-zinc-800 border-border text-muted-foreground"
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

            {/* Input Capsule Bar */}
            <div className="p-3 border-t border-border/40 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md">
                <div className="flex items-center gap-2 bg-white dark:bg-zinc-800 rounded-full border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 shadow-xs focus-within:border-blue-500">
                    <BareButton
                        type="button"
                        onClick={() => toast.info('Anexar fatura ou documento')}
                        className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5"
                    >
                        <Paperclip className="h-3.5 w-3.5" />
                    </BareButton>

                    <Input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Mensagem da operação..."
                        className="flex-1 text-xs bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />

                    <Button
                        size="icon"
                        className="h-7 w-7 rounded-full bg-blue-600 hover:bg-blue-700 text-white shrink-0 shadow-xs"
                        disabled={!inputText.trim()}
                        onClick={handleSend}
                    >
                        <Send className="h-3 w-3" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
