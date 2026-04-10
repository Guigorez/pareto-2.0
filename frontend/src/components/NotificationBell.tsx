'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Bell, Check, CheckCheck, ExternalLink, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import api from '@/services/api';
import { useRouter } from 'next/navigation';

/* ---- Types ---- */
interface Notification {
    id: number;
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
    entity_type?: string;
    entity_id?: number;
    url?: string;
    is_read: boolean;
    created_at: string;
}

interface NotificationsResponse {
    notifications: Notification[];
    unread_count: number;
}

/* ---- Helpers ---- */
const TYPE_STYLES = {
    info: { dot: 'bg-blue-500', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
    success: { dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    warning: { dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
    error: { dot: 'bg-red-500', badge: 'bg-red-50 text-red-700 border-red-200' },
};

function timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'agora';
    if (mins < 60) return `${mins}min atrás`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h atrás`;
    return `${Math.floor(hrs / 24)}d atrás`;
}

/* ---- Main Component ---- */
export function NotificationBell() {
    const [isOpen, setIsOpen] = useState(false);
    const [data, setData] = useState<NotificationsResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [marking, setMarking] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const router = useRouter();

    const fetchNotifications = async () => {
        try {
            setLoading(true);
            const res = await api.get<NotificationsResponse>('/notifications');
            setData(res.data);
        } catch {
            // silently fail
        } finally {
            setLoading(false);
        }
    };

    // Poll every 30 seconds
    useEffect(() => {
        fetchNotifications();
        const interval = setInterval(fetchNotifications, 30000);
        return () => clearInterval(interval);
    }, []);

    // Close on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const markRead = async (id: number) => {
        await api.patch(`/notifications/${id}/read`);
        setData(prev => prev ? {
            ...prev,
            notifications: prev.notifications.map(n => n.id === id ? { ...n, is_read: true } : n),
            unread_count: Math.max(0, prev.unread_count - 1),
        } : null);
    };

    const markAllRead = async () => {
        setMarking(true);
        await api.delete('/notifications/read-all');
        setData(prev => prev ? {
            notifications: prev.notifications.map(n => ({ ...n, is_read: true })),
            unread_count: 0,
        } : null);
        setMarking(false);
    };

    const handleClick = async (n: Notification) => {
        if (!n.is_read) await markRead(n.id);
        if (n.url) router.push(n.url);
        setIsOpen(false);
    };

    const unread = data?.unread_count ?? 0;
    const notifications = data?.notifications ?? [];

    return (
        <div className="relative" ref={panelRef}>
            {/* Bell Button */}
            <button
                onClick={() => { setIsOpen(v => !v); if (!isOpen) fetchNotifications(); }}
                className={cn(
                    'relative px-3 py-1.5 rounded-lg border border-slate-100 transition-all duration-150',
                    'hover:bg-slate-50 active:bg-slate-100',
                    'text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900',
                    isOpen && 'bg-slate-50 text-slate-900'
                )}
                aria-label="Notificações"
            >
                <div className="flex items-center gap-2">
                    <span>Notificações</span>
                    {unread > 0 && (
                        <span className="min-w-[16px] h-4 px-1 rounded-sm bg-indigo-100 text-indigo-600 text-[9px] font-bold flex items-center justify-center">
                            {unread > 9 ? '9+' : unread}
                        </span>
                    )}
                </div>
            </button>

            {/* Dropdown Panel */}
            {isOpen && (
                <div className={cn(
                    'absolute right-0 top-full mt-2 w-80 z-50',
                    'bg-white rounded-xl shadow-xl border border-slate-100',
                    'animate-in slide-in-from-top-2 fade-in duration-150',
                    'overflow-hidden'
                )}>
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <span className="font-bold text-[10px] uppercase tracking-widest text-slate-400">Notificações</span>
                            {unread > 0 && (
                                <span className="px-1.5 py-0.5 bg-red-100 text-red-600 text-xs rounded-full font-medium">
                                    {unread} nova{unread > 1 ? 's' : ''}
                                </span>
                            )}
                        </div>
                        {unread > 0 && (
                            <button
                                onClick={markAllRead}
                                disabled={marking}
                                className="flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 transition-colors"
                            >
                                {marking ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCheck className="w-3 h-3" />}
                                Marcar todas
                            </button>
                        )}
                    </div>

                    {/* List */}
                    <div className="max-h-80 overflow-y-auto">
                        {loading && notifications.length === 0 ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                            </div>
                        ) : notifications.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 py-10 text-center">
                                <Bell className="w-8 h-8 text-slate-200" />
                                <p className="text-sm text-slate-400">Nenhuma notificação</p>
                            </div>
                        ) : (
                            notifications.map(n => {
                                const style = TYPE_STYLES[n.type] ?? TYPE_STYLES.info;
                                return (
                                    <button
                                        key={n.id}
                                        onClick={() => handleClick(n)}
                                        className={cn(
                                            'w-full text-left px-4 py-3 flex gap-3 transition-colors group',
                                            'hover:bg-slate-50 border-b border-slate-50',
                                            !n.is_read && 'bg-indigo-50/40'
                                        )}
                                    >
                                        {/* Type dot */}
                                        <div className={cn('w-2 h-2 rounded-full mt-1.5 flex-shrink-0', style.dot)} />

                                        <div className="flex-1 min-w-0">
                                            <p className={cn(
                                                'text-sm truncate',
                                                !n.is_read ? 'font-semibold text-slate-800' : 'text-slate-600'
                                            )}>
                                                {n.title}
                                            </p>
                                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                                            <p className="text-[10px] text-slate-400 mt-1">{timeAgo(n.created_at)}</p>
                                        </div>

                                        {n.url && (
                                            <ExternalLink className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 flex-shrink-0 mt-1" />
                                        )}
                                        {!n.is_read && (
                                            <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 flex-shrink-0 mt-1.5" />
                                        )}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
