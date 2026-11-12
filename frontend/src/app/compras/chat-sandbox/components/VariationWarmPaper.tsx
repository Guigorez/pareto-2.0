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

export function VariationWarmPaper({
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
        <div className="flex flex-col h-full bg-[#f4f1ea] dark:bg-[#141416] border border-[#ded8cb] dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm font-sans">
            {/* Header: Warm Paper Style */}
            <header className="px-4 py-3 border-b border-[#e2ddd0] dark:border-zinc-800 bg-[#ebe7dc] dark:bg-[#1a1b1e] flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-[#203a5e] text-white flex items-center justify-center text-[10px] font-serif font-bold">
                        ¶
                    </div>
                    <div>
                        <h3 className="text-xs font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                            Diário de Bordo · {REAL_OPERATION_CONTEXT.name}
                        </h3>
                    </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#e0dbcd] dark:bg-zinc-800 text-stone-700 dark:text-stone-300 font-medium border border-[#d2cbba] dark:border-zinc-700">
                    {REAL_OPERATION_CONTEXT.status}
                </span>
            </header>

            {/* Bubble Feed - Warm Textured Background vs Deep Indigo & Crisp Pearl White */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#f4f1ea] dark:bg-[#141416]">
                {messages.map((msg) => {
                    if (msg.isSystemEvent) {
                        return (
                            <div key={msg.id} className="py-1 text-center">
                                <span className="text-[11px] text-stone-600 dark:text-stone-400 font-medium px-3.5 py-1 rounded-full bg-[#ebe5d8] dark:bg-zinc-800/80 border border-[#ded5c2] dark:border-zinc-700 shadow-2xs">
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
                            {!isMe && (
                                <Avatar className="h-7 w-7 shrink-0 mb-0.5 ring-1 ring-[#ded7c7] dark:ring-zinc-700 shadow-xs">
                                    <AvatarImage src={msg.author.avatar} alt={msg.author.name} />
                                    <AvatarFallback className="text-[10px] font-bold bg-[#e5dfce] text-stone-800">
                                        <User className="h-3.5 w-3.5" />
                                    </AvatarFallback>
                                </Avatar>
                            )}

                            <div className="flex flex-col gap-1 min-w-0">
                                {!isMe && (
                                    <span className="text-[10px] font-medium text-stone-600 dark:text-stone-400 px-1">
                                        {msg.author.name}
                                    </span>
                                )}

                                {/* Warm Bubble */}
                                <div
                                    className={cn(
                                        "relative px-4 py-3 rounded-2xl shadow-xs leading-relaxed text-xs transition-colors",
                                        isMe
                                            ? "bg-[#203a5e] text-stone-50 rounded-br-xs"
                                            : "bg-white dark:bg-zinc-800 text-stone-900 dark:text-stone-100 border border-[#e4decb] dark:border-zinc-700 rounded-bl-xs shadow-2xs"
                                    )}
                                >
                                    <p className="whitespace-pre-wrap break-words pr-2">{msg.content}</p>

                                    {/* Document Card */}
                                    {msg.attachment && (
                                        <div
                                            className={cn(
                                                "mt-2.5 flex items-center justify-between p-2 rounded-xl border text-xs",
                                                isMe ? "bg-white/10 border-white/20 text-white" : "bg-[#fbf9f5] dark:bg-zinc-900 border-[#e5dfce] dark:border-zinc-700 text-stone-900 dark:text-stone-100"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                                <span className="truncate font-medium text-[11px]">
                                                    {msg.attachment.name}
                                                </span>
                                            </div>
                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                className="h-5 w-5 hover:bg-stone-200/50"
                                                onClick={() => toast.info(`Download de ${msg.attachment?.name}`)}
                                            >
                                                <Download className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    )}

                                    {/* Inline Timestamp */}
                                    <div
                                        className={cn(
                                            "mt-1 text-right text-[10px] tabular-nums",
                                            isMe ? "text-stone-300" : "text-stone-500"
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
                                                    rx.hasReacted ? "bg-[#203a5e] text-white border-[#203a5e] font-bold" : "bg-white dark:bg-zinc-800 border-[#ded7c7] text-stone-700 dark:text-stone-300"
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

            {/* Input Bar */}
            <div className="p-3 border-t border-[#e2ddd0] dark:border-zinc-800 bg-[#ebe7dc] dark:bg-[#1a1b1e]">
                <div className="card-surface-elevated flex items-center gap-2 bg-white dark:bg-zinc-800 rounded-xl border border-[#ded7c7] dark:border-zinc-700 px-3 py-1.5 focus-within:border-[#203a5e]">
                    <BareButton
                        type="button"
                        onClick={() => toast.info('Anexar documento')}
                        className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 transition-colors cursor-pointer"
                    >
                        <Paperclip className="h-3.5 w-3.5" />
                    </BareButton>

                    <Input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Registrar no diário de bordo..."
                        className="flex-1 text-xs bg-transparent text-stone-900 dark:text-stone-100 placeholder:text-stone-500 focus:outline-none"
                    />

                    <Button
                        size="sm"
                        className="h-7 px-3 text-xs rounded-lg gap-1 bg-[#203a5e] hover:bg-[#172b47] text-white"
                        disabled={!inputText.trim()}
                        onClick={handleSend}
                    >
                        <span>Registrar</span>
                        <Send className="h-2.5 w-2.5" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
