"use client";

import { useEffect, useState } from "react";

export type AuroraViewportSize = "small" | "medium" | "large";

interface AuroraViewportScale {
  zoom: number;
  size: AuroraViewportSize;
}

const INITIAL_SCALE: AuroraViewportScale = { zoom: 1, size: "large" };

/** Fórmula exata de escala/zoom do protótipo Pareto-Aurora (fit()). */
function computeAuroraViewportScale(): AuroraViewportScale {
  if (typeof window === "undefined") return INITIAL_SCALE;

  const width = document.documentElement.clientWidth || window.innerWidth;
  const innerHeight = window.innerHeight;
  // Mobile (<= 767px) usa o layout responsivo real, sem zoom de escala.
  if (width <= 767) {
    return { zoom: 1, size: "small" };
  }
  const zoom = Math.min(
    width / 1200,
    innerHeight / 720,
    Math.max(1, Math.min(width / 1600, innerHeight / 940)),
  );
  const safeZoom = Number.isFinite(zoom) && zoom > 0.5 ? Number(zoom.toFixed(4)) : 1;
  const scaledHeight = Math.floor(innerHeight / safeZoom);
  const size: AuroraViewportSize =
    scaledHeight < 815 ? "small" : scaledHeight < 890 ? "medium" : "large";

  if (
    document.documentElement.dataset.auroraShellScaled === "true" ||
    Boolean(document.querySelector(".pareto-desktop-workspace"))
  ) {
    return { zoom: 1, size };
  }

  return { zoom: safeZoom, size };
}

export function useAuroraViewportScale(): { zoom: number; size: AuroraViewportSize } {
  const [scale, setScale] = useState<AuroraViewportScale>(INITIAL_SCALE);

  useEffect(() => {
    let rafId: number | null = null;

    const applyScale = () => {
      rafId = null;
      const next = computeAuroraViewportScale();
      setScale((previous) => (
        previous.zoom === next.zoom && previous.size === next.size ? previous : next
      ));
    };

    const scheduleScale = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyScale);
    };

    const syncScaleNow = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      applyScale();
    };

    syncScaleNow();
    window.addEventListener("resize", scheduleScale);
    window.addEventListener("aurora-shell-scale", syncScaleNow);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleScale);
      window.removeEventListener("aurora-shell-scale", syncScaleNow);
    };
  }, []);

  return scale;
}
