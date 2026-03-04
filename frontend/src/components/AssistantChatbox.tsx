'use client';

import React, { useState, useRef, useEffect } from 'react';
import { BotMessageSquare, X, Send, Loader2, ChevronDown, Trash2, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import api from '@/services/api';

/* ---- Types ---- */
interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    sql?: string | null;
    data?: Record<string, unknown>[];
    columns?: string[];
    row_count?: number;
    error?: string | null;
    loading?: boolean;
}

interface AskResponse {
    answer: string;
    sql: string | null;
    data: Record<string, unknown>[];
    columns: string[];
    row_count: number;
    error: string | null;
}

/* ---- Helpers ---- */
const SUGGESTED_QUESTIONS = [
    'Quantas vendas de saco de boxe fizemos esse mês?',
    'Quais operações de importação estão ativas?',
    'Liste os 5 produtos com maior risco de stockout',
    'Mostre o faturamento de ontem por canal',
];

function uid() {
    return Math.random().toString(36).slice(2);
}

/* ---- Inline Data Table ---- */
function DataTable({ data, columns }: { data: Record<string, unknown>[]; columns: string[] }) {
    if (!data || data.length === 0) return null;

    return (
        <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 text-xs">
            <table className="min-w-full">
                <thead className="bg-slate-50">
                    <tr>
                        {columns.map((col) => (
                            <th
                                key={col}
                                className="px-3 py-2 text-left font-semibold text-slate-600 whitespace-nowrap"
                            >
                                {col}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {data.slice(0, 15).map((row, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                            {columns.map((col) => (
                                <td key={col} className="px-3 py-1.5 text-slate-700 whitespace-nowrap">
                                    {String(row[col] ?? '-')}
                                </td>
                            ))}
                        </tr>
                    ))}
                    {data.length > 15 && (
                        <tr>
                            <td
                                colSpan={columns.length}
                                className="px-3 py-2 text-center text-slate-500 italic bg-slate-50"
                            >
                                + {data.length - 15} linhas não exibidas
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}

/* ---- Message Bubble ---- */
function MessageBubble({ msg }: { msg: Message }) {
    const [showSql, setShowSql] = useState(false);
    const isUser = msg.role === 'user';

    return (
        <div className={cn('flex gap-2 mb-3', isUser ? 'justify-end' : 'justify-start')}>
            {!isUser && (
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white flex items-center justify-center mt-0.5 border border-slate-100 overflow-hidden shadow-sm">
                    <img src="/images/logo-pareto.png" alt="Pareto" className="w-full h-full object-cover scale-110" />
                </div>
            )}
            <div
                className={cn(
                    'max-w-[85%] rounded-2xl px-4 py-2.5 text-sm',
                    isUser
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'bg-white border border-slate-100 shadow-sm text-slate-800 rounded-bl-sm'
                )}
            >
                {msg.loading ? (
                    <div className="flex items-center gap-2 text-slate-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="text-xs">Analisando...</span>
                    </div>
                ) : (
                    <>
                        <p className="whitespace-pre-wrap">{msg.content}</p>

                        {/* Inline data table */}
                        {!isUser && msg.data && msg.data.length > 0 && msg.columns && (
                            <DataTable data={msg.data} columns={msg.columns} />
                        )}

                        {/* SQL toggle */}
                        {!isUser && msg.sql && (
                            <button
                                onClick={() => setShowSql((v) => !v)}
                                className="mt-2 flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                <Database className="w-3 h-3" />
                                {showSql ? 'Ocultar SQL' : 'Ver SQL gerado'}
                                <ChevronDown
                                    className={cn(
                                        'w-3 h-3 transition-transform',
                                        showSql && 'rotate-180'
                                    )}
                                />
                            </button>
                        )}
                        {showSql && msg.sql && (
                            <pre className="mt-1 p-2 text-xs bg-slate-900 text-slate-300 rounded-lg overflow-x-auto">
                                {msg.sql}
                            </pre>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

export function AssistantChatbox() {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    // Auto-scroll to bottom when new messages arrive
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Focus input when chat opens
    useEffect(() => {
        if (isOpen) {
            setTimeout(() => inputRef.current?.focus(), 100);
        }
    }, [isOpen]);

    const sendMessage = async (text: string) => {
        const trimmed = text.trim();
        if (!trimmed || loading) return;

        const userMsg: Message = { id: uid(), role: 'user', content: trimmed };
        const loadingMsg: Message = { id: uid(), role: 'assistant', content: '', loading: true };

        setMessages((prev) => [...prev, userMsg, loadingMsg]);
        setInput('');
        setLoading(true);

        // Build history for context (last 6 messages)
        const history = messages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
        }));

        try {
            const res = await api.post<AskResponse>('/assistant/ask', {
                question: trimmed,
                history,
            });

            const assistantMsg: Message = {
                id: uid(),
                role: 'assistant',
                content: res.data.answer,
                sql: res.data.sql,
                data: res.data.data,
                columns: res.data.columns,
                row_count: res.data.row_count,
                error: res.data.error,
            };

            setMessages((prev) => [...prev.slice(0, -1), assistantMsg]);
        } catch (err: unknown) {
            const errorMsg: Message = {
                id: uid(),
                role: 'assistant',
                content: 'Erro ao contatar o assistente. Verifique se o backend está online.',
                error: 'network_error',
            };
            setMessages((prev) => [...prev.slice(0, -1), errorMsg]);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage(input);
        }
    };

    return (
        <>
            {/* Floating Button */}
            <button
                onClick={() => setIsOpen((v) => !v)}
                className={cn(
                    'fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg border border-slate-200',
                    'bg-white',
                    'flex items-center justify-center text-slate-600',
                    'hover:scale-105 active:scale-95 transition-all duration-200',
                    'focus:outline-none focus:ring-4 focus:ring-slate-100'
                )}
                title="Assistente Inteligente"
                aria-label="Abrir assistente"
            >
                {isOpen ? (
                    <X className="w-6 h-6" />
                ) : (
                    <div className="w-full h-full flex items-center justify-center overflow-hidden rounded-full">
                        <img src="/images/logo-pareto.png" alt="Pareto" className="w-full h-full object-cover scale-150" />
                    </div>
                )}
            </button>

            {/* Chat Panel */}
            {isOpen && (
                <div
                    className={cn(
                        'fixed bottom-24 right-6 z-50 w-96 h-[560px]',
                        'bg-white rounded-2xl shadow-2xl border border-slate-100',
                        'flex flex-col overflow-hidden',
                        'animate-in slide-in-from-bottom-4 fade-in duration-200'
                    )}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 text-slate-800">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded flex items-center justify-center overflow-hidden">
                                <img src="/images/logo-pareto.png" alt="Pareto Logo" className="w-full h-full object-contain" />
                            </div>
                            <div>
                                <p className="font-bold text-sm">Copiloto Pareto</p>
                                <p className="text-[10px] text-slate-500">Seu analista de dados</p>
                            </div>
                        </div>
                        <div className="flex gap-1">
                            {messages.length > 0 && (
                                <button
                                    onClick={() => setMessages([])}
                                    className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-400"
                                    title="Limpar conversa"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            )}
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-400"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-1 bg-slate-50/50">
                        {messages.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                                <div className="w-20 h-20 rounded-2xl bg-white border border-slate-100 flex items-center justify-center shadow-sm overflow-hidden">
                                    <img src="/images/logo-pareto.png" alt="Pareto" className="w-full h-full object-cover scale-110" />
                                </div>
                                <div>
                                    <p className="font-semibold text-slate-700">Como posso ajudar?</p>
                                    <p className="text-xs text-slate-500 mt-1">
                                        Pergunte sobre produtos, operações, margens...
                                    </p>
                                </div>
                                <div className="w-full space-y-2 mt-2">
                                    {SUGGESTED_QUESTIONS.map((q) => (
                                        <button
                                            key={q}
                                            onClick={() => sendMessage(q)}
                                            className="w-full text-left text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50 transition-colors text-slate-600"
                                        >
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                {messages.map((msg) => (
                                    <MessageBubble key={msg.id} msg={msg} />
                                ))}
                                <div ref={messagesEndRef} />
                            </>
                        )}
                    </div>

                    {/* Input Area */}
                    <div className="p-3 border-t border-slate-100 bg-white">
                        <div className="flex gap-2 items-end">
                            <textarea
                                ref={inputRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Digite sua pergunta... (Enter para enviar)"
                                rows={1}
                                className={cn(
                                    'flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2.5',
                                    'text-sm text-slate-800 placeholder:text-slate-400',
                                    'focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400',
                                    'max-h-24 overflow-y-auto transition-all'
                                )}
                                style={{ minHeight: '42px' }}
                                disabled={loading}
                            />
                            <Button
                                onClick={() => sendMessage(input)}
                                disabled={!input.trim() || loading}
                                size="icon"
                                className="h-[42px] w-[42px] bg-indigo-600 hover:bg-indigo-700 rounded-xl flex-shrink-0"
                            >
                                {loading ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Send className="w-4 h-4" />
                                )}
                            </Button>
                        </div>
                        <p className="text-center text-[10px] text-slate-400 mt-1.5">
                            Powered by Gemini Flash · Dados do Pareto ERP
                        </p>
                    </div>
                </div>
            )}
        </>
    );
}
