"use client"

import { motion, useReducedMotion } from "framer-motion"
import type { ReactNode } from "react"

interface ModuleLayoutProps {
  children: ReactNode
}

const MODULE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

/**
 * Shared visual frame for every operational module.
 *
 * Spacing belongs to the application shell, not to individual routes. Keep
 * this contract intentionally single-purpose so new pages cannot silently
 * opt out of the standard gutters.
 */
export function ModuleLayout({ children }: ModuleLayoutProps) {
  const prefersReducedMotion = useReducedMotion()

  return (
    <motion.div
      data-slot="module-layout"
      initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.38, ease: MODULE_EASE }
      }
      className="w-full overflow-x-clip px-0 py-4 md:px-4 md:py-6 space-y-5 md:space-y-8"
    >
      {children}
    </motion.div>
  )
}
