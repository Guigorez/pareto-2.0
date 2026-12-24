"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import MainLayoutWrapper from "@/components/layout/MainLayoutWrapper";
import { DesktopWorkspace } from "./desktop-workspace";
import { WindowControls } from "./window-controls";
import { isDesktopRuntime } from "./runtime";
import "./workspace.css";

export { isDesktopRuntime };

const subscribeDesktopMode = () => () => {};
const getServerDesktopMode = () => false;

const getDesktopMode = () => isDesktopRuntime();

export function DesktopShell({ children }: { children: ReactNode }) {
  const desktop = useSyncExternalStore(
    subscribeDesktopMode,
    getDesktopMode,
    getServerDesktopMode,
  );
  const pathname = usePathname();

  if (!desktop) return <MainLayoutWrapper>{children}</MainLayoutWrapper>;
  return (
    <>
      {pathname.startsWith("/login") ? (
        <>
          <div className="pareto-login-caption" data-tauri-drag-region=""><WindowControls /></div>
          <div className="pareto-login-stage">{children}</div>
        </>
      ) : <DesktopWorkspace initialPath={pathname} />}
    </>
  );
}
