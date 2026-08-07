"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { CalendarDays, Columns3 } from "lucide-react"

import { cn } from "@/lib/utils"

const TABS = [
  { label: "Kanban", href: "/vendas/assistencia", icon: Columns3, enabled: true },
  { label: "Calendário", href: "/vendas/assistencia/calendario", icon: CalendarDays, enabled: false },
]

export default function AssistenciaLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-[calc(100dvh-3rem)] overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#090909]">
      <nav aria-label="Visualizações da assistência" className="flex h-11 items-end gap-5 border-b border-slate-200 px-5 dark:border-white/[0.08]">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = pathname === tab.href
          const className = cn(
            "relative flex h-11 items-center gap-2 border-b-2 px-0.5 text-sm font-medium transition-colors",
            active
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400",
            tab.enabled ? "hover:text-slate-700 dark:hover:text-slate-200" : "cursor-not-allowed opacity-55",
          )

          return tab.enabled ? (
            <Link key={tab.href} href={tab.href} className={className} aria-current={active ? "page" : undefined}>
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Link>
          ) : (
            <span key={tab.href} className={className} aria-disabled="true" title="Próxima etapa">
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </span>
          )
        })}
      </nav>
      {children}
    </div>
  )
}
