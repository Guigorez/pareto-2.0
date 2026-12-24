'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, RotateCcw, Home, ChevronDown, Copy, Check } from 'lucide-react'
import Link from 'next/link'
import { BareButton, Button } from "@/components/ui/button"

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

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
  const reduceMotion = useReducedMotion() ?? false

  const cardVariants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 16, scale: reduceMotion ? 1 : 0.985 },
    show: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: reduceMotion ? 0 : 0.44,
        ease: EASE,
        staggerChildren: reduceMotion ? 0 : 0.055,
        delayChildren: reduceMotion ? 0 : 0.04,
      },
    },
  }

  const itemVariants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 8 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: reduceMotion ? 0 : 0.36, ease: EASE },
    },
  }

  const pressTransition = { duration: reduceMotion ? 0 : 0.18, ease: EASE }
  const hoverMotion = reduceMotion ? undefined : { y: -1 }
  const tapMotion = reduceMotion ? undefined : { scale: 0.96 }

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
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.2, ease: EASE }}
      className="min-h-[70vh] w-full flex items-center justify-center p-4 sm:p-6"
    >
      <motion.div
        variants={cardVariants}
        initial="hidden"
        animate="show"
        className="card-surface-elevated w-full max-w-lg rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-6 sm:p-8 text-center flex flex-col items-center"
      >
        {/* Status Icon */}
        <motion.div
          variants={itemVariants}
          className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4 shrink-0"
        >
          <AlertTriangle className="w-5 h-5" />
        </motion.div>

        {/* Title */}
        <motion.h2
          variants={itemVariants}
          className="text-base sm:text-lg font-semibold tracking-tight text-foreground"
        >
          Ops! Algo inesperado aconteceu.
        </motion.h2>

        {/* Description */}
        <motion.p
          variants={itemVariants}
          className="text-sm text-muted-foreground mt-1.5 max-w-md leading-relaxed"
        >
          Encontramos uma instabilidade temporária ao carregar esta seção. A equipe de engenharia foi notificada automaticamente.
        </motion.p>

        {/* Error Digest (if available) */}
        {error?.digest && (
          <motion.div
            variants={itemVariants}
            className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-mono text-muted-foreground"
          >
            <span>Código de referência:</span>
            <span className="font-semibold text-foreground">{error.digest}</span>
          </motion.div>
        )}

        {/* Action Buttons */}
        <motion.div
          variants={itemVariants}
          className="mt-6 flex flex-wrap items-center justify-center gap-2.5 w-full sm:w-auto"
        >
          <motion.div
            className="inline-flex"
            whileHover={hoverMotion}
            whileTap={tapMotion}
            transition={pressTransition}
          >
            <Button
              size="sm"
              variant="default"
              onClick={() => reset()}
              className="gap-2 group/retry active:shadow-none"
            >
              <RotateCcw className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/retry:-rotate-45 group-active/retry:-rotate-90 motion-reduce:transform-none" />
              <span>Tentar Novamente</span>
            </Button>
          </motion.div>

          <motion.div
            className="inline-flex"
            whileHover={hoverMotion}
            whileTap={tapMotion}
            transition={pressTransition}
          >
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
          </motion.div>
        </motion.div>

        {/* Technical Details Accordion */}
        {error?.message && (
          <motion.div
            variants={itemVariants}
            className="mt-6 w-full pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 text-left"
          >
            <BareButton
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
              className="flex items-center justify-between w-full text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1"
            >
              <span>Detalhes técnicos do erro</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none ${
                  showDetails ? 'rotate-180' : ''
                }`}
              />
            </BareButton>

            <AnimatePresence initial={false}>
              {showDetails && (
                <motion.div
                  key="error-details"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.3, ease: EASE }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 relative rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-48 custom-scrollbar">
                    <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-zinc-200/60 dark:border-zinc-800/60">
                      <span className="font-semibold text-rose-600 dark:text-rose-400 truncate">
                        {error.name || 'Error'}: {error.message}
                      </span>
                      <motion.div
                        className="inline-flex shrink-0 ml-2"
                        whileTap={tapMotion}
                        transition={pressTransition}
                      >
                        <BareButton
                          type="button"
                          onClick={() => { void copyErrorDetails() }}
                          className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-foreground transition-colors cursor-pointer"
                        >
                          <AnimatePresence mode="wait" initial={false}>
                            {copied ? (
                              <motion.span
                                key="copied"
                                initial={{ opacity: 0, y: reduceMotion ? 0 : 3 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: reduceMotion ? 0 : -3 }}
                                transition={{ duration: reduceMotion ? 0 : 0.16, ease: EASE }}
                                className="flex items-center gap-1"
                              >
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>Copiado</span>
                              </motion.span>
                            ) : (
                              <motion.span
                                key="copy"
                                initial={{ opacity: 0, y: reduceMotion ? 0 : 3 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: reduceMotion ? 0 : -3 }}
                                transition={{ duration: reduceMotion ? 0 : 0.16, ease: EASE }}
                                className="flex items-center gap-1"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copiar</span>
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </BareButton>
                      </motion.div>
                    </div>
                    <pre className="text-[10px] leading-relaxed whitespace-pre-wrap break-words">
                      {error.stack || error.message}
                    </pre>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  )
}
