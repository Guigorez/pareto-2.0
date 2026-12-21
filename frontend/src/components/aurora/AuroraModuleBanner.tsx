"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { AuroraBannerVariant } from "./AuroraBanners";
import { AuroraBannerShell } from "./AuroraMotion";
import { useOptionalSpreadsheetWorkbench } from "./SpreadsheetWorkbenchContext";
import styles from "./AuroraModuleBanner.module.css";

export interface AuroraModuleBannerProps {
  /** Cena ilustrada (porto, vendas, financeiro…) usada ao fundo. */
  variant: AuroraBannerVariant | "metas" | "trabalho";
  collapsed?: boolean;
  /** Use quando a faixa contém o título principal da página. */
  primary?: boolean;
  /** Título curto do módulo. */
  title: string;
  /** Uma linha de contexto: período, escopo ou contagem real da tela. */
  subtitle?: ReactNode;
  /** Etiqueta curta ao lado do título (ex.: status, versão, contagem). */
  badge?: ReactNode;
  /** Linha de contexto acima do título. */
  eyebrow?: ReactNode;
  /** Ações contextuais do módulo, alinhadas à direita. */
  actions?: ReactNode;
  className?: string;
  titleClassName?: string;
  /** Ancora o `aria-labelledby`; gerado automaticamente quando omitido. */
  id?: string;
}

/**
 * Faixa compacta de módulo com a paisagem Aurora ao fundo.
 *
 * - Respeita a Mesa de Planilhas: recolhe junto com o banner quando
 *   `bannerCollapsed` está ativo e o provider existe.
 * - Funciona fora do provider (devolve o banner expandido).
 * - Altura enxuta (~120–132px) para valorizar a tela sem empurrar as tabelas.
 * - Contraste garantido por um gradiente próprio nos temas claro e escuro.
 */
export function AuroraModuleBanner({
  variant,
  collapsed: collapsedOverride,
  primary = false,
  title,
  subtitle,
  badge,
  eyebrow,
  actions,
  className,
  titleClassName,
  id,
}: AuroraModuleBannerProps) {
  const workbench = useOptionalSpreadsheetWorkbench();
  const collapsed = collapsedOverride ?? workbench?.bannerCollapsed ?? false;
  const Heading = primary ? "h1" : "h2";
  const scene = `/aurora/paisagens/${variant}`;
  const autoId = useId();
  const slug = autoId.replace(/[^a-zA-Z0-9_-]/g, "");
  const titleId = id ? `${id}-title` : `aurora-module-banner-${slug || "title"}`;

  return (
    <>
      {primary && collapsed && <h1 className="sr-only">{title}</h1>}
      <AuroraBannerShell collapsed={collapsed} className={cn("w-full", className)}>
        <section
          aria-labelledby={titleId}
          data-aurora-module-banner={variant}
          className={cn(
            styles.banner,
            "isolate w-full overflow-hidden rounded-2xl border border-[var(--aurora-line)]",
          )}
        >
          <div className={styles.bleed} aria-hidden="true">
            <div style={{ backgroundImage: `url(${scene}-claro.svg)` }} />
            <div style={{ backgroundImage: `url(${scene}-escuro.svg)` }} />
          </div>
          <div className={styles.scrim} aria-hidden="true" />

          <div className={styles.body}>
            <div className={styles.copy}>
              {eyebrow ? (
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] opacity-80">
                  {eyebrow}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Heading id={titleId} className={cn(styles.title, titleClassName)}>
                  {title}
                </Heading>
                {badge ? <span className={styles.chip}>{badge}</span> : null}
              </div>

              {subtitle ? (
                <p
                  className={cn(
                    "mt-1 line-clamp-2 max-w-[74ch] text-[11px] leading-[1.45] sm:text-xs",
                    styles.subtitle,
                  )}
                >
                  {subtitle}
                </p>
              ) : null}
            </div>

            {actions ? <div className={styles.actions}>{actions}</div> : null}
          </div>
        </section>
      </AuroraBannerShell>
    </>
  );
}
