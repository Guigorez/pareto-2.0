'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, RotateCcw, Home, ChevronDown, Copy, Check } from 'lucide-react'
import Link from 'next/link'
import { BareButton, Button } from "@/components/ui/button"

/**
 * Global Error Boundary — Pareto 2.0 Design System
 * Exibe tela de erro com alta densidade, suporte a temas Claro/Escuro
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
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    console.error("[Error Boundary Caught]:", error)
  }, [error])

  useEffect(() => () => {
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
  }, [])

  const copyErrorDetails = async () => {
    const errorText = `${error?.name || 'Error'}: ${error?.message || 'Unknown error'}\nDigest: ${error?.digest || 'N/A'}\nStack:\n${error?.stack || 'No stack trace available'}`
    if (!navigator.clipboard?.writeText) return
    try {
      await navigator.clipboard.writeText(errorText)
      setCopied(true)
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      copyTimeoutRef.current = setTimeout(() => setCopied(false), 2000)
    } catch (copyError) {
      console.error("Failed to copy error details", copyError)
    }
  }

  return (
    <div className="min-h-[70vh] w-full flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="card-surface-elevated w-full max-w-lg rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-6 sm:p-8 text-center flex flex-col items-center">
        
        {/* Status Icon */}
        <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4 shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>

        {/* Title */}
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground">
          Ops! Algo inesperado aconteceu.
        </h2>

        {/* Description */}
        <p className="text-sm text-muted-foreground mt-1.5 max-w-md leading-relaxed">
          Encontramos uma instabilidade temporária ao carregar esta seção. A equipe de engenharia foi notificada automaticamente.
        </p>

        {/* Error Digest (if available) */}
        {error?.digest && (
          <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-mono text-muted-foreground">
            <span>Código de referência:</span>
            <span className="font-semibold text-foreground">{error.digest}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 w-full sm:w-auto">
          <Button
            size="sm"
            variant="default"
            onClick={() => reset()}
            className="gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tentar Novamente</span>
          </Button>

          <Button
            asChild
            size="sm"
            variant="outline"
          >
            <Link href="/home" className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5" />
              <span>Ir para o Início</span>
            </Link>
          </Button>
        </div>

        {/* Technical Details Accordion */}
        {error?.message && (
          <div className="mt-6 w-full pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 text-left">
            <BareButton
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
            </BareButton>

            {showDetails && (
              <div className="mt-2 relative rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-48 custom-scrollbar">
                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-zinc-200/60 dark:border-zinc-800/60">
                  <span className="font-semibold text-rose-600 dark:text-rose-400 truncate">
                    {error.name || 'Error'}: {error.message}
                  </span>
                  <BareButton
                    type="button"
                    onClick={() => { void copyErrorDetails() }}
                    className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-foreground transition-colors cursor-pointer shrink-0 ml-2"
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
                  </BareButton>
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
