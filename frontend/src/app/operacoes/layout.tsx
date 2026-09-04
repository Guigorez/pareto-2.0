"use client"

import React from "react"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

export default function OperationsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isFluidPage = pathname === "/operacoes/assistencia" || pathname.startsWith("/operacoes/planejamento")

  return (
    <div className={cn(
      "min-h-dvh overflow-x-hidden pb-[env(safe-area-inset-bottom)]",
      isFluidPage ? "w-full" : "w-full px-2 py-4 md:px-4 md:py-6 space-y-8",
    )}>
      {children}
    </div>
  )
}
