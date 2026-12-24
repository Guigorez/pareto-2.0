'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import {
    AtSign,
    Check,
    Clock3,
    Copy,
    Loader2,
    MessageSquare,
    Pencil,
    RefreshCw,
    Send,
    Trash2,
    WifiOff,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

import {
    createOperationNote,
    deleteOperationNote,
    getMentionableUsers,
    getOperationNotesWithMeta,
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
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from '@/components/ui/badge';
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

const EDIT_WINDOW_SECONDS = 120;
const MESSAGE_LIMIT = 4000;
const AVATAR_COLORS = [
    'bg-zinc-800 text-white',
    'bg-blue-600 text-white',
    'bg-emerald-600 text-white',
    'bg-indigo-700 text-white',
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
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id,
    );
}

function upsertNote(notes: OperationNote[], incoming: OperationNote): OperationNote[] {
    const next = [...notes];
    const index = next.findIndex((item) => (
        item.id === incoming.id
        || (incoming.client_id && item.client_id && incoming.client_id === item.client_id)
    ));

    if (index >= 0) {
        next[index] = { ...next[index], ...incoming };
    } else {
        next.push(incoming);
    }
    return sortNotes(next);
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
            const existingTime = new Date(existing.edited_at || existing.created_at).getTime();
            const incomingTime = new Date(inc.edited_at || inc.created_at).getTime();
            if (incomingTime >= existingTime) {
                map.set(inc.id, inc);
            }
        }
    }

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

    for (const exp of explicitMentions) {
        if (remaining.includes(exp.token) || (exp.email && remaining.includes(exp.email))) {
            matchedIds.add(exp.id);
            remaining = remaining.split(exp.token).join(' ');
        }
    }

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

function MessageContent({ content }: { content: string }) {
    const parts = content.split(/(@[\p{L}\p{N}._-]+(?:\s+[\p{L}\p{N}._-]+)?)/gu);

    return (
        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
            {parts.map((part, index) => (
                part.startsWith('@') ? (
                    <span
                        className="rounded bg-indigo-500/10 px-1 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300"
                        key={`${part}-${index}`}
                    >
                        {part}
                    </span>
                ) : part
            ))}
        </p>
    );
}

export function OperationNotesSidebar({ operationId, className }: OperationNotesSidebarProps) {
    const { currentUser } = useUserContext();
    const { user: clerkUser } = useUser();
    const [notes, setNotes] = useState<OperationNote[]>([]);
    const [users, setUsers] = useState<UserItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [inputValue, setInputValue] = useState('');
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
        return activeContextTokenRef.current;
    }, []);

    const inputRef = useRef<HTMLTextAreaElement>(null);
    const editInputRef = useRef<HTMLTextAreaElement>(null);
    const feedRef = useRef<HTMLDivElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const stickToBottomRef = useRef(true);

    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        const feed = feedRef.current;
        if (!feed) return;
        const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        requestAnimationFrame(() => {
            feed.scrollTo({
                top: feed.scrollHeight,
                behavior: reducedMotion ? 'auto' : behavior,
            });
        });
    }, []);

    const handleRealtimeEvent = useCallback((event: OperationChatRealtimeEvent) => {
        if (event.operation_id !== operationId) return;
        if (event.type === 'message.deleted') {
            deletedNoteIdsRef.current.add(event.message_id);
            setNotes((current) => current.filter((note) => note.id !== event.message_id));
            return;
        }

        if (deletedNoteIdsRef.current.has(event.message.id)) return;

        setNotes((current) => upsertNote(current, event.message));
        if (event.type === 'message.created' && stickToBottomRef.current) {
            scrollToBottom();
        }
    }, [operationId, scrollToBottom]);

    const loadNotes = useCallback(async (silent = false) => {
        const token = activeContextTokenRef.current;
        if (!silent) setLoading(true);
        try {
            const result = await getOperationNotesWithMeta(operationId, {
                limit: 50,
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
                console.error('Error loading operation notes', error);
                toast.error('Não foi possível carregar as notas. Tente novamente.');
            }
        } finally {
            if (activeContextTokenRef.current === token && !silent) setLoading(false);
        }
    }, [operationId, scrollToBottom]);

    const handleReconnect = useCallback(async () => {
        const token = activeContextTokenRef.current;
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

            const minLoadedId = notes.length > 0 ? notes[0].id : undefined;
            let allFetched: OperationNote[] = [];
            let currentSinceId = minLoadedId;
            let hasMorePages = true;

            while (hasMorePages) {
                const result = await getOperationNotesWithMeta(operationId, {
                    limit: 100,
                    since_id: currentSinceId,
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

            setLoading(false);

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
    }, [operationId, notes, scrollToBottom]);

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
        } finally {
            if (activeContextTokenRef.current === token) setIsLoadingOlder(false);
        }
    }, [getContextToken, hasMore, isLoadingOlder, oldestId, operationId]);

    const loadUsers = useCallback(async () => {
        try {
            const data = await getMentionableUsers();
            setUsers(data);
        } catch (err) {
            console.error('Failed to load mentionable users', err);
        }
    }, []);

    useEffect(() => {
        contextSeqRef.current += 1;
        const token = `${mountEpochRef.current}-${operationId}-${contextSeqRef.current}`;
        activeContextTokenRef.current = token;

        deletedNoteIdsRef.current = new Set();
        pendingAttemptRef.current = null;
        setNotes([]);
        setHasMore(false);
        setOldestId(null);
        setLoading(true);

        const draft = draftsByOperationRef.current.get(operationId);
        setInputValue(draft?.text ?? '');
        selectedMentionsRef.current = draft?.mentions ?? [];
        setMentionSearch(null);
        setMentionCursor(null);
        setEditingNoteId(null);
        setEditContent('');

        void loadNotes();
        void loadUsers();
    }, [operationId, loadNotes, loadUsers]);

    useEffect(() => {
        if (!editingNoteId) return;
        const target = notes.find((note) => note.id === editingNoteId);
        if (!target) return;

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
                editContent.trim(),
                JSON.stringify(editMentionedIds),
                'geral',
            );
            if (activeContextTokenRef.current !== token) return;
            setNotes((current) => upsertNote(current, updated));
            setEditingNoteId(null);
            setEditContent('');
            toast.success('Mensagem atualizada com sucesso.');
        } catch (error: unknown) {
            if (activeContextTokenRef.current !== token) return;
            const detail = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(detail || 'Erro ao salvar alteração. O prazo de 2 minutos pode ter expirado.');
        } finally {
            if (activeContextTokenRef.current === token) setIsUpdating(false);
        }
    };

    const copyMessage = async (note: OperationNote) => {
        try {
            await navigator.clipboard.writeText(note.content);
            setCopiedNoteId(note.id);
            setTimeout(() => setCopiedNoteId((current) => (current === note.id ? null : current)), 1500);
            toast.success('Mensagem copiada para a área de transferência.');
        } catch {
            toast.error('Não foi possível copiar a mensagem.');
        }
    };

    const confirmDelete = async () => {
        if (!noteToDelete || isDeleting) return;
        const targetId = noteToDelete;
        const token = getContextToken();
        setIsDeleting(true);
        try {
            deletedNoteIdsRef.current.add(targetId);
            setNotes((current) => current.filter((note) => note.id !== targetId));
            await deleteOperationNote(operationId, targetId);
            if (activeContextTokenRef.current !== token) return;
            setIsDeleteDialogOpen(false);
            setNoteToDelete(null);
            toast.success('Mensagem excluída.');
        } catch {
            if (activeContextTokenRef.current !== token) return;
            deletedNoteIdsRef.current.delete(targetId);
            void loadNotes(true);
            toast.error('Erro ao excluir mensagem.');
        } finally {
            if (activeContextTokenRef.current === token) setIsDeleting(false);
        }
    };

    const submitMessage = async (event?: React.FormEvent) => {
        if (event) event.preventDefault();
        const content = inputValue.trim();
        if (!content || isSubmitting) return;

        const token = getContextToken();
        const mentionedIds = resolveMentionedUserIds(content, users, selectedMentionsRef.current);
        const resolvedClientId = (typeof crypto !== 'undefined' && crypto.randomUUID)
            ? crypto.randomUUID()
            : `client-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

        const authorDisplayName = currentUser?.name || clerkUser?.fullName || clerkUser?.firstName || 'Você';
        const optimisticNote: OperationNote = {
            id: -Date.now(),
            operation_id: operationId,
            author_id: currentUser?.db_id || currentUser?.id || clerkUser?.id || 'me',
            author_name: authorDisplayName,
            author_avatar: currentUser?.avatar || clerkUser?.imageUrl || null,
            content,
            category: 'geral',
            mentions: JSON.stringify(mentionedIds),
            created_at: new Date().toISOString(),
            edited_at: null,
            client_id: resolvedClientId,
        };

        const currentDraft = draftsByOperationRef.current.get(operationId) || {
            version: 0,
            text: '',
            category: 'geral',
            mentions: [],
        };
        const currentAttemptVersion = currentDraft.version;

        pendingAttemptRef.current = {
            clientId: resolvedClientId,
            operationId,
            attemptVersion: currentAttemptVersion,
            content,
            category: 'geral',
            mentions: mentionedIds,
        };

        setIsSubmitting(true);
        setNotes((current) => upsertNote(current, optimisticNote));
        setInputValue('');
        selectedMentionsRef.current = [];
        setMentionSearch(null);
        setMentionCursor(null);
        scrollToBottom();

        try {
            const saved = await createOperationNote(
                operationId,
                content,
                JSON.stringify(mentionedIds),
                'geral',
                resolvedClientId,
            );

            if (activeContextTokenRef.current !== token) return;

            setNotes((current) => {
                const withoutOptimistic = current.filter(
                    (item) => item.client_id !== resolvedClientId && item.id !== optimisticNote.id,
                );
                return upsertNote(withoutOptimistic, saved);
            });

            draftsByOperationRef.current.delete(operationId);
            pendingAttemptRef.current = null;
        } catch (err: unknown) {
            if (activeContextTokenRef.current !== token) return;

            const isDuplicate = (err as { response?: { status?: number } })?.response?.status === 409;
            if (isDuplicate) {
                void loadNotes(true);
                draftsByOperationRef.current.delete(operationId);
                pendingAttemptRef.current = null;
                return;
            }

            console.error('Failed to send operation note', err);
            setNotes((current) => current.filter(
                (item) => item.client_id !== resolvedClientId && item.id !== optimisticNote.id,
            ));

            const attempt = pendingAttemptRef.current;
            const activeDraft = draftsByOperationRef.current.get(operationId);
            if (attempt && attempt.clientId === resolvedClientId && (!activeDraft || activeDraft.version === attempt.attemptVersion)) {
                setInputValue(attempt.content);
            }

            const errorDetail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(errorDetail || 'Não foi possível enviar a mensagem. O texto foi restaurado.');
        } finally {
            if (activeContextTokenRef.current === token) {
                setIsSubmitting(false);
                requestAnimationFrame(() => inputRef.current?.focus());
            }
        }
    };

    const handleInputChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = event.target.value;
        const cursorPosition = event.target.selectionStart;
        setInputValue(value);

        const currentDraft = draftsByOperationRef.current.get(operationId) || {
            version: 0,
            text: '',
            category: 'geral',
            mentions: [],
        };
        currentDraft.version += 1;
        currentDraft.text = value;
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

        selectedMentionsRef.current = [
            ...selectedMentionsRef.current.filter((m) => m.token !== token && m.id !== user.id),
            { id: user.id, name: user.name, email: user.email, token },
        ];

        setInputValue(nextValue);

        const currentDraft = draftsByOperationRef.current.get(operationId) || {
            version: 0,
            text: '',
            category: 'geral',
            mentions: [],
        };
        currentDraft.version += 1;
        currentDraft.text = nextValue;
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

    return (
        <section className={cn(
            "flex h-full min-h-[420px] sm:min-h-[560px] w-full flex-col overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground shadow-xs font-sans motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none",
            className
        )}>
            {/* Header: V2 Linear Editorial Clean */}
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono tabular-nums text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                        #{operationId}
                    </span>
                    <h2 className="truncate text-xs font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                        Histórico & Notas
                    </h2>
                    <span className="text-zinc-300 dark:text-zinc-700 text-xs hidden sm:inline">•</span>
                    <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', connectionCopy.dotClassName)} />
                        <span>{connectionCopy.label}</span>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    {status !== 'connected' ? (
                        <BareButton
                            aria-label="Tentar reconectar"
                            className="inline-flex h-6 w-6 touch-manipulation items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 motion-safe:active:scale-90 motion-reduce:transform-none"
                            onClick={() => {
                                reconnect();
                                void loadNotes();
                            }}
                            title="Reconectar"
                            type="button"
                        >
                            {status === 'offline' ? (
                                <WifiOff className="h-3 w-3" />
                            ) : (
                                <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                            )}
                        </BareButton>
                    ) : null}
                    <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
                        {notes.length}
                    </Badge>
                </div>
            </header>

            {/* V2 Linear Editorial Feed with Vertical Guide Thread */}
            <div
                className="relative min-h-0 flex-1 overscroll-contain overflow-y-auto px-4 py-4 before:absolute before:left-7 before:top-4 before:bottom-4 before:w-px before:bg-zinc-200/70 dark:before:bg-zinc-800/70 bg-white dark:bg-[#131316] scroll-smooth motion-reduce:scroll-auto"
                onScroll={handleFeedScroll}
                ref={feedRef}
            >
                {hasMore ? (
                    <div className="flex justify-center pb-3">
                        <Button
                            className="h-6 text-[10px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                            disabled={isLoadingOlder}
                            onClick={() => void loadOlderNotes()}
                            size="sm"
                            type="button"
                            variant="ghost"
                        >
                            {isLoadingOlder ? (
                                <>
                                    <Loader2 className="mr-1.5 h-3 w-3 animate-spin motion-reduce:animate-none" />
                                    Carregando notas anteriores…
                                </>
                            ) : (
                                'Carregar notas anteriores'
                            )}
                        </Button>
                    </div>
                ) : null}

                {loading ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 motion-safe:animate-enter-smooth motion-reduce:animate-none">
                        <Loader2 className="h-5 w-5 animate-spin text-zinc-500 dark:text-zinc-400 motion-reduce:animate-none" />
                        <span className="text-xs font-medium">Carregando notas da operação…</span>
                    </div>
                ) : notes.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center motion-safe:animate-enter-smooth motion-reduce:animate-none">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900">
                            <MessageSquare className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
                        </div>
                        <h3 className="mt-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Nenhuma nota registrada
                        </h3>
                        <p className="mt-1 max-w-64 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            Registre alinhamentos, atualizações de carga e decisões para manter o time sincronizado.
                        </p>
                    </div>
                ) : (
                    <ol aria-label="Notas da operação" className="space-y-4" role="log">
                        {notes.map((note, index) => {
                            const mine = isCurrentUser(note);
                            const authorName = note.author_name || 'Usuário';
                            const dateLabel = getDateLabel(note.created_at);
                            const previousDateLabel = index > 0
                                ? getDateLabel(notes[index - 1].created_at)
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
                                        <li aria-label={dateLabel} className="relative z-10 flex items-center justify-center py-2">
                                            <Badge variant="secondary" size="sm">
                                                {dateLabel}
                                            </Badge>
                                        </li>
                                    ) : null}

                                    <li
                                        className="group relative z-10 flex items-start gap-3 pl-1 motion-safe:animate-enter-smooth motion-reduce:animate-none"
                                        data-note-id={note.id}
                                    >
                                        {/* Avatar on vertical thread */}
                                        <Avatar className="mt-0.5 h-6 w-6 shrink-0 ring-2 ring-background shadow-2xs">
                                            {note.author_avatar ? (
                                                <AvatarImage
                                                    alt={authorName}
                                                    className="h-full w-full object-cover"
                                                    src={note.author_avatar}
                                                />
                                            ) : null}
                                            <AvatarFallback
                                                className={cn(
                                                    'h-full w-full text-[10px] font-semibold text-white',
                                                    getAvatarColor(authorName),
                                                )}
                                            >
                                                {authorName.charAt(0).toLocaleUpperCase('pt-BR')}
                                            </AvatarFallback>
                                        </Avatar>

                                        {/* Comment Body */}
                                        <div className="flex-1 min-w-0">
                                            {editing ? (
                                                <div className="card-surface-elevated w-full space-y-2 rounded-xl border border-primary/50 bg-card p-2.5 shadow-xs origin-top motion-safe:animate-enter-smooth motion-reduce:animate-none">
                                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                                        <span className="inline-flex items-center gap-1 font-semibold text-primary">
                                                            <Pencil className="h-3 w-3" />
                                                            Editando nota
                                                        </span>
                                                        <Badge variant="warning" size="xs" className="tabular-nums">
                                                            <Clock3 className="h-2.5 w-2.5" />
                                                            {Math.floor(editRemainingSeconds / 60)}:{String(editRemainingSeconds % 60).padStart(2, '0')}
                                                        </Badge>
                                                    </div>
                                                    <Textarea
                                                        aria-label="Editar mensagem"
                                                        className="min-h-16 resize-none text-xs transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                                                        maxLength={MESSAGE_LIMIT}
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
                                                    <div className="flex items-center justify-between gap-2 pt-1">
                                                        <span className="text-[10px] text-muted-foreground">Esc cancela · Enter salva</span>
                                                        <div className="flex gap-1">
                                                            <Button
                                                                className="h-6 px-2 text-[10px] transition-[transform,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.96] motion-reduce:transform-none"
                                                                onClick={() => setEditingNoteId(null)}
                                                                size="sm"
                                                                type="button"
                                                                variant="ghost"
                                                            >
                                                                Cancelar
                                                            </Button>
                                                            <Button
                                                                className="h-6 px-2 text-[10px] transition-[transform,background-color,color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.96] motion-reduce:transform-none"
                                                                disabled={isUpdating || !editContent.trim()}
                                                                onClick={() => void saveEdit()}
                                                                size="sm"
                                                                type="button"
                                                            >
                                                                {isUpdating ? <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" /> : <Check className="h-3 w-3" />}
                                                                Salvar
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="rounded-lg p-1.5 -ml-1.5 hover:bg-muted/30 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                                    <div className="flex items-center gap-1.5 mb-0.5">
                                                        <span className="text-xs font-semibold text-foreground tracking-tight">
                                                            {mine ? 'Você' : authorName}
                                                        </span>
                                                        <span className="text-[10px] text-muted-foreground/80 font-mono ml-auto">
                                                            {TIME_FORMATTER.format(new Date(note.created_at))}
                                                            {note.edited_at ? <span className="ml-1 opacity-70">(editada)</span> : null}
                                                        </span>
                                                    </div>

                                                    <MessageContent content={note.content} />

                                                    {/* Hover Action Bar */}
                                                    <div className="mt-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                                        {canEdit && (
                                                            <BareButton
                                                                aria-label="Editar nota"
                                                                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-90 motion-reduce:transform-none"
                                                                onClick={() => startEditing(note)}
                                                                title="Editar"
                                                                type="button"
                                                            >
                                                                <Pencil className="h-2.5 w-2.5" />
                                                            </BareButton>
                                                        )}
                                                        <BareButton
                                                            aria-label="Copiar nota"
                                                            className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-90 motion-reduce:transform-none"
                                                            onClick={() => void copyMessage(note)}
                                                            title="Copiar"
                                                            type="button"
                                                        >
                                                            {copiedNoteId === note.id ? (
                                                                <Check className="h-2.5 w-2.5 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="h-2.5 w-2.5" />
                                                            )}
                                                        </BareButton>
                                                        {mine && (
                                                            <BareButton
                                                                aria-label="Excluir nota"
                                                                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-90 motion-reduce:transform-none"
                                                                onClick={() => {
                                                                    setNoteToDelete(note.id);
                                                                    setIsDeleteDialogOpen(true);
                                                                }}
                                                                title="Excluir"
                                                                type="button"
                                                            >
                                                                <Trash2 className="h-2.5 w-2.5" />
                                                            </BareButton>
                                                        )}
                                                    </div>
                                                </div>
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

            {/* V2 Editorial Composer */}
            <form className="relative shrink-0 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/40 dark:bg-zinc-900/20 p-3" onSubmit={submitMessage}>
                {mentionSearch !== null ? (
                    <div
                        aria-label="Pessoas que podem ser mencionadas"
                        className="absolute bottom-full left-3 z-40 mb-2 max-h-48 w-64 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-popover p-1 text-popover-foreground shadow-lg origin-bottom-left motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none"
                        role="listbox"
                    >
                        <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            <span>Mencionar</span>
                            <BareButton
                                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-muted transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-90 motion-reduce:transform-none"
                                onClick={() => setMentionSearch(null)}
                                type="button"
                            >
                                <X className="h-3 w-3" />
                            </BareButton>
                        </div>
                        {filteredUsers.length > 0 ? filteredUsers.map((user) => (
                            <BareButton
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-muted transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer motion-safe:active:scale-[0.99] motion-reduce:transform-none"
                                key={user.id}
                                onClick={() => selectMention(user)}
                                type="button"
                            >
                                <Avatar className="h-5 w-5 shrink-0 rounded-full">
                                    {user.avatar ? <AvatarImage alt={user.name} src={user.avatar} /> : null}
                                    <AvatarFallback className="text-[9px] font-semibold">
                                        {user.name.charAt(0).toUpperCase()}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-medium text-foreground">{user.name}</span>
                                    <span className="block truncate text-[10px] text-muted-foreground">{user.email}</span>
                                </div>
                            </BareButton>
                        )) : (
                            <p className="p-2 text-center text-xs text-muted-foreground">Ninguém encontrado.</p>
                        )}
                    </div>
                ) : null}

                <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2 focus-within:border-zinc-400 dark:focus-within:border-zinc-600 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none shadow-2xs">
                    <Textarea
                        aria-label="Nota para a equipe"
                        autoComplete="off"
                        className="min-h-10 max-h-24 resize-none border-0 bg-transparent px-1 pt-0.5 text-xs shadow-none focus-visible:ring-0 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                        maxLength={MESSAGE_LIMIT}
                        onChange={handleInputChange}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                                event.preventDefault();
                                void submitMessage();
                            }
                        }}
                        placeholder="Deixe uma nota sobre a operação... (Ctrl+Enter envia)"
                        ref={inputRef}
                        rows={2}
                        value={inputValue}
                    />

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-200/60 dark:border-zinc-800/60 px-0.5">
                        <BareButton
                            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer motion-safe:active:scale-95 motion-reduce:transform-none"
                            onClick={openMentions}
                            type="button"
                        >
                            <AtSign className="h-3 w-3" />
                            <span>Mencionar</span>
                        </BareButton>

                        <Button
                            size="sm"
                            className="group h-7 px-3 text-xs gap-1.5 font-medium transition-[transform,background-color,color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none"
                            disabled={isSubmitting || !inputValue.trim()}
                            type="submit"
                        >
                            {isSubmitting ? (
                                <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                            ) : (
                                <Send className="h-3 w-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-reduce:transform-none" />
                            )}
                            <span>Comentar</span>
                        </Button>
                    </div>
                </div>
            </form>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-sm duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-sm font-semibold tracking-tight">Excluir Nota</AlertDialogTitle>
                        <AlertDialogDescription className="text-xs">
                            Esta nota será excluída permanentemente do diário da operação.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="h-8 text-xs transition-[transform,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none" disabled={isDeleting}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            className="h-8 text-xs bg-rose-600 text-white hover:bg-rose-700 transition-[transform,background-color,color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none"
                            disabled={isDeleting}
                            onClick={() => void confirmDelete()}
                        >
                            {isDeleting ? 'Excluindo…' : 'Excluir nota'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </section>
    );
}
