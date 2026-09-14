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
    getOperationNotesCounts,
    getOperationNotesWithMeta,
    type OperationNote,
    type OperationNoteCategory,
    type OperationNoteCounts,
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
    avatar?: string | null;
    nickname?: string | null;
}

interface OperationNotesSidebarProps {
    operationId: number;
    className?: string;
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
        (left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime() || left.id - right.id,
    );
}

function upsertNote(notes: OperationNote[], incoming: OperationNote): OperationNote[] {
    const existingIndex = notes.findIndex((note) => note.id === incoming.id);
    if (existingIndex === -1) return sortNotes([...notes, incoming]);
    const next = [...notes];
    next[existingIndex] = incoming;
    return next;
}

export function reconcileSnapshot(
    existingNotes: OperationNote[],
    incomingNotes: OperationNote[],
    deletedIds: Set<number>,
    options?: { isAuthoritativeRange?: boolean; rangeMinId?: number },
): OperationNote[] {
    const map = new Map<number, OperationNote>();
    for (const n of existingNotes) {
        if (!deletedIds.has(n.id)) {
            map.set(n.id, n);
        }
    }

    const incomingIds = new Set<number>();
    for (const inc of incomingNotes) {
        if (deletedIds.has(inc.id)) continue;
        incomingIds.add(inc.id);
        const existing = map.get(inc.id);
        if (!existing) {
            map.set(inc.id, inc);
        } else {
            // Coordinate timestamps: do not allow older snapshot to overwrite newer edit
            const existingTime = new Date(existing.edited_at || existing.created_at).getTime();
            const incomingTime = new Date(inc.edited_at || inc.created_at).getTime();
            if (incomingTime >= existingTime) {
                map.set(inc.id, inc);
            }
        }
    }

    // Authoritative range sync: if notes loaded in client memory within [rangeMinId, ...] are missing
    // from the authoritative snapshot, they were deleted on the server while offline!
    if (options?.isAuthoritativeRange && options.rangeMinId !== undefined) {
        for (const [id] of map.entries()) {
            if (id >= options.rangeMinId && !incomingIds.has(id)) {
                map.delete(id);
                deletedIds.add(id);
            }
        }
    }

    return Array.from(map.values()).sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id,
    );
}

export interface UserMentionToken {
    id: string;
    name: string;
    email?: string;
    token: string;
}

export function formatMentionToken(user: UserItem, allUsers: UserItem[]): string {
    const homonyms = allUsers.filter(
        (u) => u.name.trim().toLowerCase() === user.name.trim().toLowerCase(),
    );
    if (homonyms.length > 1 && user.email) {
        return `@${user.name} (${user.email})`;
    }
    return `@${user.name}`;
}

export function resolveMentionedUserIds(
    content: string,
    availableUsers: UserItem[],
    explicitMentions: UserMentionToken[] = [],
): string[] {
    if (!content || !availableUsers.length) return [];
    const matchedIds = new Set<string>();
    let remaining = content;

    // 1. Match explicit mention tokens selected from dropdown
    for (const exp of explicitMentions) {
        if (remaining.includes(exp.token) || (exp.email && remaining.includes(exp.email))) {
            matchedIds.add(exp.id);
            remaining = remaining.split(exp.token).join(' ');
        }
    }

    // 2. Match email-qualified manual mentions: @Name (email@example.com)
    const emailQualifiedRegex = /@([^()]+)\s+\(([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\)/g;
    let eqMatch: RegExpExecArray | null;
    while ((eqMatch = emailQualifiedRegex.exec(content)) !== null) {
        const email = eqMatch[2].toLowerCase();
        const found = availableUsers.find((u) => u.email.toLowerCase() === email);
        if (found) {
            matchedIds.add(found.id);
            remaining = remaining.replace(eqMatch[0], ' ');
        }
    }

    // 3. Match plain @Name, sorted descending by name length to prioritize longer names (e.g. "@Ana Paula" over "@Ana")
    const sorted = [...availableUsers].sort((a, b) => b.name.length - a.name.length);
    for (const user of sorted) {
        const escapedName = user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`@${escapedName}(?=[\\s.,!?;:]|$)`, 'gi');
        if (regex.test(remaining)) {
            const sameNameUsers = availableUsers.filter(
                (u) => u.name.trim().toLowerCase() === user.name.trim().toLowerCase(),
            );
            if (sameNameUsers.length === 1) {
                matchedIds.add(user.id);
                remaining = remaining.replace(regex, ' ');
            } else {
                // Ambiguous homonym typed manually without selection or email: do NOT pick arbitrarily!
                remaining = remaining.replace(regex, ' ');
            }
        }
    }

    return Array.from(matchedIds);
}

interface OperationDraft {
    version: number;
    text: string;
    category: OperationNoteCategory;
    mentions: UserMentionToken[];
}

interface PendingAttempt {
    clientId: string;
    operationId: number;
    attemptVersion: number;
    content: string;
    category: OperationNoteCategory;
    mentions: string[];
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

export function OperationNotesSidebar({ operationId, className }: OperationNotesSidebarProps) {
    const { currentUser } = useUserContext();
    const { user: clerkUser } = useUser();
    const [notes, setNotes] = useState<OperationNote[]>([]);
    const [users, setUsers] = useState<UserItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [inputValue, setInputValue] = useState('');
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

    const [hasMore, setHasMore] = useState(false);
    const [oldestId, setOldestId] = useState<number | null>(null);
    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const [categoryCounts, setCategoryCounts] = useState<OperationNoteCounts>({
        total: 0,
        categories: { geral: 0, logistica: 0, financeiro: 0, documentos: 0, urgente: 0 },
    });
    const mountEpochRef = useRef(Date.now());
    const contextSeqRef = useRef(0);
    const activeContextTokenRef = useRef<string>('');
    const deletedNoteIdsRef = useRef<Set<number>>(new Set());
    const draftsByOperationRef = useRef<Map<number, OperationDraft>>(new Map());
    const selectedMentionsRef = useRef<UserMentionToken[]>([]);
    const editMentionsRef = useRef<UserMentionToken[]>([]);
    const prevOperationIdRef = useRef(operationId);
    const pendingAttemptRef = useRef<PendingAttempt | null>(null);

    const getContextToken = useCallback(() => {
        return `${operationId}:${filterCategory}:${mountEpochRef.current}:${contextSeqRef.current}`;
    }, [operationId, filterCategory]);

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

    const loadCounts = useCallback(async () => {
        const token = getContextToken();
        try {
            const counts = await getOperationNotesCounts(operationId);
            if (activeContextTokenRef.current !== token) return;
            setCategoryCounts(counts);
        } catch (err) {
            if (activeContextTokenRef.current !== token) return;
            console.error('Error loading note counts', err);
        }
    }, [operationId, getContextToken]);

    const handleRealtimeEvent = useCallback((event: OperationChatRealtimeEvent) => {
        if (event.operation_id !== operationId) return;
        if (event.type === 'message.deleted') {
            deletedNoteIdsRef.current.add(event.message_id);
            setNotes((current) => current.filter((note) => note.id !== event.message_id));
            void loadCounts();
            return;
        }

        if (deletedNoteIdsRef.current.has(event.message.id)) return;

        setNotes((current) => upsertNote(current, event.message));
        void loadCounts();
        if (event.type === 'message.created' && stickToBottomRef.current) {
            scrollToBottom();
        }
    }, [operationId, scrollToBottom, loadCounts]);

    const loadNotes = useCallback(async (silent = false) => {
        const token = getContextToken();
        if (!silent) setLoading(true);
        try {
            const result = await getOperationNotesWithMeta(operationId, {
                limit: 50,
                category: filterCategory === 'all' ? undefined : filterCategory,
            });
            if (activeContextTokenRef.current !== token) return;
            const validNotes = result.notes.filter((n) => !deletedNoteIdsRef.current.has(n.id));
            setNotes(sortNotes(validNotes));
            setHasMore(result.hasMore);
            setOldestId(result.oldestId);
            if (!silent) scrollToBottom('auto');
        } catch (error) {
            if (activeContextTokenRef.current !== token) return;
            if (!silent) {
                console.error('Error loading operation conversation', error);
                toast.error('Não foi possível carregar a conversa. Tente novamente.');
            }
        } finally {
            if (activeContextTokenRef.current === token && !silent) setLoading(false);
        }
    }, [operationId, filterCategory, getContextToken, scrollToBottom]);

    const handleReconnect = useCallback(async () => {
        const token = getContextToken();
        try {
            const feed = feedRef.current;
            let anchorNoteId: number | null = null;
            let anchorOffsetTop = 0;
            const isNearBottom = feed ? feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80 : true;

            if (feed && !isNearBottom) {
                const noteElements = feed.querySelectorAll<HTMLElement>('[data-note-id]');
                const feedRect = feed.getBoundingClientRect();
                for (const el of Array.from(noteElements)) {
                    const rect = el.getBoundingClientRect();
                    if (rect.bottom >= feedRect.top + 10) {
                        anchorNoteId = Number(el.getAttribute('data-note-id'));
                        anchorOffsetTop = rect.top - feedRect.top;
                        break;
                    }
                }
            }

            // Authoritative range snapshot: fetch from minimum loaded ID currently in memory
            const minLoadedId = notes.length > 0 ? notes[0].id : undefined;
            let allFetched: OperationNote[] = [];
            let currentSinceId = minLoadedId;
            let hasMorePages = true;

            while (hasMorePages) {
                const result = await getOperationNotesWithMeta(operationId, {
                    limit: 100,
                    since_id: currentSinceId,
                    category: filterCategory === 'all' ? undefined : filterCategory,
                });

                if (activeContextTokenRef.current !== token) return;

                allFetched = [...allFetched, ...result.notes];
                if (result.hasMore && result.notes.length > 0) {
                    const newestId = result.notes[result.notes.length - 1].id;
                    currentSinceId = newestId + 1;
                } else {
                    hasMorePages = false;
                }
            }

            if (activeContextTokenRef.current !== token) return;

            setNotes((current) => {
                return reconcileSnapshot(
                    current,
                    allFetched,
                    deletedNoteIdsRef.current,
                    {
                        isAuthoritativeRange: minLoadedId !== undefined,
                        rangeMinId: minLoadedId,
                    },
                );
            });

            void loadCounts();

            // Restore scroll position preserving reading anchor
            requestAnimationFrame(() => {
                if (feed) {
                    if (isNearBottom) {
                        scrollToBottom('auto');
                    } else if (anchorNoteId !== null) {
                        const anchorEl = feed.querySelector<HTMLElement>(`[data-note-id="${anchorNoteId}"]`);
                        if (anchorEl) {
                            const feedRect = feed.getBoundingClientRect();
                            const currentOffset = anchorEl.getBoundingClientRect().top - feedRect.top;
                            feed.scrollTop += (currentOffset - anchorOffsetTop);
                        }
                    }
                }
            });
        } catch (err) {
            if (activeContextTokenRef.current !== token) return;
            console.error('Failed to sync notes after reconnect', err);
        }
    }, [operationId, filterCategory, notes, getContextToken, loadCounts, scrollToBottom]);

    const { status, reconnect } = useOperationChatRealtime(
        operationId,
        handleRealtimeEvent,
        handleReconnect,
    );
    const connectionCopy = getConnectionCopy(status);

    const loadOlderNotes = useCallback(async () => {
        const token = getContextToken();
        if (isLoadingOlder || !hasMore || oldestId === null) return;
        setIsLoadingOlder(true);
        const feed = feedRef.current;
        const prevScrollHeight = feed?.scrollHeight ?? 0;
        const prevScrollTop = feed?.scrollTop ?? 0;

        try {
            const result = await getOperationNotesWithMeta(operationId, {
                limit: 50,
                before_id: oldestId,
                category: filterCategory === 'all' ? undefined : filterCategory,
            });

            if (activeContextTokenRef.current !== token) return;

            setNotes((current) => {
                const existingIds = new Set(current.map((n) => n.id));
                const newNotes = result.notes.filter(
                    (n) => !existingIds.has(n.id) && !deletedNoteIdsRef.current.has(n.id),
                );
                return sortNotes([...newNotes, ...current]);
            });
            setHasMore(result.hasMore);
            setOldestId(result.oldestId);

            requestAnimationFrame(() => {
                if (feed) {
                    feed.scrollTop = feed.scrollHeight - prevScrollHeight + prevScrollTop;
                }
            });
        } catch (err) {
            if (activeContextTokenRef.current !== token) return;
            console.error('Failed to load older notes', err);
            toast.error('Não foi possível carregar mensagens anteriores.');
        } finally {
            if (activeContextTokenRef.current === token) {
                setIsLoadingOlder(false);
            }
        }
    }, [isLoadingOlder, hasMore, oldestId, operationId, filterCategory, getContextToken]);

    useEffect(() => {
        void Promise.all([
            loadNotes(),
            loadCounts(),
            getMentionableUsers().then(setUsers),
        ]).catch((error) => console.error('Error loading operation chat data', error));
    }, [loadNotes, loadCounts]);

    useEffect(() => {
        if (status === 'connected') return;
        const fallback = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void loadNotes(true);
                void loadCounts();
            }
        }, 15_000);
        return () => clearInterval(fallback);
    }, [loadNotes, loadCounts, status]);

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

    const displayedNotes = useMemo(() => (
        filterCategory === 'all'
            ? notes
            : notes.filter((note) => note.category === filterCategory)
    ), [filterCategory, notes]);
    const composeCategory = filterCategory === 'all' ? 'geral' : filterCategory;

    const filteredUsers = useMemo(() => {
        if (mentionSearch === null) return [];
        return users.filter((user) => (
            user.name.toLocaleLowerCase('pt-BR').includes(mentionSearch)
            || user.email.toLocaleLowerCase('pt-BR').includes(mentionSearch)
        ));
    }, [mentionSearch, users]);

    const isCurrentUser = useCallback((note: OperationNote) => {
        const authorId = note.author_id;
        if (!authorId) return false;
        return Boolean(
            (currentUser?.db_id && authorId === currentUser.db_id)
            || (currentUser?.id && authorId === currentUser.id)
            || (clerkUser?.id && authorId === clerkUser.id)
        );
    }, [currentUser?.db_id, currentUser?.id, clerkUser?.id]);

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

        // Hydrate existing mentions for edit mode
        try {
            const rawMentions: string[] = JSON.parse(note.mentions || '[]');
            const existingTokens: UserMentionToken[] = [];
            for (const uid of rawMentions) {
                const u = users.find((user) => user.id === String(uid));
                if (u) {
                    existingTokens.push({
                        id: u.id,
                        name: u.name,
                        email: u.email,
                        token: formatMentionToken(u, users),
                    });
                } else {
                    existingTokens.push({
                        id: String(uid),
                        name: '',
                        token: '',
                    });
                }
            }
            editMentionsRef.current = existingTokens;
        } catch {
            editMentionsRef.current = [];
        }

        requestAnimationFrame(() => editInputRef.current?.focus());
    };

    const saveEdit = async () => {
        const token = getContextToken();
        const target = notes.find((note) => note.id === editingNoteId);
        if (!target || !editContent.trim() || isUpdating) return;
        setIsUpdating(true);
        const editMentionedIds = resolveMentionedUserIds(editContent, users, editMentionsRef.current);
        try {
            const updated = await updateOperationNote(
                operationId,
                target.id,
                editContent,
                JSON.stringify(editMentionedIds),
                target.category,
            );
            if (activeContextTokenRef.current !== token) return;
            setNotes((current) => upsertNote(current, updated));
            setEditingNoteId(null);
            setEditContent('');
            editMentionsRef.current = [];
            toast.success('Mensagem atualizada.');
        } catch {
            if (activeContextTokenRef.current !== token) return;
            toast.error('Não foi possível editar a mensagem. Verifique o prazo e tente novamente.');
        } finally {
            if (activeContextTokenRef.current === token) {
                setIsUpdating(false);
            }
        }
    };

    const confirmDelete = async () => {
        const token = getContextToken();
        if (noteToDelete === null) return;
        setIsDeleting(true);
        try {
            await deleteOperationNote(operationId, noteToDelete);
            if (activeContextTokenRef.current !== token) return;
            deletedNoteIdsRef.current.add(noteToDelete);
            setNotes((current) => current.filter((note) => note.id !== noteToDelete));
            void loadCounts();
            toast.success('Mensagem excluída.');
        } catch {
            if (activeContextTokenRef.current !== token) return;
            toast.error('Não foi possível excluir a mensagem. Tente novamente.');
        } finally {
            if (activeContextTokenRef.current === token) {
                setIsDeleting(false);
                setIsDeleteDialogOpen(false);
                setNoteToDelete(null);
            }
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
        const token = getContextToken();
        const originOperationId = operationId;

        const mentionedIds = resolveMentionedUserIds(content, users, selectedMentionsRef.current);

        const currentDraft = draftsByOperationRef.current.get(originOperationId) || {
            version: 1,
            text: content,
            category: composeCategory,
            mentions: selectedMentionsRef.current,
        };
        const attemptVersion = currentDraft.version;

        const isRetry = (
            pendingAttemptRef.current !== null
            && pendingAttemptRef.current.operationId === originOperationId
            && pendingAttemptRef.current.content === content
            && pendingAttemptRef.current.category === composeCategory
            && JSON.stringify(pendingAttemptRef.current.mentions) === JSON.stringify(mentionedIds)
        );

        const clientId = isRetry
            ? pendingAttemptRef.current!.clientId
            : (
                typeof crypto !== 'undefined' && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`
            );

        pendingAttemptRef.current = {
            clientId,
            operationId: originOperationId,
            attemptVersion,
            content,
            category: composeCategory,
            mentions: mentionedIds,
        };

        try {
            const created = await createOperationNote(
                originOperationId,
                content,
                JSON.stringify(mentionedIds),
                composeCategory,
                clientId,
            );
            pendingAttemptRef.current = null;

            // Only insert into notes if the user is still in the same operation context
            if (activeContextTokenRef.current === token && operationId === originOperationId) {
                setNotes((current) => upsertNote(current, created));
                void loadCounts();
                stickToBottomRef.current = true;
                scrollToBottom();
            }

            // Only clear the draft of origin operation if user hasn't typed newer text while in-flight
            const latestDraft = draftsByOperationRef.current.get(originOperationId);
            if (latestDraft && latestDraft.version === attemptVersion) {
                draftsByOperationRef.current.delete(originOperationId);
                if (operationId === originOperationId) {
                    setInputValue((current) => (current.trim() === content ? '' : current));
                    selectedMentionsRef.current = [];
                }
            }

            setMentionSearch(null);
        } catch {
            if (activeContextTokenRef.current === token) {
                toast.error('Não foi possível enviar. Sua mensagem foi mantida para tentar novamente.');
            }
        } finally {
            if (activeContextTokenRef.current === token) {
                setIsSubmitting(false);
            }
        }
    };

    // Coordinate context lifecycle and invalidation
    useEffect(() => {
        contextSeqRef.current += 1;
        const nextToken = `${operationId}:${filterCategory}:${mountEpochRef.current}:${contextSeqRef.current}`;
        activeContextTokenRef.current = nextToken;
        deletedNoteIdsRef.current.clear();

        return () => {
            activeContextTokenRef.current = '';
        };
    }, [operationId, filterCategory]);

    // Preserve versioned drafts across operations
    useEffect(() => {
        if (prevOperationIdRef.current !== operationId) {
            const prevDraft = draftsByOperationRef.current.get(prevOperationIdRef.current) || {
                version: 0,
                text: '',
                category: 'geral' as OperationNoteCategory,
                mentions: [],
            };
            prevDraft.text = inputValue;
            prevDraft.category = composeCategory;
            prevDraft.mentions = selectedMentionsRef.current;
            draftsByOperationRef.current.set(prevOperationIdRef.current, prevDraft);

            prevOperationIdRef.current = operationId;

            const nextDraft = draftsByOperationRef.current.get(operationId);
            setInputValue(nextDraft?.text ?? '');
            selectedMentionsRef.current = nextDraft?.mentions ?? [];
            setMentionSearch(null);
            setMentionCursor(null);
        }
    }, [operationId, inputValue, composeCategory]);

    const handleInputChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = event.target.value;
        const cursorPosition = event.target.selectionStart;
        setInputValue(value);

        const currentDraft = draftsByOperationRef.current.get(operationId) || {
            version: 0,
            text: '',
            category: composeCategory,
            mentions: [],
        };
        currentDraft.version += 1;
        currentDraft.text = value;
        currentDraft.category = composeCategory;
        currentDraft.mentions = selectedMentionsRef.current;
        draftsByOperationRef.current.set(operationId, currentDraft);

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
        const token = formatMentionToken(user, users);
        const nextValue = `${inputValue.slice(0, mentionCursor.start)}${token} ${inputValue.slice(mentionCursor.end)}`;

        // Explicitly track selected mention with ID and token
        selectedMentionsRef.current = [
            ...selectedMentionsRef.current.filter((m) => m.token !== token && m.id !== user.id),
            { id: user.id, name: user.name, email: user.email, token },
        ];

        setInputValue(nextValue);

        const currentDraft = draftsByOperationRef.current.get(operationId) || {
            version: 0,
            text: '',
            category: composeCategory,
            mentions: [],
        };
        currentDraft.version += 1;
        currentDraft.text = nextValue;
        currentDraft.category = composeCategory;
        currentDraft.mentions = selectedMentionsRef.current;
        draftsByOperationRef.current.set(operationId, currentDraft);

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

    const totalCount = categoryCounts.total > 0 ? categoryCounts.total : notes.length;

    return (
        <section className={cn("flex h-full min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-sm", className)}>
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
                        aria-label={`${totalCount} mensagens`}
                        className="rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground"
                    >
                        {totalCount}
                    </span>
                </div>
            </header>

            <nav
                aria-label="Filtrar mensagens e definir o assunto da próxima mensagem"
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
                    Todas <span className="ml-1 tabular-nums opacity-70">{totalCount}</span>
                </button>
                {CATEGORIES.map((category) => {
                    const Icon = category.icon;
                    const active = filterCategory === category.id;
                    const catCount = categoryCounts.categories[category.id] ?? notes.filter((n) => n.category === category.id).length;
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
                            <span className="tabular-nums opacity-70">{catCount}</span>
                        </button>
                    );
                })}
            </nav>

            <div
                className="min-h-0 flex-1 overscroll-contain overflow-y-auto bg-zinc-50/70 px-4 py-4 dark:bg-zinc-950/30"
                onScroll={handleFeedScroll}
                ref={feedRef}
            >
                {hasMore ? (
                    <div className="flex justify-center pb-3">
                        <Button
                            className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
                            disabled={isLoadingOlder}
                            onClick={() => void loadOlderNotes()}
                            size="sm"
                            type="button"
                            variant="ghost"
                        >
                            {isLoadingOlder ? (
                                <>
                                    <Loader2 aria-hidden="true" className="mr-1.5 h-3 w-3 motion-safe:animate-spin" />
                                    Carregando mensagens anteriores…
                                </>
                            ) : (
                                'Carregar mensagens anteriores'
                            )}
                        </Button>
                    </div>
                ) : null}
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
                                        data-note-id={note.id}
                                        style={{ contentVisibility: 'auto', containIntrinsicSize: '0 80px' }}
                                    >
                                        {!mine ? (
                                            <Avatar size="sm" className="mt-1 h-7 w-7 shrink-0 rounded-lg shadow-sm">
                                                {note.author_avatar ? (
                                                    <AvatarImage
                                                        alt={authorName}
                                                        className="h-full w-full rounded-lg object-cover"
                                                        src={note.author_avatar}
                                                    />
                                                ) : null}
                                                <AvatarFallback
                                                    className={cn(
                                                        'h-full w-full rounded-lg text-[10px] font-bold text-white',
                                                        getAvatarColor(authorName),
                                                    )}
                                                >
                                                    {authorName.charAt(0).toLocaleUpperCase('pt-BR')}
                                                </AvatarFallback>
                                            </Avatar>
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

                                        {mine ? (
                                            <Avatar size="sm" className="mt-1 h-7 w-7 shrink-0 rounded-lg shadow-sm">
                                                {currentUser?.avatar || note.author_avatar ? (
                                                    <AvatarImage
                                                        alt={authorName}
                                                        className="h-full w-full rounded-lg object-cover"
                                                        src={currentUser?.avatar || note.author_avatar || undefined}
                                                    />
                                                ) : null}
                                                <AvatarFallback
                                                    className={cn(
                                                        'h-full w-full rounded-lg text-[10px] font-bold text-white',
                                                        getAvatarColor(authorName),
                                                    )}
                                                >
                                                    {authorName.charAt(0).toLocaleUpperCase('pt-BR')}
                                                </AvatarFallback>
                                            </Avatar>
                                        ) : null}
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
                                <Avatar size="sm" className="h-7 w-7 shrink-0 rounded-lg">
                                    {user.avatar ? (
                                        <AvatarImage
                                            alt={user.name}
                                            className="h-full w-full rounded-lg object-cover"
                                            src={user.avatar}
                                        />
                                    ) : null}
                                    <AvatarFallback
                                        className={cn(
                                            'h-full w-full rounded-lg text-[10px] font-bold text-white',
                                            getAvatarColor(user.name),
                                        )}
                                    >
                                        {user.name.charAt(0).toLocaleUpperCase('pt-BR')}
                                    </AvatarFallback>
                                </Avatar>
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5 truncate">
                                        <span className="truncate font-semibold">{user.name}</span>
                                        {user.nickname ? (
                                            <span className="rounded bg-muted px-1 py-0.5 text-[9px] text-muted-foreground">@{user.nickname}</span>
                                        ) : null}
                                    </span>
                                    <span className="block truncate text-[10px] text-muted-foreground">{user.email}</span>
                                </span>
                            </button>
                        )) : (
                            <p className="px-2 py-3 text-center text-xs text-muted-foreground">Nenhuma pessoa encontrada.</p>
                        )}
                    </div>
                ) : null}

                <div className="flex items-start gap-2.5">
                    <Avatar size="sm" className="mt-1 h-7 w-7 shrink-0 rounded-lg shadow-sm">
                        {currentUser?.avatar ? (
                            <AvatarImage
                                alt={currentUser.name || 'Você'}
                                className="h-full w-full rounded-lg object-cover"
                                src={currentUser.avatar}
                            />
                        ) : null}
                        <AvatarFallback
                            className={cn(
                                'h-full w-full rounded-lg text-[10px] font-bold text-white',
                                getAvatarColor(currentUser?.name || 'Você'),
                            )}
                        >
                            {(currentUser?.name || 'V').charAt(0).toLocaleUpperCase('pt-BR')}
                        </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1 rounded-xl border border-border bg-background p-2 shadow-sm transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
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
                            placeholder={filterCategory === 'all'
                                ? 'Escreva uma atualização para a equipe…'
                                : `Mensagem em ${CATEGORY_BY_ID.get(filterCategory)?.label ?? 'Geral'}…`}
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
