"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronRight, Hash, MessagesSquare, Moon, Search, Sun, X } from "lucide-react";
import { useTheme } from "next-themes";
import { buildTarefasHref } from "@/app/tarefas/tarefas-url";
import { AuroraBrand } from "@/components/aurora/AuroraBrand";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { isMobileSectionActive, mobileWorkspaceLinks } from "@/config/mobile-navigation";
import {
  NAVIGATION_GROUPS, filterBetaNavigation, isNavigationHrefActive,
  toMobileNavigation, type NavigationItem,
} from "@/config/navigation";
import { PERMISSIONS } from "@/config/permissions";
import { useUserContext } from "@/context/UserContext";
import { useAuroraWorkspace } from "@/features/aurora-work/use-aurora-work";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useRBAC } from "@/hooks/useRBAC";
import { useSidebar } from "@/providers/SidebarProvider";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import styles from "./mobile-shell.module.css";

const navigation = process.env.NEXT_PUBLIC_BETA_MODE === "true" ? filterBetaNavigation(NAVIGATION_GROUPS) : NAVIGATION_GROUPS;
const groups = toMobileNavigation(navigation);
const workLinks = mobileWorkspaceLinks(navigation);
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function Conversations({ close, filter }: { close: () => void; filter: string }) {
  const { channels, isLoading } = useAuroraWorkspace();
  const params = useSearchParams();
  const pathname = usePathname();
  const visible = channels.filter(channel => normalize(channel.name).includes(filter));
  return (
    <>
      {(["channel", "dm"] as const).map(kind => {
        const rooms = visible.filter(room => room.kind === kind);
        if (!rooms.length) return null;
        return (
          <section key={kind}>
            <h3 className={styles.groupLabel}>{kind === "channel" ? "Canais" : "Mensagens diretas"}</h3>
            {rooms.map(room => {
              const slug = room.slug || room.id;
              const current = pathname === "/tarefas" && params.get("tab") === "colaboracao" && params.get("canal") === slug;
              return (
                <Link key={room.id} href={buildTarefasHref({ tab: "colaboracao", canal: slug })}
                  className={styles.menuLink} aria-current={current ? "page" : undefined} onClick={close}>
                  {kind === "channel" ? <Hash size={18} /> : <span className={styles.initial}>{room.name.charAt(0)}</span>}
                  <span>{room.name}</span>
                  {room.unreadCount > 0 && <b className={styles.count}>{room.unreadCount}</b>}
                </Link>
              );
            })}
          </section>
        );
      })}
      {!visible.length && <p role="status" className={styles.empty}>
        {isLoading ? "Carregando conversas…" : filter ? "Nenhuma conversa encontrada." : "Nenhuma conversa disponível."}
      </p>}
      <Link className={styles.menuLink} href={buildTarefasHref({ tab: "colaboracao" })} onClick={close}>
        <MessagesSquare size={18} />Abrir colaboração<ChevronRight size={16} />
      </Link>
    </>
  );
}

function MobileMenu({ close }: { close: () => void }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { hasPermission } = useRBAC();
  const { currentUser, activeCompanySlug } = useUserContext();
  const { resolvedTheme, setTheme } = useTheme();
  const [conversations, setConversations] = useState(false);
  const [query, setQuery] = useState("");
  const filter = normalize(query);
  const canWork = hasPermission(PERMISSIONS.PAGE_TASKS);
  const dark = resolvedTheme === "dark";
  const permitted = groups.map(group => ({
    ...group,
    items: group.items.filter(item => item.href && (!item.permission || hasPermission(item.permission))),
  })).filter(group => group.items.length > 0);
  const work = permitted.find(group => group.items.some(item => item.id === "nav_work"));
  const sections = permitted.filter(group => group !== work);
  const accessible = workLinks.filter(item => !item.permission || hasPermission(item.permission));
  const shortcuts: NavigationItem[] = [
    ...accessible.filter(item => item.id === "nav_home"),
    ...(work?.items ?? []),
    ...accessible.filter(item => item.id !== "nav_home"),
  ];
  const all = [...shortcuts, ...sections.flatMap(section => section.items)];
  const favorites = (currentUser?.favoritePages ?? []).flatMap(id => all.filter(item => item.id === id));
  const matches = all.filter(item => normalize([item.label, ...(item.synonyms ?? [])].join(" ")).includes(filter));
  const renderLink = (item: NavigationItem) => {
    const Icon = item.icon ?? ChevronRight;
    if (!item.href) return null;
    return (
      <Link key={item.href} className={styles.menuLink} onClick={close} href={item.href}
        aria-current={isNavigationHrefActive(item.href, pathname, params) ? "page" : undefined}>
        <Icon size={18} aria-hidden="true" /><span>{item.label}</span>
      </Link>
    );
  };
  return (
    <>
      <div className={styles.menuHead}>
        <SheetTitle className="sr-only">Menu do Pareto</SheetTitle>
        <Link href="/home" onClick={close} aria-label="Ir para o Início" className={styles.brand}>
          <AuroraBrand product="aurora" surface="dark" height={21} decorative />
        </Link>
        <button type="button" aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
          onClick={() => setTheme(dark ? "light" : "dark")}>
          {dark ? <Sun size={20} /> : <Moon size={19} />}
        </button>
        <SheetClose aria-label="Fechar menu"><X size={21} /></SheetClose>
      </div>
      <div className={styles.menuControls}>
        <WorkspaceSwitcher variant="mobile" onNavigate={close} />
        <label className={styles.search}>
          <Search size={18} />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)}
            aria-label={conversations ? "Buscar conversa" : "Buscar página"}
            placeholder={conversations ? "Buscar conversa" : "Buscar página"} />
        </label>
        {canWork && activeCompanySlug && (
          <div className={styles.tabs}>
            {["Páginas", "Conversas"].map((label, index) => (
              <button type="button" key={label} aria-pressed={conversations === Boolean(index)}
                onClick={() => { setConversations(Boolean(index)); setQuery(""); }}>{label}</button>
            ))}
          </div>
        )}
      </div>
      <nav className={styles.menuBody} aria-label="Navegação do Pareto" key={conversations ? "rooms" : filter || "pages"}>
        {canWork && activeCompanySlug && conversations ? (
          <Conversations close={close} filter={filter} />
        ) : filter ? (
          matches.length ? matches.map(renderLink) : <p role="status" className={styles.empty}>Nenhuma página encontrada.</p>
        ) : (
          <>
            <div className={styles.shortcuts}>{shortcuts.map(renderLink)}</div>
            {favorites.length > 0 && <section><h3 className={styles.groupLabel}>Fixados</h3>{favorites.map(renderLink)}</section>}
            <h3 className={styles.groupLabel}>Áreas</h3>
            {sections.map(section => {
              const Icon = section.items[0].icon ?? ChevronRight;
              return (
                <details className={styles.section} key={section.category} open={isMobileSectionActive(section, pathname, params)}>
                  <summary><Icon size={18} />{section.category}<ChevronDown size={16} /></summary>
                  {section.items.map(renderLink)}
                </details>
              );
            })}
          </>
        )}
      </nav>
    </>
  );
}

export function MobileSidebar() {
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const mobile = useMediaQuery("(max-width: 767px)");
  return (
    <Sheet open={isMobileOpen && mobile} onOpenChange={setMobileOpen}>
      <SheetContent side="bottom" showCloseButton={false} className={styles.menu}
        data-mobile-menu="true"
        aria-describedby={undefined} onOpenAutoFocus={event => {
          // Focar no primeiro link mantém o teclado fechado ao abrir o menu.
          event.preventDefault();
          (event.target as HTMLElement).querySelector("a")?.focus();
        }}>
        <MobileMenu close={() => setMobileOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
