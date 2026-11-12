"use client";

import Image from "next/image";
import { useIsFetching } from "@tanstack/react-query";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./startup-curtain.module.css";

interface StartupCurtainProps {
  ready: boolean;
  collapsed: boolean;
  children: ReactNode;
}

export function StartupCurtain({ ready, collapsed, children }: StartupCurtainProps) {
  const [complete, setComplete] = useState(false);
  const [settled, setSettled] = useState(false);
  const pendingQueries = useIsFetching({
    type: "active",
    predicate: (query) => query.state.status === "pending",
  });
  const loading = !ready || pendingQueries > 0;
  const canOpen = !loading && settled;

  useEffect(() => {
    if (complete) return;

    // Mount the page under the curtain first. Two frames let its effects and
    // dependent queries register before deciding there is nothing left to load.
    let secondFrame: number | undefined;
    const firstFrame = window.requestAnimationFrame(() => {
      if (loading) {
        setSettled(false);
      } else {
        secondFrame = window.requestAnimationFrame(() => setSettled(true));
      }
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame !== undefined) window.cancelAnimationFrame(secondFrame);
    };
  }, [loading, complete]);

  useEffect(() => {
    if (!canOpen || complete) return;

    // Also release the shell if animations are disabled or the tab is backgrounded.
    const fallback = window.setTimeout(() => setComplete(true), 1_100);
    return () => window.clearTimeout(fallback);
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
              src="/logos/pareto.svg"
              width={44}
              height={44}
              alt=""
              priority
            />
            <span className={styles.wordmark}>Pareto</span>
          </div>
          <p className={styles.status} role="status">
            {canOpen ? "Abrindo Pareto…" : "Inicializando Pareto…"}
          </p>
        </div>
      )}
    </div>
  );
}
