import React from "react"

import { ModuleLayout } from "@/components/layout/ModuleLayout"

export default function TasksLayout({ children }: { children: React.ReactNode }) {
  return <ModuleLayout>{children}</ModuleLayout>
}
