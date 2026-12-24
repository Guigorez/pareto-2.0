import React from "react"

import { ModuleLayout } from "@/components/layout/ModuleLayout"
import { AuroraPageTransition } from "@/components/aurora/AuroraMotion"

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModuleLayout>
      <AuroraPageTransition className="min-w-0 w-full">{children}</AuroraPageTransition>
    </ModuleLayout>
  )
}
