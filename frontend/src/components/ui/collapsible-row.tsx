"use client"

import { TableCell, TableRow } from "@/components/ui/table"
import * as React from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

/** Curva orgânica do GoalDial: arranque rápido e assentamento suave. */
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const DEFAULT_DURATION = 0.32
const OFFSET_Y = -4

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
  duration = DEFAULT_DURATION,
}: CollapsibleRowProps) {
  const shouldReduceMotion = useReducedMotion()
  const [isMounted, setIsMounted] = React.useState(isExpanded)
  const [hasMounted, setHasMounted] = React.useState(false)

  React.useEffect(() => {
    setHasMounted(true)
  }, [])

  React.useEffect(() => {
    if (isExpanded) {
      setIsMounted(true)
    }
  }, [isExpanded])

  if (!isMounted && !isExpanded) {
    return null
  }

  // Na primeira pintura (linha já expandida ao carregar) não animamos;
  // aberturas seguintes partem de height 0 para não "estalar".
  const skipInitialAnimation = shouldReduceMotion || !hasMounted

  return (
    <TableRow
      className={cn("m-0 border-0 p-0", className)}
      style={{ margin: 0, padding: 0, border: 0 }}
    >
      <TableCell
        colSpan={colSpan}
        className="m-0 border-0 p-0"
        style={{ margin: 0, padding: 0, border: 0 }}
      >
        <AnimatePresence onExitComplete={() => setIsMounted(false)}>
          {isExpanded && (
            <motion.div
              initial={
                skipInitialAnimation
                  ? false
                  : { height: 0, opacity: 0, y: OFFSET_Y }
              }
              animate={{
                height: "auto",
                opacity: 1,
                y: 0,
                transition: shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      height: { duration, ease: EASE },
                      opacity: {
                        duration: duration * 0.75,
                        delay: duration * 0.1,
                        ease: "easeOut",
                      },
                      y: { duration: duration * 0.9, ease: EASE },
                    },
              }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0, height: 0, y: 0, transition: { duration: 0 } }
                  : {
                      height: 0,
                      opacity: 0,
                      y: OFFSET_Y,
                      transition: {
                        height: { duration: duration * 0.85, ease: EASE },
                        opacity: {
                          duration: duration * 0.55,
                          ease: "easeIn",
                        },
                        y: { duration: duration * 0.6, ease: "easeIn" },
                      },
                    }
              }
              className="origin-top overflow-hidden will-change-[height,opacity,transform]"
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
