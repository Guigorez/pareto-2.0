'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, RotateCcw, Home, ChevronDown, Copy, Check } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

/**
 * Global Error Boundary — Pareto 2.0 Design System
 * Exibe tela de erro com alta densidade, suporte a temas Claro/Escuro/Sépia
 * e recuperação amigável de sessão com detalhes técnicos para debug.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [showDetails, setShowDetails] = useState(false)

  useEffect(() => {
    console.error("[Error Boundary Caught]:", error)
  }, [error])

  const copyErrorDetails = () => {
    const errorText = `${error?.name || 'Error'}: ${error?.message || 'Unknown error'}\nDigest: ${error?.digest || 'N/A'}\nStack:\n${error?.stack || 'No stack trace available'}`
    navigator.clipboard.writeText(errorText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-[70vh] w-full flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 sm:p-8 shadow-2xs text-center flex flex-col items-center">
        
        {/* Status Icon */}
        <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4 shrink-0 shadow-2xs">
          <AlertTriangle className="w-5 h-5" />
        </div>

        {/* Title */}
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground font-display">
          Ops! Algo inesperado aconteceu.
        </h2>

        {/* Description */}
        <p className="text-xs text-muted-foreground mt-1.5 max-w-md leading-relaxed">
          Encontramos uma instabilidade temporária ao carregar esta seção. A equipe de engenharia foi notificada automaticamente.
        </p>

        {/* Error Digest (if available) */}
        {error?.digest && (
          <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted/40 border border-border text-[11px] font-mono text-muted-foreground">
            <span>Código de referência:</span>
            <span className="font-semibold text-foreground">{error.digest}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 w-full sm:w-auto">
          <Button
            onClick={() => reset()}
            className="h-9 px-4 text-xs font-semibold bg-foreground text-background hover:bg-foreground/90 rounded-lg shadow-2xs flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tentar Novamente</span>
          </Button>

          <Button
            asChild
            variant="outline"
            className="h-9 px-4 text-xs font-medium text-muted-foreground hover:text-foreground bg-card hover:bg-muted border border-border rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <Link href="/home" className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5" />
              <span>Ir para o Início</span>
            </Link>
          </Button>
        </div>

        {/* Technical Details Accordion */}
        {error?.message && (
          <div className="mt-6 w-full pt-4 border-t border-border/80 text-left">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="flex items-center justify-between w-full text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1"
            >
              <span>Detalhes técnicos do erro</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showDetails ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showDetails && (
              <div className="mt-2 relative rounded-lg border border-border bg-muted/30 p-3 text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-48 custom-scrollbar">
                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-border/60">
                  <span className="font-semibold text-rose-600 dark:text-rose-400 truncate">
                    {error.name || 'Error'}: {error.message}
                  </span>
                  <button
                    type="button"
                    onClick={copyErrorDetails}
                    className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-border bg-card hover:bg-muted text-foreground transition-colors cursor-pointer shrink-0 ml-2"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="text-[10px] leading-relaxed whitespace-pre-wrap break-words">
                  {error.stack || error.message}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
