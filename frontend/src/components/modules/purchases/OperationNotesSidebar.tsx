'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useUserContext } from '@/context/UserContext';
import { useUser } from '@clerk/nextjs';
import { 
    OperationNote, 
    getOperationNotes, 
    createOperationNote, 
    updateOperationNote,
    deleteOperationNote, 
    getMentionableUsers 
} from '@/api/purchase';
import { format, isToday, isYesterday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { 
    Trash2, 
    Send, 
    Loader2, 
    MessageSquare, 
    AtSign, 
    Sparkles, 
    RefreshCw, 
    Copy, 
    Check,
    Ship,
    DollarSign,
    FileText,
    AlertCircle,
    MessagesSquare,
    Pencil,
    Clock,
    X
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface UserItem {
    id: string;
    name: string;
    email: string;
}

interface OperationNotesSidebarProps {
    operationId: number;
}

const CATEGORIES = [
    { id: 'geral', label: 'Geral', icon: MessageSquare, prefix: '' },
    { id: 'logistica', label: 'Logística', icon: Ship, prefix: '[LOGÍSTICA]', color: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20' },
    { id: 'financeiro', label: 'Financeiro', icon: DollarSign, prefix: '[FINANCEIRO]', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' },
    { id: 'documentos', label: 'Documentos', icon: FileText, prefix: '[DOCUMENTOS]', color: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20' },
    { id: 'urgente', label: 'Urgente', icon: AlertCircle, prefix: '[URGENTE]', color: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20' },
];

const AVATAR_COLORS = [
    'bg-zinc-800 text-white',
    'bg-blue-600 text-white',
    'bg-emerald-600 text-white',
    'bg-purple-600 text-white',
    'bg-amber-600 text-white',
    'bg-indigo-600 text-white',
];

function getAvatarColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % AVATAR_COLORS.length;
    return AVATAR_COLORS[index];
}

const EDIT_WINDOW_SECONDS = 120; // 2 minutos

export function OperationNotesSidebar({ operationId }: OperationNotesSidebarProps) {
    const { currentUser } = useUserContext();
    const { user: clerkUser } = useUser();
    const [notes, setNotes] = useState<OperationNote[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [inputValue, setInputValue] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string>('geral');
    const [filterCategory, setFilterCategory] = useState<string>('all');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [copiedNoteId, setCopiedNoteId] = useState<number | null>(null);

    // Edit message state
    const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
    const [editContent, setEditContent] = useState('');
    const [editRemainingSeconds, setEditRemainingSeconds] = useState<number>(0);
    const [isUpdating, setIsUpdating] = useState(false);

    // Mentions & Deletion state
    const [users, setUsers] = useState<UserItem[]>([]);
    const [mentionSearch, setMentionSearch] = useState<string | null>(null);
    const [mentionCursor, setMentionCursor] = useState<{ start: number; end: number } | null>(null);
    const [noteToDelete, setNoteToDelete] = useState<number | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const inputRef = useRef<HTMLTextAreaElement>(null);
    const editInputRef = useRef<HTMLTextAreaElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const lastNoteCountRef = useRef(0);

    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior });
        }, 100);
    }, []);

    // Load mentionable users once on mount
    useEffect(() => {
        getMentionableUsers().then(setUsers).catch(console.error);
    }, []);

    // Silent background sync for real-time polling
    const loadNotes = useCallback(async (isManualRefresh = false, isSilent = false) => {
        if (isManualRefresh) setRefreshing(true);
        else if (!isSilent) setLoading(true);

        try {
            const notesData = await getOperationNotes(operationId);
            const sortedNotes = [...notesData].sort((a, b) => 
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );

            const hasNewMessages = sortedNotes.length > lastNoteCountRef.current;
            lastNoteCountRef.current = sortedNotes.length;

            setNotes(sortedNotes);

            if (hasNewMessages && !isSilent) {
                scrollToBottom('smooth');
            }
        } catch (error) {
            if (!isSilent) {
                console.error("Error loading chat notes", error);
                toast.error("Erro ao carregar mensagens da operação.");
            }
        } finally {
            if (isManualRefresh) setRefreshing(false);
            if (!isSilent) setLoading(false);
        }
    }, [operationId, scrollToBottom]);

    // 1. Initial Load & Real-Time Auto-Polling (Heartbeat every 3 seconds)
    useEffect(() => {
        if (!operationId) return;

        loadNotes(false, false);

        // Fast active polling for real-time messages
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                loadNotes(false, true);
            }
        }, 3000);

        // Instant refresh when user switches tabs back
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                loadNotes(false, true);
            }
        };

        window.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleVisibilityChange);

        return () => {
            clearInterval(interval);
            window.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleVisibilityChange);
        };
    }, [operationId, loadNotes]);

    // 2. Active 2-Minute Edit Countdown Timer
    useEffect(() => {
        if (!editingNoteId) return;

        const targetNote = notes.find(n => n.id === editingNoteId);
        if (!targetNote) {
            setEditingNoteId(null);
            return;
        }

        const calcRemaining = () => {
            const createdTime = new Date(targetNote.created_at).getTime();
            const elapsed = (Date.now() - createdTime) / 1000;
            const remaining = Math.max(0, Math.floor(EDIT_WINDOW_SECONDS - elapsed));
            return remaining;
        };

        const initialRem = calcRemaining();
        if (initialRem <= 0) {
            toast.error("O tempo limite de 2 minutos para edição expirou.");
            setEditingNoteId(null);
            return;
        }

        setEditRemainingSeconds(initialRem);

        const timer = setInterval(() => {
            const rem = calcRemaining();
            setEditRemainingSeconds(rem);
            if (rem <= 0) {
                toast.error("O tempo limite de 2 minutos para edição expirou.");
                setEditingNoteId(null);
                clearInterval(timer);
            }
        }, 1000);

        return () => clearInterval(timer);
    }, [editingNoteId, notes]);

    // Start editing message
    const handleStartEdit = (note: OperationNote) => {
        const createdTime = new Date(note.created_at).getTime();
        const elapsed = (Date.now() - createdTime) / 1000;
        const remaining = Math.max(0, Math.floor(EDIT_WINDOW_SECONDS - elapsed));

        if (remaining <= 0) {
            toast.error("Esta mensagem foi enviada há mais de 2 minutos e não pode mais ser editada.");
            return;
        }

        setEditingNoteId(note.id);
        setEditContent(note.content);
        setEditRemainingSeconds(remaining);

        setTimeout(() => {
            editInputRef.current?.focus();
        }, 100);
    };

    // Save edited message
    const handleSaveEdit = async () => {
        if (!editingNoteId || !editContent.trim() || isUpdating) return;

        if (editRemainingSeconds <= 0) {
            toast.error("O tempo limite de 2 minutos para edição expirou.");
            setEditingNoteId(null);
            return;
        }

        setIsUpdating(true);
        try {
            const updated = await updateOperationNote(operationId, editingNoteId, editContent.trim());
            setNotes(prev => prev.map(n => n.id === editingNoteId ? updated : n));
            setEditingNoteId(null);
            setEditContent('');
            toast.success("Mensagem editada com sucesso!");
        } catch (e: any) {
            const errMsg = e?.response?.data?.detail || "Erro ao editar mensagem.";
            toast.error(errMsg);
        } finally {
            setIsUpdating(false);
        }
    };

    const handleDeleteClick = (noteId: number) => {
        setNoteToDelete(noteId);
        setIsDeleteDialogOpen(true);
    };

    const confirmDelete = async () => {
        if (noteToDelete === null) return;
        setIsDeleting(true);
        try {
            await deleteOperationNote(operationId, noteToDelete);
            setNotes(prev => prev.filter(n => n.id !== noteToDelete));
            toast.success('Mensagem excluída.');
        } catch (e) {
            toast.error('Erro ao excluir mensagem.');
        } finally {
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
            setNoteToDelete(null);
        }
    };

    const handleCopy = (text: string, id: number) => {
        navigator.clipboard.writeText(text);
        setCopiedNoteId(id);
        toast.success('Mensagem copiada para a área de transferência');
        setTimeout(() => setCopiedNoteId(null), 2000);
    };

    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmed = inputValue.trim();
        if (!trimmed || isSubmitting) return;

        setIsSubmitting(true);
        try {
            const currentCat = CATEGORIES.find(c => c.id === selectedCategory);
            const prefix = currentCat?.prefix ? `${currentCat.prefix} ` : '';
            const finalContent = `${prefix}${trimmed}`;

            const mentionedIds: string[] = [];
            users.forEach(u => {
                if (trimmed.includes(`@${u.name}`)) {
                    mentionedIds.push(u.id);
                }
            });

            const newNote = await createOperationNote(operationId, finalContent, JSON.stringify(mentionedIds));
            setNotes(prev => [...prev, newNote]);
            lastNoteCountRef.current += 1;
            setInputValue('');
            scrollToBottom('smooth');
            toast.success('Mensagem enviada no canal da operação!');
        } catch (e) {
            console.error(e);
            toast.error('Erro ao enviar mensagem.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        const cursorPosition = e.target.selectionStart;
        setInputValue(value);

        const textBeforeCursor = value.slice(0, cursorPosition);
        const match = textBeforeCursor.match(/@(\w*)$/);

        if (match) {
            setMentionSearch(match[1].toLowerCase());
            setMentionCursor({ start: cursorPosition - match[1].length - 1, end: cursorPosition });
        } else {
            setMentionSearch(null);
            setMentionCursor(null);
        }
    };

    const handleMentionSelect = (user: UserItem) => {
        if (!mentionCursor) return;
        const before = inputValue.slice(0, mentionCursor.start);
        const after = inputValue.slice(mentionCursor.end);
        const newValue = `${before}@${user.name} ${after}`;
        setInputValue(newValue);
        setMentionSearch(null);
        setMentionCursor(null);

        if (inputRef.current) {
            inputRef.current.focus();
        }
    };

    const handleQuickMentionClick = () => {
        const nextVal = inputValue.endsWith(' ') || inputValue === '' ? `${inputValue}@` : `${inputValue} @`;
        setInputValue(nextVal);
        setMentionSearch('');
        setMentionCursor({ start: nextVal.length - 1, end: nextVal.length });
        if (inputRef.current) {
            inputRef.current.focus();
        }
    };

    const filteredUsers = mentionSearch !== null
        ? users.filter(u => u.name.toLowerCase().includes(mentionSearch) || u.email.toLowerCase().includes(mentionSearch))
        : [];

    // Filter notes by tag if filter selected
    const displayedNotes = useMemo(() => {
        if (filterCategory === 'all') return notes;
        const cat = CATEGORIES.find(c => c.id === filterCategory);
        if (!cat || !cat.prefix) return notes;
        return notes.filter(n => n.content.includes(cat.prefix));
    }, [notes, filterCategory]);

    // Parse message content for category tags and mentions
    const renderMessageContent = (rawContent: string, isCurrentUser: boolean) => {
        let content = rawContent;
        let detectedCategory: typeof CATEGORIES[0] | null = null;

        for (const cat of CATEGORIES) {
            if (cat.prefix && content.startsWith(cat.prefix)) {
                detectedCategory = cat;
                content = content.slice(cat.prefix.length).trim();
                break;
            }
        }

        // Parse @mentions
        const parts = content.split(/(@\w+(?:\s\w+)?)/g);

        return (
            <div className="space-y-1">
                {detectedCategory && (
                    <div className="inline-block mb-1">
                        <span className={cn(
                            "px-1.5 py-0.2 rounded text-[10px] font-bold border font-mono uppercase tracking-wider inline-flex items-center gap-1",
                            isCurrentUser
                                ? "bg-white/15 text-white border-white/20 dark:bg-zinc-900/10 dark:text-zinc-900 dark:border-zinc-900/20"
                                : detectedCategory.color
                        )}>
                            <detectedCategory.icon className="w-2.5 h-2.5" />
                            {detectedCategory.label}
                        </span>
                    </div>
                )}
                <div className={cn(
                    "text-xs leading-relaxed whitespace-pre-wrap break-words font-normal",
                    isCurrentUser ? "text-zinc-100 dark:text-zinc-900" : "text-foreground"
                )}>
                    {parts.map((part, i) => {
                        if (part.startsWith('@')) {
                            return (
                                <span key={i} className={cn(
                                    "font-semibold px-1 py-0.2 rounded border",
                                    isCurrentUser
                                        ? "bg-white/20 text-white border-white/30 dark:bg-zinc-900/15 dark:text-zinc-950"
                                        : "text-primary bg-primary/10 border-primary/20"
                                )}>
                                    {part}
                                </span>
                            );
                        }
                        return part;
                    })}
                </div>
            </div>
        );
    };

    // Format date headers for chat stream
    const formatDateHeader = (dateStr: string) => {
        const d = new Date(dateStr);
        if (isToday(d)) return 'Hoje';
        if (isYesterday(d)) return 'Ontem';
        return format(d, "dd 'de' MMMM", { locale: ptBR });
    };

    return (
        <div className="bg-white text-foreground border border-border rounded-xl shadow-2xs flex flex-col h-full min-h-[560px] overflow-hidden">
            
            {/* ── 1. Top Header Executivo ── */}
            <div className="px-4 py-3 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 flex items-center justify-center shrink-0 shadow-2xs">
                        <MessagesSquare className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h3 className="text-xs font-bold tracking-tight text-foreground font-display truncate">
                                Chat & Diário da Operação
                            </h3>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" title="Sincronização em tempo real ativa" />
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                            <span>Tempo real</span>
                            <span>•</span>
                            <span className="text-muted-foreground/80 flex items-center gap-0.5">
                                <Clock className="w-2.5 h-2.5" /> Edição em até 2 min
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => loadNotes(true, false)}
                        disabled={refreshing}
                        className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
                        title="Atualizar mensagens agora"
                    >
                        <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-primary")} />
                    </button>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-border">
                        {notes.length}
                    </span>
                </div>
            </div>

            {/* ── 2. Tag Filters Bar ── */}
            <div className="px-3 py-1.5 bg-background border-b border-border flex items-center gap-1.5 overflow-x-auto text-[11px] shrink-0 scrollbar-none">
                <button
                    type="button"
                    onClick={() => setFilterCategory('all')}
                    className={cn(
                        "px-2 py-0.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer",
                        filterCategory === 'all'
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    )}
                >
                    Todas ({notes.length})
                </button>
                {CATEGORIES.filter(c => c.id !== 'geral').map(cat => {
                    const count = notes.filter(n => n.content.includes(cat.prefix)).length;
                    return (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => setFilterCategory(cat.id)}
                            className={cn(
                                "px-2 py-0.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1",
                                filterCategory === cat.id
                                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                            )}
                        >
                            <cat.icon className="w-2.5 h-2.5" />
                            <span>{cat.label}</span>
                            {count > 0 && <span className="opacity-70 font-mono text-[9px]">({count})</span>}
                        </button>
                    );
                })}
            </div>

            {/* ── 3. Chat Messages Feed (Scrollable Central) ── */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0 bg-zinc-50/40 dark:bg-zinc-950/20">
                {loading ? (
                    <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-2">
                        <Loader2 className="w-5 h-5 animate-spin text-primary" />
                        <span className="text-xs font-medium">Carregando conversa...</span>
                    </div>
                ) : displayedNotes.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3 my-auto">
                        <div className="w-12 h-12 rounded-2xl bg-muted/60 border border-border flex items-center justify-center shadow-2xs">
                            <Sparkles className="w-6 h-6 text-muted-foreground/60" />
                        </div>
                        <div className="space-y-1 max-w-[260px]">
                            <p className="text-xs font-bold text-foreground">Canal da Operação Pronto</p>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                                Use o campo abaixo para enviar comunicados, status da fábrica, avisos de câmbio ou notas da carga.
                            </p>
                        </div>

                        {/* Quick Prompts */}
                        <div className="pt-2 flex flex-col gap-1.5 w-full max-w-[260px]">
                            <button
                                type="button"
                                onClick={() => { setSelectedCategory('logistica'); setInputValue('Fábrica confirmou previsão de prontidão da carga para o contêiner.'); inputRef.current?.focus(); }}
                                className="text-left text-[11px] p-2 rounded-lg bg-card border border-border hover:border-primary/40 hover:bg-primary/5 transition-all text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-2"
                            >
                                <Ship className="w-3 h-3 text-blue-500 shrink-0" />
                                <span className="truncate">"Fábrica confirmou prontidão..."</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setSelectedCategory('financeiro'); setInputValue('Comprovante de pagamento de 30% do sinal emitido.'); inputRef.current?.focus(); }}
                                className="text-left text-[11px] p-2 rounded-lg bg-card border border-border hover:border-primary/40 hover:bg-primary/5 transition-all text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-2"
                            >
                                <DollarSign className="w-3 h-3 text-emerald-500 shrink-0" />
                                <span className="truncate">"Comprovante de sinal emitido..."</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {displayedNotes.map((note, index) => {
                            const authorName = note.author_name || 'Usuário';
                            const initial = authorName.charAt(0).toUpperCase();
                            const avatarStyle = getAvatarColor(authorName);
                            
                            // Check if note was written by the current user
                            const isCurrentUser = Boolean(
                                (currentUser?.id && note.author_id && (note.author_id === currentUser.id || note.author_id === currentUser.db_id)) ||
                                (clerkUser?.id && note.author_id && note.author_id === clerkUser.id) ||
                                (currentUser?.name && note.author_name && note.author_name.toLowerCase().trim() === currentUser.name.toLowerCase().trim()) ||
                                (clerkUser?.fullName && note.author_name && note.author_name.toLowerCase().trim() === clerkUser.fullName.toLowerCase().trim()) ||
                                (clerkUser?.firstName && note.author_name && note.author_name.toLowerCase().trim() === clerkUser.firstName.toLowerCase().trim()) ||
                                (currentUser?.email && note.author_id && note.author_id === currentUser.email) ||
                                (clerkUser?.primaryEmailAddress?.emailAddress && note.author_id === clerkUser.primaryEmailAddress.emailAddress) ||
                                (note.author_name === 'Usuário')
                            );

                            const secondsSinceCreation = (Date.now() - new Date(note.created_at).getTime()) / 1000;
                            const canEdit = isCurrentUser && secondsSinceCreation <= EDIT_WINDOW_SECONDS;
                            const isCurrentlyEditing = editingNoteId === note.id;
                            
                            const timeStr = note.created_at
                                ? format(new Date(note.created_at), 'HH:mm')
                                : '';

                            const showDateSeparator = index === 0 || 
                                formatDateHeader(note.created_at) !== formatDateHeader(displayedNotes[index - 1].created_at);

                            return (
                                <React.Fragment key={note.id}>
                                    {showDateSeparator && (
                                        <div className="flex items-center gap-2 py-1 my-2">
                                            <div className="flex-1 h-px bg-border/60" />
                                            <span className="text-[10px] font-semibold text-muted-foreground px-2 py-0.5 rounded-full bg-muted/40 border border-border/50 uppercase tracking-wider">
                                                {formatDateHeader(note.created_at)}
                                            </span>
                                            <div className="flex-1 h-px bg-border/60" />
                                        </div>
                                    )}

                                    {/* ── Chat Message Row (Right for Me, Left for Others) ── */}
                                    {isCurrentUser ? (
                                        /* ── My Message (Right-aligned) ── */
                                        <div className="flex items-end justify-end group relative pl-10">
                                            
                                            {/* Hover Actions Bar (Left of bubble) */}
                                            {!isCurrentlyEditing && (
                                                <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 mr-1.5 mb-1 shrink-0 bg-white dark:bg-zinc-800 border border-border rounded-md shadow-xs p-0.5">
                                                    {canEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleStartEdit(note)}
                                                            className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors cursor-pointer"
                                                            title={`Editar mensagem (restam ${Math.max(0, Math.floor(EDIT_WINDOW_SECONDS - secondsSinceCreation))}s)`}
                                                        >
                                                            <Pencil className="w-3 h-3" />
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopy(note.content, note.id)}
                                                        className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors cursor-pointer"
                                                        title="Copiar mensagem"
                                                    >
                                                        {copiedNoteId === note.id ? (
                                                            <Check className="w-3 h-3 text-emerald-600" />
                                                        ) : (
                                                            <Copy className="w-3 h-3" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteClick(note.id)}
                                                        className="p-1 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors cursor-pointer"
                                                        title="Excluir mensagem"
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            )}

                                            {/* My Bubble (or Inline Edit Form) */}
                                            {isCurrentlyEditing ? (
                                                <div className="w-full max-w-[95%] bg-white dark:bg-zinc-900 border-2 border-primary/60 rounded-2xl rounded-br-xs p-3 shadow-md space-y-2">
                                                    <div className="flex items-center justify-between text-[11px] pb-1 border-b border-border">
                                                        <span className="font-semibold text-primary flex items-center gap-1">
                                                            <Pencil className="w-3 h-3" />
                                                            Editando Mensagem
                                                        </span>
                                                        <span className="font-mono text-amber-600 dark:text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/20 flex items-center gap-1">
                                                            <Clock className="w-2.5 h-2.5 animate-pulse" />
                                                            {Math.floor(editRemainingSeconds / 60)}:{(editRemainingSeconds % 60).toString().padStart(2, '0')}
                                                        </span>
                                                    </div>

                                                    <Textarea
                                                        ref={editInputRef}
                                                        value={editContent}
                                                        onChange={(e) => setEditContent(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                                e.preventDefault();
                                                                handleSaveEdit();
                                                            } else if (e.key === 'Escape') {
                                                                setEditingNoteId(null);
                                                            }
                                                        }}
                                                        className="min-h-[50px] max-h-[100px] text-xs bg-muted/20 border-border rounded-lg p-2 resize-none focus-visible:ring-1 focus-visible:ring-primary font-normal"
                                                    />

                                                    <div className="flex items-center justify-between pt-1">
                                                        <span className="text-[10px] text-muted-foreground">
                                                            Regra de 2 minutos para edição
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => setEditingNoteId(null)}
                                                                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                                                            >
                                                                Cancelar
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                disabled={!editContent.trim() || isUpdating}
                                                                onClick={handleSaveEdit}
                                                                className="h-6 px-2.5 text-[11px] font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded-md cursor-pointer"
                                                            >
                                                                {isUpdating ? <Loader2 className="w-2.5 h-2.5 animate-spin mr-1" /> : <Check className="w-2.5 h-2.5 mr-1" />}
                                                                Salvar
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="max-w-[85%] bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 rounded-2xl rounded-br-xs p-3 shadow-sm space-y-1">
                                                    <div className="flex items-center justify-end gap-2 mb-0.5 text-[10px] text-zinc-300 dark:text-zinc-600">
                                                        <span className="font-semibold text-zinc-200 dark:text-zinc-800">Você</span>
                                                        <span className="font-mono">{timeStr}</span>
                                                    </div>

                                                    {renderMessageContent(note.content, true)}
                                                </div>
                                            )}

                                        </div>
                                    ) : (
                                        /* ── Other User's Message (Left-aligned) ── */
                                        <div className="flex items-start gap-2.5 justify-start group relative pr-10">
                                            
                                            {/* Avatar */}
                                            <div className={cn(
                                                "w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs select-none mt-0.5",
                                                avatarStyle
                                            )}>
                                                {initial}
                                            </div>

                                            {/* Other User Bubble */}
                                            <div className="max-w-[85%] bg-white dark:bg-zinc-900 border border-border text-foreground rounded-2xl rounded-bl-xs p-3 shadow-2xs space-y-1 hover:border-border/80 transition-all">
                                                
                                                {/* Header */}
                                                <div className="flex items-center justify-between gap-3 mb-0.5">
                                                    <span className="text-xs font-bold text-foreground truncate">
                                                        {authorName}
                                                    </span>
                                                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                                                        {timeStr}
                                                    </span>
                                                </div>

                                                {/* Content */}
                                                {renderMessageContent(note.content, false)}

                                            </div>

                                            {/* Hover Actions Bar (Right of bubble) */}
                                            <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 ml-1.5 mt-1 shrink-0 bg-white dark:bg-zinc-800 border border-border rounded-md shadow-xs p-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopy(note.content, note.id)}
                                                    className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors cursor-pointer"
                                                    title="Copiar mensagem"
                                                >
                                                    {copiedNoteId === note.id ? (
                                                        <Check className="w-3 h-3 text-emerald-600" />
                                                    ) : (
                                                        <Copy className="w-3 h-3" />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteClick(note.id)}
                                                    className="p-1 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors cursor-pointer"
                                                    title="Excluir mensagem"
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </button>
                                            </div>

                                        </div>
                                    )}
                                </React.Fragment>
                            );
                        })}
                        <div ref={messagesEndRef} />
                    </div>
                )}
            </div>

            {/* ── 4. Bottom Fixed Composer Dock (Estilo Slack / Linear) ── */}
            <div className="p-3 bg-white dark:bg-zinc-900 border-t border-border shrink-0 space-y-2 relative">
                
                {/* Mention Suggestion Dropdown */}
                {mentionSearch !== null && filteredUsers.length > 0 && (
                    <div className="absolute left-3 bottom-full mb-2 z-40 w-64 bg-white dark:bg-zinc-900 border border-border shadow-2xl rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                        <div className="p-2 bg-muted/40 border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Mencionar membro da equipe
                        </div>
                        {filteredUsers.map(u => (
                            <button
                                key={u.id}
                                type="button"
                                onClick={() => handleMentionSelect(u)}
                                className="w-full px-3 py-2 text-left text-xs hover:bg-muted flex items-center gap-2.5 cursor-pointer transition-colors"
                            >
                                <div className={cn("w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold", getAvatarColor(u.name))}>
                                    {u.name.charAt(0)}
                                </div>
                                <div className="truncate flex-1">
                                    <div className="font-semibold text-foreground truncate">{u.name}</div>
                                    <div className="text-[10px] text-muted-foreground truncate">{u.email}</div>
                                </div>
                            </button>
                        ))}
                    </div>
                )}

                {/* Category Pill Switcher */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
                    <span className="text-[10px] font-semibold text-muted-foreground mr-1 shrink-0">Canal:</span>
                    {CATEGORIES.map(cat => {
                        const Icon = cat.icon;
                        const isSelected = selectedCategory === cat.id;
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => setSelectedCategory(cat.id)}
                                className={cn(
                                    "px-2 py-0.5 rounded-md text-[10px] font-medium transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap border",
                                    isSelected
                                        ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-bold border-zinc-900 dark:border-white shadow-2xs"
                                        : "bg-muted/30 border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
                                )}
                            >
                                <Icon className="w-2.5 h-2.5" />
                                <span>{cat.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Input Textarea Box */}
                <div className="relative border border-border rounded-xl bg-background shadow-2xs focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all p-2">
                    <Textarea
                        ref={inputRef}
                        value={inputValue}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                        placeholder={
                            selectedCategory === 'urgente'
                                ? 'Escreva um aviso urgente para a operação...'
                                : selectedCategory === 'financeiro'
                                ? 'Atualização sobre câmbio, pagamentos, fechamento...'
                                : selectedCategory === 'logistica'
                                ? 'Status de fábrica, navio, porto, desova...'
                                : 'Enviar mensagem para a equipe da operação (Enter para enviar)...'
                        }
                        className="min-h-[54px] max-h-[120px] text-xs bg-transparent border-0 p-0 resize-none shadow-none focus-visible:ring-0 focus-visible:outline-none placeholder:text-muted-foreground/70"
                    />

                    {/* Clean Minimal Bottom Actions Row */}
                    <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-border/40">
                        {/* Quick mention button */}
                        <button
                            type="button"
                            onClick={handleQuickMentionClick}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                            title="Mencionar membro da equipe (@)"
                        >
                            <AtSign className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Mencionar</span>
                        </button>

                        {/* Send button with integrated tooltip */}
                        <Button
                            type="button"
                            size="sm"
                            disabled={!inputValue.trim() || isSubmitting}
                            onClick={() => handleSubmit()}
                            title="Enviar mensagem (Enter ↵)"
                            className="h-7 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1.5 cursor-pointer transition-all disabled:opacity-40"
                        >
                            {isSubmitting ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                                <Send className="w-3 h-3" />
                            )}
                            <span>Enviar</span>
                        </Button>
                    </div>
                </div>

            </div>

            {/* Delete Confirmation Alert */}
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-[400px] bg-white text-foreground border border-border rounded-xl shadow-2xl p-5">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-sm font-bold text-foreground">
                            Excluir Mensagem
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-muted-foreground">
                            Tem certeza que deseja apagar esta mensagem do histórico da operação?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-row items-center justify-end gap-2 mt-3">
                        <AlertDialogCancel disabled={isDeleting} className="h-7 text-xs font-medium bg-card border-border hover:bg-muted text-foreground rounded-md">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isDeleting}
                            onClick={confirmDelete}
                            className="h-7 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-md"
                        >
                            {isDeleting ? "Excluindo..." : "Excluir"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

        </div>
    );
}