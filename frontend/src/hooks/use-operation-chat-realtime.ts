'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
    createOperationChatRealtimeSession,
    getOperationChatRealtimeUrl,
    type OperationNote,
} from '@/api/purchase';

export type OperationChatConnectionStatus =
    | 'connecting'
    | 'connected'
    | 'reconnecting'
    | 'offline';

export type OperationChatRealtimeEvent =
    | {
        type: 'message.created' | 'message.updated';
        operation_id: number;
        message: OperationNote;
    }
    | {
        type: 'message.deleted';
        operation_id: number;
        message_id: number;
    };

type ServerEvent = OperationChatRealtimeEvent | {
    type: 'connection.ready' | 'connection.error' | 'presence.updated' | 'pong';
    online_count?: number;
    message?: string;
};

const HEARTBEAT_INTERVAL_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;
const AUTH_TIMEOUT_MS = 8_000;
const MAX_RECONNECT_DELAY_MS = 15_000;

export function useOperationChatRealtime(
    operationId: number,
    onEvent: (event: OperationChatRealtimeEvent) => void,
    onReconnect?: () => void,
) {
    const eventHandlerRef = useRef(onEvent);
    const onReconnectRef = useRef(onReconnect);
    const [status, setStatus] = useState<OperationChatConnectionStatus>('connecting');
    const [onlineCount, setOnlineCount] = useState(0);
    const [reconnectNonce, setReconnectNonce] = useState(0);

    useEffect(() => {
        eventHandlerRef.current = onEvent;
    }, [onEvent]);

    useEffect(() => {
        onReconnectRef.current = onReconnect;
    }, [onReconnect]);

    useEffect(() => {
        if (!operationId) {
            return;
        }

        let disposed = false;
        let connecting = false;
        let reconnectAttempt = 0;
        let socket: WebSocket | null = null;
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
        let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
        let pongTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
        let authTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

        const clearTimers = () => {
            if (heartbeatTimer) clearInterval(heartbeatTimer);
            heartbeatTimer = null;
            if (pongTimeoutTimer) clearTimeout(pongTimeoutTimer);
            pongTimeoutTimer = null;
            if (authTimeoutTimer) clearTimeout(authTimeoutTimer);
            authTimeoutTimer = null;
        };

        const scheduleReconnect = () => {
            if (disposed || reconnectTimer) return;
            clearTimers();
            setOnlineCount(0);

            if (document.visibilityState !== 'visible') {
                setStatus('offline');
                return;
            }

            setStatus('reconnecting');
            const baseDelay = Math.min(
                1_000 * (2 ** reconnectAttempt),
                MAX_RECONNECT_DELAY_MS,
            );
            const delay = baseDelay + Math.round(Math.random() * 400);
            reconnectAttempt += 1;
            reconnectTimer = setTimeout(() => {
                reconnectTimer = null;
                void connect();
            }, delay);
        };

        const connect = async () => {
            if (
                disposed
                || connecting
                || socket?.readyState === WebSocket.OPEN
                || socket?.readyState === WebSocket.CONNECTING
            ) return;

            connecting = true;
            setStatus(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

            try {
                const session = await createOperationChatRealtimeSession(operationId);
                if (disposed) return;

                socket = new WebSocket(getOperationChatRealtimeUrl(operationId));

                // Auth timeout
                authTimeoutTimer = setTimeout(() => {
                    if (socket && socket.readyState !== WebSocket.CLOSED) {
                        socket.close(4408, 'Authentication timed out');
                    }
                }, AUTH_TIMEOUT_MS);

                socket.addEventListener('open', () => {
                    socket?.send(JSON.stringify({
                        type: 'authenticate',
                        ticket: session.ticket,
                    }));
                });

                socket.addEventListener('message', (event) => {
                    let payload: ServerEvent;
                    try {
                        payload = JSON.parse(String(event.data)) as ServerEvent;
                    } catch {
                        return;
                    }

                    if (payload.type === 'pong') {
                        if (pongTimeoutTimer) {
                            clearTimeout(pongTimeoutTimer);
                            pongTimeoutTimer = null;
                        }
                        return;
                    }

                    if (payload.type === 'connection.ready') {
                        if (authTimeoutTimer) {
                            clearTimeout(authTimeoutTimer);
                            authTimeoutTimer = null;
                        }
                        const wasReconnecting = reconnectAttempt > 0;
                        reconnectAttempt = 0;
                        setStatus('connected');
                        setOnlineCount(payload.online_count ?? 1);
                        clearTimers();

                        // Notify onReconnect if this was a recovery
                        if (wasReconnecting) {
                            onReconnectRef.current?.();
                        }

                        heartbeatTimer = setInterval(() => {
                            if (socket?.readyState === WebSocket.OPEN) {
                                socket.send(JSON.stringify({ type: 'ping' }));
                                if (pongTimeoutTimer) clearTimeout(pongTimeoutTimer);
                                pongTimeoutTimer = setTimeout(() => {
                                    // Pong not received within timeout - kill dead connection
                                    socket?.close(4408, 'Heartbeat pong timeout');
                                }, PONG_TIMEOUT_MS);
                            }
                        }, HEARTBEAT_INTERVAL_MS);
                        return;
                    }

                    if (payload.type === 'presence.updated') {
                        setOnlineCount(payload.online_count ?? 0);
                        return;
                    }

                    if (payload.type === 'connection.error') {
                        setStatus('offline');
                        return;
                    }

                    if (
                        payload.type === 'message.created'
                        || payload.type === 'message.updated'
                        || payload.type === 'message.deleted'
                    ) {
                        eventHandlerRef.current(payload);
                    }
                });

                socket.addEventListener('error', () => {
                    socket?.close();
                });

                socket.addEventListener('close', (event) => {
                    socket = null;
                    connecting = false;
                    clearTimers();
                    if (event.code === 4401 || event.code === 4403 || event.code === 1000) {
                        setStatus('offline');
                        return;
                    }
                    scheduleReconnect();
                });
            } catch {
                connecting = false;
                clearTimers();
                scheduleReconnect();
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                if (!socket || socket.readyState === WebSocket.CLOSED) {
                    if (reconnectTimer) clearTimeout(reconnectTimer);
                    reconnectTimer = null;
                    void connect();
                } else if (socket.readyState === WebSocket.OPEN) {
                    // Connection is alive, just verify with ping without forcing full refetch
                    socket.send(JSON.stringify({ type: 'ping' }));
                }
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        void connect();

        return () => {
            disposed = true;
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (reconnectTimer) clearTimeout(reconnectTimer);
            clearTimers();
            socket?.close(1000, 'Component unmounted');
        };
    }, [operationId, reconnectNonce]);

    const reconnect = useCallback(() => {
        setReconnectNonce((current) => current + 1);
    }, []);

    return { status, onlineCount, reconnect };
}
