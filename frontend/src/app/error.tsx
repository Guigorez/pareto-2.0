'use client'

import { useEffect } from 'react'
import { AlertCircle, RefreshCcw } from 'lucide-react'

/**
 * Global Error Boundary for the Beta version.
 * Prevents the application from white-screening on uncaught React errors.
 * Renders a friendly fallback UI instead.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // When Sentry React SDK is installed, it is typically automatically wired up,
    // but you can also manually capture exceptions here if needed.
    console.error("[Error Boundary Caught]:", error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] w-full p-8 bg-slate-50 dark:bg-slate-900 rounded-xl border border-red-100 dark:border-red-900/30">
      <div className="w-16 h-16 bg-red-100 dark:bg-red-900/50 rounded-full flex items-center justify-center mb-6">
        <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
      </div>
      
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
        Ops! Algo deu errado.
      </h2>
      <p className="text-slate-500 dark:text-slate-400 text-center max-w-md mb-8">
        Encontramos um problema ao carregar esta seção no Beta. A equipe técnica foi notificada automaticamente.
      </p>
      
      <button
        onClick={() => reset()}
        className="flex items-center gap-2 px-6 py-3 bg-slate-900 hover:bg-slate-800 dark:bg-primary dark:hover:bg-primary/90 text-white rounded-lg font-medium transition-colors"
      >
        <RefreshCcw className="w-4 h-4" />
        Tentar Novamente
      </button>
    </div>
  )
}
