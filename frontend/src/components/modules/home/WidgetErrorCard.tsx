'use client'

import React from 'react'
import { AlertCircle, Lock, RefreshCw } from 'lucide-react'

interface WidgetErrorCardProps {
    error: unknown
    widgetTitle?: string
    onRetry?: () => void
    isRetrying?: boolean
}

function getHttpStatus(error: unknown): number | undefined {
    if (error && typeof error === 'object' && 'response' in error) {
        const res = (error as { response?: { status?: number } }).response
        return res?.status
    }
    return undefined
}

export function WidgetErrorCard({
    error,
    widgetTitle = 'este widget',
    onRetry,
    isRetrying = false,
}: WidgetErrorCardProps) {
    const status = getHttpStatus(error)
    const isForbidden = status === 403

    return (
        <div
            data-testid="widget-error-boundary"
            role="alert"
            className="flex flex-col items-center justify-center p-6 text-center rounded-lg border border-dashed border-rose-200 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/20"
        >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 mb-3">
                {isForbidden ? <Lock className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            </div>

            <h4 className="text-xs font-semibold text-foreground">
                {isForbidden
                    ? 'Acesso Restrito'
                    : 'Falha ao sincronizar dados'}
            </h4>

            <p className="text-[11px] text-muted-foreground max-w-xs mt-1 mb-4">
                {isForbidden
                    ? `Sua conta não possui permissão para consultar os indicadores de ${widgetTitle}.`
                    : 'Não foi possível carregar as informações mais recentes deste card no momento.'}
            </p>

            {!isForbidden && onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    disabled={isRetrying}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100/60 dark:hover:bg-rose-900/40 transition-colors disabled:opacity-50 cursor-pointer"
                >
                    <RefreshCw className={`h-3 w-3 ${isRetrying ? 'animate-spin' : ''}`} />
                    Tentar novamente
                </button>
            )}
        </div>
    )
}
