"use client";

import Image from "next/image";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./startup-curtain.module.css";

interface StartupCurtainProps {
  ready: boolean;
  collapsed: boolean;
  children: ReactNode;
}

function isHiddenDesktopView() {
  return "__TAURI_INTERNALS__" in window && document.visibilityState === "hidden";
}

export function StartupCurtain({ ready, collapsed, children }: StartupCurtainProps) {
  const mobile = useMediaQuery("(max-width: 767px)");
  const aurora = mobile || process.env.NEXT_PUBLIC_TAURI_BUILD === "1";
  const product = aurora ? "Pareto Aurora" : "Pareto Nala";
  const [complete, setComplete] = useState(false);
  const [settled, setSettled] = useState(false);
  // The shell owns its readiness signal (auth, workspace and permissions).
  // Subscribing to every active query here held the entrance open on page data
  // and transformed a slow route into a blank curtain.
  const loading = !ready;
  const canOpen = !loading && settled;

  useEffect(() => {
    if (complete) {
      window.dispatchEvent(new Event("pareto-content-ready"));
    }
  }, [complete]);

  useEffect(() => {
    if (complete) return;

    // Mount the page under the curtain first. Two frames let its effects and
    // dependent queries register before deciding there is nothing left to load.
    let secondFrame: number | undefined;
    let firstFrame: number | undefined;
    const settle = () => {
      if (isHiddenDesktopView()) {
        if (firstFrame !== undefined) window.cancelAnimationFrame(firstFrame);
        if (secondFrame !== undefined) window.cancelAnimationFrame(secondFrame);
        firstFrame = undefined;
        secondFrame = undefined;
        setSettled(!loading);
        return;
      }

      if (loading) {
        setSettled(false);
        return;
      }

      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => setSettled(true));
      });
    };

    settle();
    document.addEventListener("visibilitychange", settle);
    return () => {
      document.removeEventListener("visibilitychange", settle);
      if (firstFrame !== undefined) window.cancelAnimationFrame(firstFrame);
      if (secondFrame !== undefined) window.cancelAnimationFrame(secondFrame);
    };
  }, [loading, complete]);

  useEffect(() => {
    if (!canOpen || complete) return;

    // A new native tab is prepared while its WebView is hidden. Skip the
    // decorative transition only after the application content is ready.
    if (isHiddenDesktopView()) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) setComplete(true);
      });
      return () => { cancelled = true; };
    }
  }, [canOpen, complete]);

  return (
    <div
      className={styles.frame}
      data-entrance={complete ? "complete" : canOpen ? "opening" : "waiting"}
      style={{
        "--curtain-sidebar-width": collapsed ? "60px" : "256px",
        "--curtain-brand-top": collapsed ? "14px" : "8.4px",
        "--curtain-brand-scale": collapsed ? 0.636364 : 0.890909,
      } as CSSProperties}
    >
      <div inert={!complete} aria-busy={loading}>
        {children}
      </div>

      {!complete && (
        <div
          className={styles.curtain}
          data-ready={canOpen}
          onAnimationEnd={(event) => {
            if (canOpen && event.target === event.currentTarget) setComplete(true);
          }}
        >
          <div className={styles.brand} aria-hidden="true">
            <Image
              className={styles.mark}
              src={aurora ? "/logos/aurora/simbolo-escuro.svg" : "/logos/nala/simbolo-escuro.svg"}
              width={44}
              height={44}
              alt=""
              priority
            />
            <span className={styles.wordmark}>
              {product}
            </span>
          </div>
          <p className={styles.status} role="status">
            {canOpen ? `Abrindo ${product}…` : `Inicializando ${product}…`}
          </p>
          <div className={styles.progress} aria-hidden="true">
            <span className={styles.progressBar} />
          </div>
        </div>
      )}
    </div>
  );
}
