"use client";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
} from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Curva de easing compartilhada por todo o movimento do Aurora. */
export const AURORA_EASE: [number, number, number, number] = [0.22, 0.61, 0.36, 1];

const DURATION = {
  fast: 0.18,
  base: 0.32,
  slow: 0.46,
} as const;

/**
 * Entrada padrão de páginas e painéis: um leve deslocamento vertical com
 * fade. Quando o usuário pede menos movimento, só o fade permanece.
 */
export function AuroraPageTransition({
  children,
  className,
  delay = 0,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
} & Omit<HTMLMotionProps<"div">, "children">) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: reduced ? 0 : 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduced ? 0 : -6 }}
      transition={{ duration: reduced ? 0 : DURATION.base, ease: AURORA_EASE, delay: reduced ? 0 : delay }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Invólucro de banners ilustrados. Recolhe suavemente quando a Mesa de
 * Planilhas abre (`collapsed`), liberando a área de trabalho sem saltos.
 */
export function AuroraBannerShell({
  children,
  collapsed = false,
  className,
  contentClassName,
}: {
  children: ReactNode;
  collapsed?: boolean;
  className?: string;
  contentClassName?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.section
      initial={false}
      animate={
        collapsed
          ? { height: 0, opacity: 0, marginTop: 0, marginBottom: 0 }
          : { height: "auto", opacity: 1 }
      }
      transition={{ duration: reduced ? 0 : DURATION.slow, ease: AURORA_EASE }}
      style={{ overflow: "hidden" }}
      aria-hidden={collapsed || undefined}
      inert={collapsed}
      data-aurora-banner-shell={collapsed ? "collapsed" : "expanded"}
      className={cn("relative w-full", className)}
    >
      <div className={cn("h-full w-full", contentClassName)}>{children}</div>
    </motion.section>
  );
}

/**
 * Gaveta lateral (direita por padrão) com fundo esmaecido. Fecha com Esc ou
 * clique fora. O foco visual continua no conteúdo durante a animação.
 */
export function AuroraDrawer({
  open,
  onClose,
  children,
  side = "right",
  className,
  labelledBy,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  side?: "left" | "right";
  className?: string;
  labelledBy?: string;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open || !onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const offset = side === "right" ? 32 : -32;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex" role="presentation">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : DURATION.fast }}
            onClick={onClose}
            className="absolute inset-0"
            style={{ background: "color-mix(in srgb, var(--aurora-edge, #191725) 45%, transparent)" }}
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            initial={{ x: reduced ? 0 : offset, opacity: reduced ? 0 : 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: reduced ? 0 : offset, opacity: 0 }}
            transition={{ duration: reduced ? 0 : DURATION.base, ease: AURORA_EASE }}
            className={cn(
              "relative z-10 flex h-full w-[min(440px,92vw)] flex-col overflow-y-auto border shadow-2xl",
              side === "right" ? "ml-auto" : "mr-auto",
              className,
            )}
            style={{
              background: "var(--aurora-canvas)",
              color: "var(--aurora-ink)",
              borderColor: "var(--aurora-line)",
            }}
          >
            {children}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
