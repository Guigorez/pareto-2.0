"use client"

import React from "react"
import { ModuleLayout } from "@/components/layout/ModuleLayout"

/**
 * Movimento compartilhado pelas páginas de Operações.
 *
 * A curva cubic-bezier(0.22, 1, 0.36, 1) é aplicada apenas quando o usuário
 * não pediu movimento reduzido. As animações usam `backwards` (e não
 * `forwards`) para que o elemento volte ao estilo base ao terminar, sem
 * deixar `transform`/`filter` residuais criando containing blocks.
 */
const OPERATIONS_MOTION_CSS = `
@media (prefers-reduced-motion: no-preference) {
  :root {
    --ops-ease: cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes opsPageEnter {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes opsSurfaceEnter {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes opsLoadingSweep {
    0% {
      transform: translateX(-120%);
    }
    100% {
      transform: translateX(360%);
    }
  }

  .ops-page-enter {
    animation: opsPageEnter 460ms var(--ops-ease) backwards;
  }

  /* Entrada escalonada do cabeçalho e do corpo das páginas .page */
  .ops-stagger-page > :first-child > header {
    animation: opsSurfaceEnter 460ms var(--ops-ease) backwards;
  }

  .ops-stagger-page > :first-child > header + * {
    animation: opsSurfaceEnter 520ms var(--ops-ease) 90ms backwards;
  }

  .ops-stagger-page > :first-child:not(:has(> header)) {
    animation: opsPageEnter 460ms var(--ops-ease) backwards;
  }

  /* Micro-interações táteis em controles dentro das páginas de Operações */
  :is(.ops-page-enter, .ops-stagger-page)
    :where(button, a[href], [role="button"], [role="tab"], label:has(> input[type="checkbox"])) {
    -webkit-tap-highlight-color: transparent;
    transition-property: color, background-color, border-color, box-shadow, opacity, transform, filter;
    transition-duration: 180ms;
    transition-timing-function: var(--ops-ease);
  }

  :is(.ops-page-enter, .ops-stagger-page)
    :where(button:not(:disabled), a[href], [role="button"]):active {
    transform: scale(0.972);
    transition-duration: 110ms;
  }

  .ops-loading-bar {
    animation: opsLoadingSweep 1.3s var(--ops-ease) infinite;
  }
}
`

export default function OperationsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ModuleLayout>{children}</ModuleLayout>
      <style>{OPERATIONS_MOTION_CSS}</style>
    </>
  )
}
