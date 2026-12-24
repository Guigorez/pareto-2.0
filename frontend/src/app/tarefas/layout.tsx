"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"
import { AnimatePresence } from "framer-motion"

import { AuroraPageTransition } from "@/components/aurora/AuroraMotion"
import { ModuleLayout } from "@/components/layout/ModuleLayout"

export default function TasksLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const routeKey = pathname ?? "tarefas"

  return (
    <ModuleLayout>
      <AnimatePresence mode="wait">
        <AuroraPageTransition key={routeKey} className="min-h-0 w-full">
          {children}
        </AuroraPageTransition>
      </AnimatePresence>
    </ModuleLayout>
  )
}
