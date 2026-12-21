"use client";

import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import styles from "./AuroraWorkBanner.module.css";

export type AuroraWorkBannerScene =
  | "inicio"
  | "trabalho"
  | "kanban"
  | "calendario"
  | "entrada";

export type AuroraWorkBannerLayout = "home" | "workspace";

export interface AuroraWorkBannerAvatar {
  name: string;
  src?: string | null;
  initials?: string;
  color?: string;
}

export interface AuroraWorkBannerChannel {
  label: string;
  avatars?: AuroraWorkBannerAvatar[];
  active?: boolean;
  onClick?: () => void;
  title?: string;
}

export interface AuroraWorkBannerProps {
  /** Exported prototype SVG scene from `/aurora/paisagens/{scene}-{claro|escuro}.svg`. */
  scene: AuroraWorkBannerScene;
  /** `"home"` renders the taller sunrise hero; `"workspace"` renders the compact work header. */
  layout?: AuroraWorkBannerLayout;
  /** Renders an `<h1>` when true (default), or `<h2>` when false. */
  primary?: boolean;
  /** Date / eyebrow line shown above the greeting in `home` layout. */
  eyebrow?: ReactNode;
  /** Optional custom icon for the eyebrow; defaults to a sunrise sun icon in `home` layout. */
  eyebrowIcon?: ReactNode;
  /** Serif display heading. Accepts rich JSX such as `<>Bom dia, <em>Matheus.</em></>`. */
  title: ReactNode;
  /** Optional secondary line under the title. */
  subtitle?: ReactNode;
  /** Optional pill badge next to the title. */
  badge?: ReactNode;
  /** Primary CTA slot in `home` layout (e.g., dark pill `▶ Iniciar foco`). */
  primaryAction?: ReactNode;
  /** Inline avatar stack + channel pill (`# geral`, `# comercial`) in `workspace` layout. */
  channel?: AuroraWorkBannerChannel;
  /** Custom slot overriding the structured `channel` pill if needed. */
  channelSlot?: ReactNode;
  /** Bottom action bar row in `workspace` layout (filter dropdowns, `+ Nova tarefa`, etc.). */
  tools?: ReactNode;
  /** Alias for `tools` in `workspace` layout, or secondary actions in `home` layout. */
  actions?: ReactNode;
  className?: string;
  titleClassName?: string;
  id?: string;
}

function DefaultSunIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function ChannelMessageIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function PlayTriangleIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="6 3 20 12 6 21 6 3" />
    </svg>
  );
}

function getInitials(name: string, explicit?: string): string {
  if (explicit) return explicit;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_FALLBACK_COLORS = [
  "#7753d9",
  "#c66b5d",
  "#2f8c7a",
  "#528cce",
  "#b46b94",
];

/**
 * Full-bleed hero banner shared across the 5 Aurora Work screens
 * (Início, Meu dia, Kanban, Calendário, Caixa de entrada).
 *
 * Sets `data-aurora-full-bleed="true"` on the root element so `globals.css`
 * removes outer `<main>` padding automatically.
 */
export function AuroraWorkBanner({
  scene,
  layout = scene === "inicio" ? "home" : "workspace",
  primary = true,
  eyebrow,
  eyebrowIcon,
  title,
  subtitle,
  badge,
  primaryAction,
  channel,
  channelSlot,
  tools,
  actions,
  className,
  titleClassName,
  id,
}: AuroraWorkBannerProps) {
  const Heading = primary ? "h1" : "h2";
  const autoId = useId();
  const slug = autoId.replace(/[^a-zA-Z0-9_-]/g, "");
  const titleId = id ? `${id}-title` : `aurora-work-banner-${slug || "title"}`;
  const sceneBase = `/aurora/paisagens/${scene}`;
  const isHome = layout === "home";
  const channelTitle = channel
    ? channel.title ?? `Conversar em #${channel.label.replace(/^#\s*/, "")}`
    : undefined;
  const workspaceTools = tools ?? actions;

  return (
    <header
      id={id}
      aria-labelledby={titleId}
      data-aurora-full-bleed="true"
      data-aurora-work-banner={layout}
      data-aurora-work-scene={scene}
      className={cn(
        styles.root,
        isHome ? styles.layoutHome : styles.layoutWorkspace,
        className,
      )}
    >
      <div
        className={cn(
          styles.bleed,
          isHome ? styles.bleedHome : styles.bleedWorkspace,
        )}
        aria-hidden="true"
      >
        <div
          className={styles.bleedLayer}
          style={{ backgroundImage: `url(${sceneBase}-claro.svg)` }}
        />
        <div
          className={cn(styles.bleedLayer, styles.bleedNight)}
          style={{ backgroundImage: `url(${sceneBase}-escuro.svg)` }}
        />
      </div>
      <div
        className={cn(
          styles.scrim,
          isHome ? styles.scrimHome : styles.scrimWorkspace,
        )}
        aria-hidden="true"
      />

      {isHome ? (
        <div className={styles.homeContent}>
          <div className={styles.homeCopy}>
            {eyebrow ? (
              <p className={styles.eyebrow}>
                <span className={styles.eyebrowIcon}>
                  {eyebrowIcon ?? <DefaultSunIcon />}
                </span>
                <span>{eyebrow}</span>
              </p>
            ) : null}

            <Heading id={titleId} className={cn(styles.homeTitle, titleClassName)}>
              {title}
            </Heading>

            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}

            {primaryAction || actions ? (
              <div className={styles.homeActions}>
                {primaryAction}
                {actions}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className={styles.workspaceContent}>
          <div>
            <div className={styles.workspaceTopRow}>
              <Heading
                id={titleId}
                className={cn(styles.workspaceTitle, titleClassName)}
              >
                {title}
              </Heading>

              {badge ? <span className={styles.badge}>{badge}</span> : null}

              {channelSlot ? (
                <>
                  <span className={styles.divider} aria-hidden="true" />
                  {channelSlot}
                </>
              ) : channel ? (
                <>
                  <span className={styles.divider} aria-hidden="true" />
                  <button
                    type="button"
                    onClick={channel.onClick}
                    aria-label={channelTitle}
                    title={channelTitle}
                    className={cn(
                      styles.channelButton,
                      channel.active && styles.channelButtonActive,
                    )}
                  >
                    {channel.avatars && channel.avatars.length > 0 ? (
                      <span className={styles.avatarStack} aria-hidden="true">
                        {channel.avatars.slice(0, 3).map((person, index) => (
                          <span
                            key={`${person.name}-${index}`}
                            className={styles.avatar}
                            title={person.name}
                            style={{
                              backgroundColor: person.color ?? AVATAR_FALLBACK_COLORS[index],
                            }}
                          >
                            {getInitials(person.name, person.initials)}
                            {person.src?.trim() ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={person.src}
                                src={person.src}
                                alt=""
                                onError={(event) => { event.currentTarget.style.display = "none" }}
                              />
                            ) : null}
                          </span>
                        ))}
                      </span>
                    ) : null}
                    <span className={styles.channelLabel}>
                      <ChannelMessageIcon />
                      <span>{channel.label}</span>
                    </span>
                  </button>
                </>
              ) : null}
            </div>

            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>

          {workspaceTools ? (
            <div className={styles.toolsRow}>{workspaceTools}</div>
          ) : null}
        </div>
      )}
    </header>
  );
}

export interface AuroraWorkBannerButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/**
 * Frosted glass toolbar button matching `.coast-button` in the prototype
 * (for filter dropdowns, `+ Nova tarefa`, and workspace banner actions).
 */
export function AuroraWorkBannerButton({
  active = false,
  className,
  type = "button",
  ...props
}: AuroraWorkBannerButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        styles.coastButton,
        active && styles.coastButtonActive,
        className,
      )}
      {...props}
    />
  );
}

export interface AuroraWorkFocusButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shows the play triangle icon before children (default true). */
  showPlayIcon?: boolean;
}

/**
 * High-contrast dark/warm pill CTA matching `.focus-button` in the prototype
 * (`▶ Iniciar foco`) for the `home` banner layout.
 */
export function AuroraWorkFocusButton({
  showPlayIcon = true,
  className,
  children,
  type = "button",
  ...props
}: AuroraWorkFocusButtonProps) {
  return (
    <button
      type={type}
      className={cn(styles.focusPillButton, className)}
      {...props}
    >
      {showPlayIcon ? <PlayTriangleIcon /> : null}
      <span>{children}</span>
    </button>
  );
}
