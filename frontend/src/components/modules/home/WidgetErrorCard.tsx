'use client'

import React from 'react'
import { AlertCircle, Lock, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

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
            className="flex flex-col items-center justify-center p-6 text-center rounded-xl border border-dashed border-rose-500/30 bg-rose-500/5"
        >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 mb-3">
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
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                    disabled={isRetrying}
                    className="gap-1.5 border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                >
                    {isRetrying ? (
                        <Spinner size="xs" variant="current" />
                    ) : (
                        <RefreshCw className="h-3 w-3" />
                    )}
                    Tentar novamente
                </Button>
            )}
        </div>
    )
}
