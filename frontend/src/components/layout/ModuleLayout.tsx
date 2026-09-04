import type { ReactNode } from "react"

interface ModuleLayoutProps {
  children: ReactNode
}

/**
 * Shared visual frame for every operational module.
 *
 * Spacing belongs to the application shell, not to individual routes. Keep
 * this contract intentionally single-purpose so new pages cannot silently
 * opt out of the standard gutters.
 */
export function ModuleLayout({ children }: ModuleLayoutProps) {
  return (
    <div
      data-slot="module-layout"
      className="min-h-dvh w-full overflow-x-hidden pb-[env(safe-area-inset-bottom)] px-2 py-4 md:px-4 md:py-6 space-y-8"
    >
      {children}
    </div>
  )
}
