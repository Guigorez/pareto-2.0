'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import {
    AlertCircle,
    AtSign,
    Check,
    Clock3,
    Copy,
    DollarSign,
    FileText,
    Loader2,
    MessageSquare,
    MessagesSquare,
    Pencil,
    RefreshCw,
    Send,
    Ship,
    Sparkles,
    Trash2,
    WifiOff,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

import {
    createOperationNote,
    deleteOperationNote,
    getMentionableUsers,
    getOperationNotes,
    type OperationNote,
    type OperationNoteCategory,
    updateOperationNote,
} from '@/api/purchase';
import {
    type OperationChatConnectionStatus,
    type OperationChatRealtimeEvent,
    useOperationChatRealtime,
} from '@/hooks/use-operation-chat-realtime';
import { useUserContext } from '@/context/UserContext';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface UserItem {
    id: string;
    name: string;
    email: string;
}

interface OperationNotesSidebarProps {
    operationId: number;
}

interface CategoryConfig {
    id: OperationNoteCategory;
    label: string;
    icon: typeof MessageSquare;
    badgeClassName: string;
    selectedClassName: string;
}

const CATEGORIES: CategoryConfig[] = [
    {
        id: 'geral',
        label: 'Geral',
        icon: MessageSquare,
        badgeClassName: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200',
        selectedClassName: 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-950',
    },
    {
        id: 'logistica',
        label: 'Logística',
        icon: Ship,
        badgeClassName: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300',
        selectedClassName: 'border-blue-600 bg-blue-600 text-white',
    },
    {
        id: 'financeiro',
        label: 'Financeiro',
        icon: DollarSign,
        badgeClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300',
        selectedClassName: 'border-emerald-600 bg-emerald-600 text-white',
    },
    {
        id: 'documentos',
        label: 'Documentos',
        icon: FileText,
        badgeClassName: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-300',
        selectedClassName: 'border-violet-600 bg-violet-600 text-white',
    },
    {
        id: 'urgente',
        label: 'Urgente',
        icon: AlertCircle,
        badgeClassName: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300',
        selectedClassName: 'border-rose-600 bg-rose-600 text-white',
    },
];

const CATEGORY_BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));
const EDIT_WINDOW_SECONDS = 120;
const MESSAGE_LIMIT = 4000;
const AVATAR_COLORS = [
    'bg-zinc-800 text-white',
    'bg-blue-600 text-white',
    'bg-emerald-600 text-white',
    'bg-violet-600 text-white',
    'bg-amber-600 text-white',
    'bg-indigo-600 text-white',
];
const TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
});
const DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
});

function sortNotes(notes: OperationNote[]): OperationNote[] {
    return [...notes].sort(
        (left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime(),
    );
}

function upsertNote(notes: OperationNote[], incoming: OperationNote): OperationNote[] {
    const existingIndex = notes.findIndex((note) => note.id === incoming.id);
    if (existingIndex === -1) return sortNotes([...notes, incoming]);
    const next = [...notes];
    next[existingIndex] = incoming;
    return next;
}

function getAvatarColor(name: string): string {
    let hash = 0;
    for (let index = 0; index < name.length; index += 1) {
        hash = name.charCodeAt(index) + ((hash << 5) - hash);
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getDateLabel(dateString: string): string {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    const sameDay = (left: Date, right: Date) => (
        left.getFullYear() === right.getFullYear()
        && left.getMonth() === right.getMonth()
        && left.getDate() === right.getDate()
    );

    if (sameDay(date, today)) return 'Hoje';
    if (sameDay(date, yesterday)) return 'Ontem';
    return DATE_FORMATTER.format(date);
}

function getConnectionCopy(status: OperationChatConnectionStatus) {
    if (status === 'connected') {
        return {
            label: 'Ao vivo',
            dotClassName: 'bg-emerald-500',
        };
    }
    if (status === 'connecting') {
        return { label: 'Conectando…', dotClassName: 'bg-amber-500' };
    }
    if (status === 'reconnecting') {
        return { label: 'Reconectando…', dotClassName: 'bg-amber-500' };
    }
    return { label: 'Sem conexão', dotClassName: 'bg-zinc-400' };
}

function MessageContent({ note, mine }: { note: OperationNote; mine: boolean }) {
    const category = CATEGORY_BY_ID.get(note.category) ?? CATEGORY_BY_ID.get('geral')!;
    const Icon = category.icon;
    const parts = note.content.split(/(@[\p{L}\p{N}._-]+(?:\s+[\p{L}\p{N}._-]+)?)/gu);

    return (
        <div className="space-y-1.5">
            {note.category !== 'geral' ? (
                <span className={cn(
                    'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                    mine
                        ? 'border-white/20 bg-white/10 text-white dark:border-zinc-900/20 dark:bg-zinc-900/10 dark:text-zinc-900'
                        : category.badgeClassName,
                )}>
                    <Icon aria-hidden="true" className="h-2.5 w-2.5" />
                    {category.label}
                </span>
            ) : null}
            <p className={cn(
                'whitespace-pre-wrap break-words text-xs leading-relaxed',
                mine ? 'text-zinc-50 dark:text-zinc-900' : 'text-foreground',
            )}>
                {parts.map((part, index) => (
                    part.startsWith('@') ? (
                        <span
                            className={cn(
                                'rounded px-1 py-0.5 font-semibold',
                                mine ? 'bg-white/15' : 'bg-primary/10 text-primary',
                            )}
                            key={`${part}-${index}`}
                        >
                            {part}
                        </span>
                    ) : part
                ))}
            </p>
        </div>
    );
}

export function OperationNotesSidebar({ operationId }: OperationNotesSidebarProps) {
    const { currentUser } = useUserContext();
    const { user: clerkUser } = useUser();
    const [notes, setNotes] = useState<OperationNote[]>([]);
    const [users, setUsers] = useState<UserItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [inputValue, setInputValue] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<OperationNoteCategory>('geral');
    const [filterCategory, setFilterCategory] = useState<'all' | OperationNoteCategory>('all');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [copiedNoteId, setCopiedNoteId] = useState<number | null>(null);
    const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
    const [editContent, setEditContent] = useState('');
    const [editRemainingSeconds, setEditRemainingSeconds] = useState(0);
    const [isUpdating, setIsUpdating] = useState(false);
    const [mentionSearch, setMentionSearch] = useState<string | null>(null);
    const [mentionCursor, setMentionCursor] = useState<{ start: number; end: number } | null>(null);
    const [noteToDelete, setNoteToDelete] = useState<number | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const inputRef = useRef<HTMLTextAreaElement>(null);
    const editInputRef = useRef<HTMLTextAreaElement>(null);
    const feedRef = useRef<HTMLDivElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const stickToBottomRef = useRef(true);

    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({
                behavior: reducedMotion ? 'auto' : behavior,
                block: 'end',
            });
        });
    }, []);

    const handleRealtimeEvent = useCallback((event: OperationChatRealtimeEvent) => {
        if (event.operation_id !== operationId) return;
        if (event.type === 'message.deleted') {
            setNotes((current) => current.filter((note) => note.id !== event.message_id));
            return;
        }

        setNotes((current) => upsertNote(current, event.message));
        if (event.type === 'message.created' && stickToBottomRef.current) {
            scrollToBottom();
        }
    }, [operationId, scrollToBottom]);

    const { status, reconnect } = useOperationChatRealtime(
        operationId,
        handleRealtimeEvent,
    );
    const connectionCopy = getConnectionCopy(status);

    const loadNotes = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const noteData = await getOperationNotes(operationId);
            setNotes(sortNotes(noteData));
            if (!silent) scrollToBottom('auto');
        } catch (error) {
            if (!silent) {
                console.error('Error loading operation conversation', error);
                toast.error('Não foi possível carregar a conversa. Tente novamente.');
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, [operationId, scrollToBottom]);

    useEffect(() => {
        void Promise.all([
            loadNotes(),
            getMentionableUsers().then(setUsers),
        ]).catch((error) => console.error('Error loading operation chat data', error));
    }, [loadNotes]);

    useEffect(() => {
        if (status === 'connected') return;
        const fallback = setInterval(() => {
            if (document.visibilityState === 'visible') void loadNotes(true);
        }, 15_000);
        return () => clearInterval(fallback);
    }, [loadNotes, status]);

    useEffect(() => {
        if (!editingNoteId) return;
        const target = notes.find((note) => note.id === editingNoteId);
        if (!target) {
            setEditingNoteId(null);
            return;
        }

        const calculateRemaining = () => Math.max(
            0,
            Math.floor(
                EDIT_WINDOW_SECONDS
                - ((Date.now() - new Date(target.created_at).getTime()) / 1000),
            ),
        );
        const initialRemaining = calculateRemaining();
        if (initialRemaining === 0) {
            setEditingNoteId(null);
            toast.error('O prazo de 2 minutos para editar terminou.');
            return;
        }

        setEditRemainingSeconds(initialRemaining);
        const timer = setInterval(() => {
            const remaining = calculateRemaining();
            setEditRemainingSeconds(remaining);
            if (remaining === 0) {
                clearInterval(timer);
                setEditingNoteId(null);
                toast.error('O prazo de 2 minutos para editar terminou.');
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [editingNoteId, notes]);

    const noteCounts = useMemo(() => {
        const counts = new Map<OperationNoteCategory, number>();
        CATEGORIES.forEach((category) => counts.set(category.id, 0));
        notes.forEach((note) => counts.set(note.category, (counts.get(note.category) ?? 0) + 1));
        return counts;
    }, [notes]);

    const displayedNotes = useMemo(() => (
        filterCategory === 'all'
            ? notes
            : notes.filter((note) => note.category === filterCategory)
    ), [filterCategory, notes]);

    const filteredUsers = useMemo(() => {
        if (mentionSearch === null) return [];
        return users.filter((user) => (
            user.name.toLocaleLowerCase('pt-BR').includes(mentionSearch)
            || user.email.toLocaleLowerCase('pt-BR').includes(mentionSearch)
        ));
    }, [mentionSearch, users]);

    const isCurrentUser = useCallback((note: OperationNote) => Boolean(
        (currentUser?.id && (note.author_id === currentUser.id || note.author_id === currentUser.db_id))
        || (clerkUser?.id && note.author_id === clerkUser.id)
        || (currentUser?.email && note.author_id === currentUser.email)
        || (
            currentUser?.name
            && note.author_name.toLocaleLowerCase('pt-BR').trim()
                === currentUser.name.toLocaleLowerCase('pt-BR').trim()
        )
        || (
            clerkUser?.fullName
            && note.author_name.toLocaleLowerCase('pt-BR').trim()
                === clerkUser.fullName.toLocaleLowerCase('pt-BR').trim()
        )
    ), [clerkUser, currentUser]);

    const startEditing = (note: OperationNote) => {
        const remaining = Math.max(
            0,
            Math.floor(
                EDIT_WINDOW_SECONDS
                - ((Date.now() - new Date(note.created_at).getTime()) / 1000),
            ),
        );
        if (remaining === 0) {
            toast.error('O prazo de 2 minutos para editar terminou.');
            return;
        }
        setEditingNoteId(note.id);
        setEditContent(note.content);
        setEditRemainingSeconds(remaining);
        requestAnimationFrame(() => editInputRef.current?.focus());
    };

    const saveEdit = async () => {
        const target = notes.find((note) => note.id === editingNoteId);
        if (!target || !editContent.trim() || isUpdating) return;
        setIsUpdating(true);
        try {
            const updated = await updateOperationNote(
                operationId,
                target.id,
                editContent,
                target.mentions,
                target.category,
            );
            setNotes((current) => upsertNote(current, updated));
            setEditingNoteId(null);
            setEditContent('');
            toast.success('Mensagem atualizada.');
        } catch {
            toast.error('Não foi possível editar a mensagem. Verifique o prazo e tente novamente.');
        } finally {
            setIsUpdating(false);
        }
    };

    const confirmDelete = async () => {
        if (noteToDelete === null) return;
        setIsDeleting(true);
        try {
            await deleteOperationNote(operationId, noteToDelete);
            setNotes((current) => current.filter((note) => note.id !== noteToDelete));
            toast.success('Mensagem excluída.');
        } catch {
            toast.error('Não foi possível excluir a mensagem. Tente novamente.');
        } finally {
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
            setNoteToDelete(null);
        }
    };

    const copyMessage = async (note: OperationNote) => {
        try {
            await navigator.clipboard.writeText(note.content);
            setCopiedNoteId(note.id);
            toast.success('Mensagem copiada.');
            setTimeout(() => setCopiedNoteId(null), 2000);
        } catch {
            toast.error('Não foi possível copiar a mensagem.');
        }
    };

    const submitMessage = async (event?: React.FormEvent) => {
        event?.preventDefault();
        const content = inputValue.trim();
        if (!content || isSubmitting) return;

        setIsSubmitting(true);
        const mentionedIds = users
            .filter((user) => content.includes(`@${user.name}`))
            .map((user) => user.id);
        try {
            const created = await createOperationNote(
                operationId,
                content,
                JSON.stringify(mentionedIds),
                selectedCategory,
            );
            setNotes((current) => upsertNote(current, created));
            setInputValue('');
            setMentionSearch(null);
            stickToBottomRef.current = true;
            scrollToBottom();
        } catch {
            toast.error('Não foi possível enviar. Sua mensagem foi mantida para tentar novamente.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleInputChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = event.target.value;
        const cursorPosition = event.target.selectionStart;
        setInputValue(value);
        const match = value.slice(0, cursorPosition).match(/@([\p{L}\p{N}._-]*)$/u);
        if (!match) {
            setMentionSearch(null);
            setMentionCursor(null);
            return;
        }
        setMentionSearch(match[1].toLocaleLowerCase('pt-BR'));
        setMentionCursor({
            start: cursorPosition - match[1].length - 1,
            end: cursorPosition,
        });
    };

    const selectMention = (user: UserItem) => {
        if (!mentionCursor) return;
        const nextValue = `${inputValue.slice(0, mentionCursor.start)}@${user.name} ${inputValue.slice(mentionCursor.end)}`;
        setInputValue(nextValue);
        setMentionSearch(null);
        setMentionCursor(null);
        requestAnimationFrame(() => inputRef.current?.focus());
    };

    const openMentions = () => {
        const separator = inputValue.length > 0 && !inputValue.endsWith(' ') ? ' ' : '';
        const nextValue = `${inputValue}${separator}@`;
        setInputValue(nextValue);
        setMentionSearch('');
        setMentionCursor({ start: nextValue.length - 1, end: nextValue.length });
        requestAnimationFrame(() => inputRef.current?.focus());
    };

    const handleFeedScroll = () => {
        const feed = feedRef.current;
        if (!feed) return;
        stickToBottomRef.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
    };

    return (
        <section className="flex h-full min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-sm">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-950">
                        <MessagesSquare aria-hidden="true" className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold tracking-tight text-balance">
                            Conversa da Operação
                        </h2>
                        <div
                            aria-live="polite"
                            className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground"
                        >
                            <span className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full motion-safe:animate-pulse',
                                connectionCopy.dotClassName,
                            )} />
                            <span>{connectionCopy.label}</span>
                            <span aria-hidden="true" className="hidden sm:inline">·</span>
                            <span className="hidden sm:inline">Edição por 2 min</span>
                        </div>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    {status !== 'connected' ? (
                        <button
                            aria-label="Tentar reconectar o chat"
                            className="inline-flex h-8 w-8 touch-manipulation items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={reconnect}
                            title="Tentar reconectar"
                            type="button"
                        >
                            {status === 'offline' ? (
                                <WifiOff aria-hidden="true" className="h-3.5 w-3.5" />
                            ) : (
                                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 motion-safe:animate-spin" />
                            )}
                        </button>
                    ) : null}
                    <span
                        aria-label={`${notes.length} mensagens`}
                        className="rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground"
                    >
                        {notes.length}
                    </span>
                </div>
            </header>

            <nav
                aria-label="Filtrar mensagens por assunto"
                className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-muted/20 px-3 py-2 scrollbar-none"
            >
                <button
                    aria-pressed={filterCategory === 'all'}
                    className={cn(
                        'h-7 shrink-0 touch-manipulation rounded-lg border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        filterCategory === 'all'
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                            : 'border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground',
                    )}
                    onClick={() => setFilterCategory('all')}
                    type="button"
                >
                    Todas <span className="ml-1 tabular-nums opacity-70">{notes.length}</span>
                </button>
                {CATEGORIES.map((category) => {
                    const Icon = category.icon;
                    const active = filterCategory === category.id;
                    return (
                        <button
                            aria-pressed={active}
                            className={cn(
                                'inline-flex h-7 shrink-0 touch-manipulation items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                active
                                    ? category.selectedClassName
                                    : 'border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground',
                            )}
                            key={category.id}
                            onClick={() => setFilterCategory(category.id)}
                            type="button"
                        >
                            <Icon aria-hidden="true" className="h-3 w-3" />
                            {category.label}
                            <span className="tabular-nums opacity-70">{noteCounts.get(category.id)}</span>
                        </button>
                    );
                })}
            </nav>

            <div
                className="min-h-0 flex-1 overscroll-contain overflow-y-auto bg-zinc-50/70 px-4 py-4 dark:bg-zinc-950/30"
                onScroll={handleFeedScroll}
                ref={feedRef}
            >
                {loading ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground" role="status">
                        <Loader2 aria-hidden="true" className="h-5 w-5 motion-safe:animate-spin" />
                        <span className="text-xs font-medium">Carregando conversa…</span>
                    </div>
                ) : displayedNotes.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-background shadow-sm">
                            <Sparkles aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <h3 className="mt-3 text-sm font-semibold text-balance">
                            {notes.length === 0 ? 'Comece a conversa' : 'Nenhuma mensagem neste assunto'}
                        </h3>
                        <p className="mt-1 max-w-72 text-xs leading-relaxed text-pretty text-muted-foreground">
                            {notes.length === 0
                                ? 'Registre decisões, atualizações de carga e pendências para manter toda a equipe alinhada.'
                                : 'Escolha outro filtro ou envie uma nova mensagem com este assunto.'}
                        </p>
                    </div>
                ) : (
                    <ol aria-label="Mensagens da operação" aria-live="polite" className="space-y-3" role="log">
                        {displayedNotes.map((note, index) => {
                            const mine = isCurrentUser(note);
                            const authorName = note.author_name || 'Usuário';
                            const dateLabel = getDateLabel(note.created_at);
                            const previousDateLabel = index > 0
                                ? getDateLabel(displayedNotes[index - 1].created_at)
                                : null;
                            const showDate = dateLabel !== previousDateLabel;
                            const secondsSinceCreation = (
                                Date.now() - new Date(note.created_at).getTime()
                            ) / 1000;
                            const canEdit = mine && secondsSinceCreation <= EDIT_WINDOW_SECONDS;
                            const editing = editingNoteId === note.id;

                            return (
                                <React.Fragment key={note.id}>
                                    {showDate ? (
                                        <li aria-label={dateLabel} className="flex items-center gap-3 py-2">
                                            <span aria-hidden="true" className="h-px flex-1 bg-border" />
                                            <span className="rounded-full border border-border bg-background px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
                                                {dateLabel}
                                            </span>
                                            <span aria-hidden="true" className="h-px flex-1 bg-border" />
                                        </li>
                                    ) : null}

                                    <li
                                        className={cn('group flex gap-2.5', mine ? 'justify-end pl-8' : 'justify-start pr-8')}
                                        style={{ contentVisibility: 'auto', containIntrinsicSize: '0 80px' }}
                                    >
                                        {!mine ? (
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    'mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold shadow-sm',
                                                    getAvatarColor(authorName),
                                                )}
                                            >
                                                {authorName.charAt(0).toLocaleUpperCase('pt-BR')}
                                            </span>
                                        ) : null}

                                        <div className={cn('min-w-0 max-w-[82%]', mine && 'items-end')}>
                                            {editing ? (
                                                <div className="w-full min-w-64 space-y-2 rounded-2xl rounded-br-md border-2 border-primary/50 bg-background p-3 shadow-md">
                                                    <div className="flex items-center justify-between gap-3 text-[11px]">
                                                        <span className="inline-flex items-center gap-1 font-semibold text-primary">
                                                            <Pencil aria-hidden="true" className="h-3 w-3" />
                                                            Editando mensagem
                                                        </span>
                                                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                                                            <Clock3 aria-hidden="true" className="h-3 w-3" />
                                                            {Math.floor(editRemainingSeconds / 60)}:{String(editRemainingSeconds % 60).padStart(2, '0')}
                                                        </span>
                                                    </div>
                                                    <Textarea
                                                        aria-label="Editar mensagem"
                                                        autoComplete="off"
                                                        className="min-h-20 resize-none text-xs"
                                                        maxLength={MESSAGE_LIMIT}
                                                        name="edited-message"
                                                        onChange={(event) => setEditContent(event.target.value)}
                                                        onKeyDown={(event) => {
                                                            if (event.key === 'Escape') setEditingNoteId(null);
                                                            if (event.key === 'Enter' && !event.shiftKey) {
                                                                event.preventDefault();
                                                                void saveEdit();
                                                            }
                                                        }}
                                                        ref={editInputRef}
                                                        value={editContent}
                                                    />
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[10px] text-muted-foreground">Esc cancela · Enter salva</span>
                                                        <div className="flex gap-1.5">
                                                            <Button
                                                                className="h-7 px-2 text-[11px]"
                                                                onClick={() => setEditingNoteId(null)}
                                                                size="sm"
                                                                type="button"
                                                                variant="ghost"
                                                            >
                                                                Cancelar
                                                            </Button>
                                                            <Button
                                                                className="h-7 px-2.5 text-[11px]"
                                                                disabled={isUpdating || !editContent.trim()}
                                                                onClick={() => void saveEdit()}
                                                                size="sm"
                                                                type="button"
                                                            >
                                                                {isUpdating ? (
                                                                    <Loader2 aria-hidden="true" className="h-3 w-3 motion-safe:animate-spin" />
                                                                ) : (
                                                                    <Check aria-hidden="true" className="h-3 w-3" />
                                                                )}
                                                                Salvar
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <>
                                                    <article className={cn(
                                                        'rounded-2xl px-3 py-2.5 shadow-sm',
                                                        mine
                                                            ? 'rounded-br-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                                                            : 'rounded-bl-md border border-border bg-background',
                                                    )}>
                                                        <div className={cn(
                                                            'mb-1 flex min-w-0 items-center gap-2 text-[10px]',
                                                            mine ? 'justify-end text-zinc-300 dark:text-zinc-600' : 'text-muted-foreground',
                                                        )}>
                                                            <span className="truncate font-semibold">{mine ? 'Você' : authorName}</span>
                                                            <time className="shrink-0 tabular-nums" dateTime={note.created_at}>
                                                                {TIME_FORMATTER.format(new Date(note.created_at))}
                                                            </time>
                                                            {note.edited_at ? <span className="shrink-0">editada</span> : null}
                                                        </div>
                                                        <MessageContent mine={mine} note={note} />
                                                    </article>

                                                    <div className={cn(
                                                        'mt-1 flex items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100',
                                                        mine ? 'justify-end' : 'justify-start',
                                                    )}>
                                                        {canEdit ? (
                                                            <button
                                                                aria-label="Editar mensagem"
                                                                className="inline-flex h-7 w-7 touch-manipulation items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                                onClick={() => startEditing(note)}
                                                                title="Editar mensagem"
                                                                type="button"
                                                            >
                                                                <Pencil aria-hidden="true" className="h-3 w-3" />
                                                            </button>
                                                        ) : null}
                                                        <button
                                                            aria-label="Copiar mensagem"
                                                            className="inline-flex h-7 w-7 touch-manipulation items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                            onClick={() => void copyMessage(note)}
                                                            title="Copiar mensagem"
                                                            type="button"
                                                        >
                                                            {copiedNoteId === note.id ? (
                                                                <Check aria-hidden="true" className="h-3 w-3 text-emerald-600" />
                                                            ) : (
                                                                <Copy aria-hidden="true" className="h-3 w-3" />
                                                            )}
                                                        </button>
                                                        {mine ? (
                                                            <button
                                                                aria-label="Excluir mensagem"
                                                                className="inline-flex h-7 w-7 touch-manipulation items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-rose-950/40"
                                                                onClick={() => {
                                                                    setNoteToDelete(note.id);
                                                                    setIsDeleteDialogOpen(true);
                                                                }}
                                                                title="Excluir mensagem"
                                                                type="button"
                                                            >
                                                                <Trash2 aria-hidden="true" className="h-3 w-3" />
                                                            </button>
                                                        ) : null}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </li>
                                </React.Fragment>
                            );
                        })}
                    </ol>
                )}
                <div ref={messagesEndRef} />
            </div>

            <form className="relative shrink-0 space-y-2.5 border-t border-border bg-card p-3" onSubmit={submitMessage}>
                {mentionSearch !== null ? (
                    <div
                        aria-label="Pessoas que podem ser mencionadas"
                        className="absolute bottom-full left-3 z-40 mb-2 max-h-52 w-72 overscroll-contain overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                        role="listbox"
                    >
                        <div className="flex items-center justify-between px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            <span>Mencionar alguém</span>
                            <button
                                aria-label="Fechar lista de menções"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={() => setMentionSearch(null)}
                                type="button"
                            >
                                <X aria-hidden="true" className="h-3 w-3" />
                            </button>
                        </div>
                        {filteredUsers.length > 0 ? filteredUsers.map((user) => (
                            <button
                                className="flex w-full touch-manipulation items-center gap-2.5 rounded-lg px-2 py-2 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                key={user.id}
                                onClick={() => selectMention(user)}
                                aria-selected="false"
                                role="option"
                                type="button"
                            >
                                <span className={cn(
                                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold',
                                    getAvatarColor(user.name),
                                )}>
                                    {user.name.charAt(0).toLocaleUpperCase('pt-BR')}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold">{user.name}</span>
                                    <span className="block truncate text-[10px] text-muted-foreground">{user.email}</span>
                                </span>
                            </button>
                        )) : (
                            <p className="px-2 py-3 text-center text-xs text-muted-foreground">Nenhuma pessoa encontrada.</p>
                        )}
                    </div>
                ) : null}

                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
                    <span className="mr-1 shrink-0 text-[10px] font-medium text-muted-foreground">Assunto</span>
                    {CATEGORIES.map((category) => {
                        const Icon = category.icon;
                        const selected = selectedCategory === category.id;
                        return (
                            <button
                                aria-pressed={selected}
                                className={cn(
                                    'inline-flex h-7 shrink-0 touch-manipulation items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                    selected ? category.selectedClassName : category.badgeClassName,
                                )}
                                key={category.id}
                                onClick={() => setSelectedCategory(category.id)}
                                type="button"
                            >
                                <Icon aria-hidden="true" className="h-3 w-3" />
                                {category.label}
                            </button>
                        );
                    })}
                </div>

                <div className="rounded-xl border border-border bg-background p-2 shadow-sm transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                    <Textarea
                        aria-label="Mensagem para a equipe da operação"
                        autoComplete="off"
                        className="min-h-14 max-h-32 resize-none border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0"
                        maxLength={MESSAGE_LIMIT}
                        name="operation-message"
                        onChange={handleInputChange}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault();
                                void submitMessage();
                            }
                        }}
                        placeholder="Escreva uma atualização para a equipe…"
                        ref={inputRef}
                        value={inputValue}
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/60 pt-1.5">
                        <div className="flex items-center gap-1">
                            <button
                                className="inline-flex h-7 touch-manipulation items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={openMentions}
                                type="button"
                            >
                                <AtSign aria-hidden="true" className="h-3.5 w-3.5" />
                                Mencionar
                            </button>
                            {inputValue.length > 3500 ? (
                                <span className="text-[10px] tabular-nums text-muted-foreground">
                                    {inputValue.length}/{MESSAGE_LIMIT}
                                </span>
                            ) : null}
                        </div>
                        <Button
                            className="h-8 gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                            disabled={isSubmitting}
                            type="submit"
                        >
                            {isSubmitting ? (
                                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 motion-safe:animate-spin" />
                            ) : (
                                <Send aria-hidden="true" className="h-3.5 w-3.5" />
                            )}
                            {isSubmitting ? 'Enviando…' : 'Enviar'}
                        </Button>
                    </div>
                </div>
            </form>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-[400px]">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir Mensagem</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta mensagem será removida da conversa para toda a equipe.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-rose-600 text-white hover:bg-rose-700"
                            disabled={isDeleting}
                            onClick={() => void confirmDelete()}
                        >
                            {isDeleting ? 'Excluindo…' : 'Excluir mensagem'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </section>
    );
}
