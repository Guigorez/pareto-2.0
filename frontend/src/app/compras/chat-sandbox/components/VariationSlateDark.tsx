'use client';

import { Input } from "@/components/ui/input"
import React, { useState } from 'react';
import {
    Download,
    FileText,
    Paperclip,
    Send,
    User,
    ShieldCheck,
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

export function VariationSlateDark({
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
        <div className="flex flex-col h-full bg-[#111215] text-zinc-100 border border-zinc-800 rounded-2xl overflow-hidden shadow-md font-sans">
            {/* Header: Dark FinTech Style */}
            <header className="px-4 py-3 border-b border-zinc-800/80 bg-[#16181d] flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <h3 className="text-xs font-mono font-bold text-zinc-100 tracking-tight">
                        {REAL_OPERATION_CONTEXT.name} · DIÁRIO OPERACIONAL
                    </h3>
                </div>
                <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-400">
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {REAL_OPERATION_CONTEXT.status}
                    </span>
                </div>
            </header>

            {/* Bubble Feed - Deep Dark Background vs Emerald/Charcoal Bubbles */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#0d0e11]">
                {messages.map((msg) => {
                    if (msg.isSystemEvent) {
                        return (
                            <div key={msg.id} className="py-1 text-center">
                                <span className="text-[11px] text-zinc-400 font-mono px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 inline-flex items-center gap-1.5">
                                    <ShieldCheck className="h-3 w-3 text-emerald-400" />
                                    <span>{msg.content}</span>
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
                                <Avatar className="h-7 w-7 shrink-0 mb-0.5 ring-1 ring-zinc-700">
                                    <AvatarImage src={msg.author.avatar} alt={msg.author.name} />
                                    <AvatarFallback className="text-[10px] font-bold bg-zinc-800 text-zinc-200">
                                        <User className="h-3.5 w-3.5" />
                                    </AvatarFallback>
                                </Avatar>
                            )}

                            <div className="flex flex-col gap-1 min-w-0">
                                {!isMe && (
                                    <span className="text-[10px] font-mono text-zinc-400 px-1">
                                        {msg.author.name}
                                    </span>
                                )}

                                {/* High Contrast Dark Bubble */}
                                <div
                                    className={cn(
                                        "relative px-4 py-3 rounded-2xl shadow-xs leading-relaxed text-xs transition-colors",
                                        isMe
                                            ? "bg-emerald-600 text-white rounded-br-xs font-normal"
                                            : "bg-[#1c1e24] text-zinc-100 border border-zinc-800 rounded-bl-xs"
                                    )}
                                >
                                    <p className="whitespace-pre-wrap break-words pr-2">{msg.content}</p>

                                    {/* Document Card */}
                                    {msg.attachment && (
                                        <div
                                            className={cn(
                                                "mt-2.5 flex items-center justify-between p-2 rounded-xl border text-xs",
                                                isMe ? "bg-white/10 border-white/20 text-white" : "bg-[#131418] border-zinc-800 text-zinc-200"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <FileText className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                                <span className="truncate font-mono text-[11px]">
                                                    {msg.attachment.name}
                                                </span>
                                            </div>
                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                className="h-5 w-5 text-zinc-400 hover:text-white hover:bg-zinc-800"
                                                onClick={() => toast.info(`Download de ${msg.attachment?.name}`)}
                                            >
                                                <Download className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    )}

                                    {/* Inline Timestamp */}
                                    <div
                                        className={cn(
                                            "mt-1 text-right text-[10px] font-mono tabular-nums",
                                            isMe ? "text-emerald-100/80" : "text-zinc-500"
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
                                                    "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] border cursor-pointer font-mono",
                                                    rx.hasReacted ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40 font-bold" : "bg-zinc-900 border-zinc-800 text-zinc-400"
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

            {/* Dark Input Bar */}
            <div className="p-3 border-t border-zinc-800/80 bg-[#16181d]">
                <div className="flex items-center gap-2 bg-[#0e0f12] rounded-xl border border-zinc-800 px-3 py-1.5 focus-within:border-emerald-500">
                    <BareButton
                        type="button"
                        onClick={() => toast.info('Anexar fatura')}
                        className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                        <Paperclip className="h-3.5 w-3.5" />
                    </BareButton>

                    <Input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Enviar despacho..."
                        className="flex-1 text-xs bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                    />

                    <Button
                        size="sm"
                        className="h-7 px-3 text-xs rounded-lg gap-1 bg-emerald-600 hover:bg-emerald-500 text-white font-mono"
                        disabled={!inputText.trim()}
                        onClick={handleSend}
                    >
                        <span>Enviar</span>
                        <Send className="h-2.5 w-2.5" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
