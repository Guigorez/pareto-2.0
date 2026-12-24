"use client";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type Transition,
  type Variants,
} from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Curva de easing compartilhada por todo o movimento do Aurora.
 * Espelha a saída suave do GoalDial: cubic-bezier(0.22, 1, 0.36, 1).
 */
export const AURORA_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Spring orgânico reutilizável para painéis, cartões e indicadores. */
export const AURORA_SPRING: Transition = {
  type: "spring",
  stiffness: 280,
  damping: 30,
  mass: 0.9,
};

const DURATION = {
  fast: 0.18,
  base: 0.32,
  slow: 0.52,
} as const;

const STAGGER_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: DURATION.base, ease: AURORA_EASE },
  },
};

/**
 * Entrada padrão de páginas e painéis: leve deslocamento vertical, escala
 * sutil e blur curto. Quando o usuário pede menos movimento, só o fade
 * permanece.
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
      initial={
        reduced
          ? { opacity: 0, y: 0, scale: 1, filter: "blur(0px)" }
          : { opacity: 0, y: 12, scale: 0.985, filter: "blur(4px)" }
      }
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      exit={
        reduced
          ? { opacity: 0, y: 0, scale: 1 }
          : { opacity: 0, y: -6, scale: 0.99, filter: "blur(2px)" }
      }
      transition={{
        duration: reduced ? 0 : DURATION.base,
        ease: AURORA_EASE,
        delay: reduced ? 0 : delay,
      }}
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
          : { height: "auto", opacity: 1, marginTop: 0, marginBottom: 0 }
      }
      transition={
        reduced
          ? { duration: 0 }
          : { duration: DURATION.slow, ease: AURORA_EASE }
      }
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
            transition={{ duration: reduced ? 0 : DURATION.fast, ease: AURORA_EASE }}
            onClick={onClose}
            className="absolute inset-0"
            style={{ background: "color-mix(in srgb, var(--aurora-edge, #191725) 45%, transparent)" }}
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            initial={{ x: reduced ? 0 : offset, opacity: reduced ? 0 : 1, scale: reduced ? 1 : 0.985 }}
            animate={{ x: 0, opacity: 1, scale: 1 }}
            exit={{
              x: reduced ? 0 : offset,
              opacity: 0,
              scale: reduced ? 1 : 0.985,
              transition: reduced
                ? { duration: 0 }
                : { duration: DURATION.fast, ease: AURORA_EASE },
            }}
            transition={reduced ? { duration: 0 } : AURORA_SPRING}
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

/**
 * Lista com entrada escalonada. Filhos devem ser `AuroraStaggerItem`.
 */
export function AuroraStaggerList({
  children,
  className,
  delay = 0,
  stagger = 0.06,
  as = "div",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
  as?: "div" | "ul" | "ol" | "section";
} & Omit<HTMLMotionProps<"div">, "children">) {
  const reduced = useReducedMotion();
  const MotionTag = motion[as] as typeof motion.div;
  const variants: Variants = reduced
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0 } },
      }
    : {
        hidden: {},
        visible: {
          transition: { staggerChildren: stagger, delayChildren: delay },
        },
      };
  return (
    <MotionTag
      initial="hidden"
      animate="visible"
      variants={variants}
      className={className}
      {...rest}
    >
      {children}
    </MotionTag>
  );
}

/**
 * Item individual da `AuroraStaggerList`, com fade + subida suave.
 */
export function AuroraStaggerItem({
  children,
  className,
  as = "div",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "li" | "article" | "section";
} & Omit<HTMLMotionProps<"div">, "children">) {
  const reduced = useReducedMotion();
  const MotionTag = motion[as] as typeof motion.div;
  const variants: Variants = reduced
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0 } },
      }
    : STAGGER_ITEM_VARIANTS;
  return (
    <MotionTag variants={variants} className={className} {...rest}>
      {children}
    </MotionTag>
  );
}

/**
 * Entrada com fade + escala sutil para modais, popovers e blocos destacados.
 */
export function AuroraFadeScale({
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
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
      transition={
        reduced
          ? { duration: 0 }
          : {
              duration: DURATION.base,
              ease: AURORA_EASE,
              delay,
            }
      }
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Cartão interativo com feedback tátil de hover/press usando spring.
 */
export function AuroraInteractiveCard({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
} & Omit<HTMLMotionProps<"div">, "children">) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      whileHover={reduced ? undefined : { y: -2, scale: 1.012 }}
      whileTap={reduced ? undefined : { scale: 0.988 }}
      transition={reduced ? { duration: 0 } : AURORA_SPRING}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
