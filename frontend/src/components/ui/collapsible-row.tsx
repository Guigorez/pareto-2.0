"use client"

import { TableCell, TableRow } from "@/components/ui/table"
import * as React from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export interface CollapsibleRowProps {
  isExpanded: boolean
  colSpan: number
  children: React.ReactNode
  className?: string
  tdClassName?: string
  contentClassName?: string
  duration?: number
}

export function CollapsibleRow({
  isExpanded,
  colSpan,
  children,
  className,
  tdClassName,
  contentClassName,
  duration = 0.22,
}: CollapsibleRowProps) {
  const shouldReduceMotion = useReducedMotion()
  const [isMounted, setIsMounted] = React.useState(isExpanded)

  React.useEffect(() => {
    if (isExpanded) {
      setIsMounted(true)
    }
  }, [isExpanded])

  if (!isMounted && !isExpanded) {
    return null
  }

  return (
    <TableRow className={cn("border-0 p-0 m-0", className)}>
      <TableCell colSpan={colSpan} className="p-0 border-0 m-0">
        <AnimatePresence
          initial={false}
          onExitComplete={() => setIsMounted(false)}
        >
          {isExpanded && (
            <motion.div
              initial={
                shouldReduceMotion
                  ? { opacity: 1, height: "auto" }
                  : { height: 0, opacity: 0 }
              }
              animate={{
                height: "auto",
                opacity: 1,
                transition: shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      height: { duration, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: duration * 0.8, delay: 0.04 },
                    },
              }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0, height: 0 }
                  : {
                      height: 0,
                      opacity: 0,
                      transition: {
                        height: { duration: duration * 0.85, ease: [0.16, 1, 0.3, 1] },
                        opacity: { duration: duration * 0.6 },
                      },
                    }
              }
              className="overflow-hidden"
            >
              <div className={cn("w-full", tdClassName, contentClassName)}>
                {children}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </TableCell>
    </TableRow>
  )
}
