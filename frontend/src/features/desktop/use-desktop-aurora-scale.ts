import { useEffect, useState } from "react";

export type DesktopAuroraSize = "small" | "medium" | "large";

export interface DesktopAuroraMetrics {
  zoom: number;
  scaledWidth: number;
  scaledHeight: number;
  size: DesktopAuroraSize;
  sideWidth: number;
  barHeight: number;
  gap: number;
  plotHeight: number;
  bannerHeight: number;
  short: boolean;
  low: boolean;
  compact: boolean;
}

export function computeDesktopAuroraMetrics(
  clientWidth: number,
  innerHeight: number,
): DesktopAuroraMetrics {
  const zoom = Math.min(
    clientWidth / 1200,
    innerHeight / 720,
    Math.max(1, Math.min(clientWidth / 1600, innerHeight / 940)),
  );
  const safeZoom = Number.isFinite(zoom) && zoom > 0.5 ? Number(zoom.toFixed(4)) : 1;
  const scaledWidth = Math.floor(clientWidth / safeZoom);
  const scaledHeight = Math.floor(innerHeight / safeZoom);
  const size: DesktopAuroraSize =
    scaledHeight < 815 ? "small" : scaledHeight < 890 ? "medium" : "large";
  const sideWidth = Math.max(206, Math.min(245, Math.round(scaledWidth * 0.158)));
  const barHeight = size === "small" ? 44 : size === "medium" ? 48 : 50;
  const gap = size === "small" ? 25 : size === "medium" ? 28 : 32;
  const plotHeight = Math.round(
    Math.min(170, scaledHeight * (scaledHeight < 815 ? 0.15 : 0.16)),
  );
  const bannerHeight = Math.max(168, Math.min(255, Math.floor(scaledHeight * 0.235)));
  const short = scaledHeight < 815;
  const low = scaledHeight < 751;
  const compact = scaledWidth < 1420;

  return {
    zoom: safeZoom,
    scaledWidth,
    scaledHeight,
    size,
    sideWidth,
    barHeight,
    gap,
    plotHeight,
    bannerHeight,
    short,
    low,
    compact,
  };
}

export function useDesktopAuroraScale(): DesktopAuroraMetrics {
  const [metrics, setMetrics] = useState<DesktopAuroraMetrics>(() =>
    computeDesktopAuroraMetrics(0, 0),
  );

  useEffect(() => {
    const apply = () => {
      const next = computeDesktopAuroraMetrics(
        document.documentElement.clientWidth,
        window.innerHeight,
      );
      const root = document.documentElement;
      root.dataset.auroraShellScaled = "true";
      root.dataset.auroraSize = next.size;
      root.style.setProperty("--aurora-shell-zoom", String(next.zoom));
      root.style.setProperty("--gap", `${next.gap}px`);
      root.style.setProperty("--bar", `${next.barHeight}px`);
      root.style.setProperty("--plot", `${next.plotHeight}px`);
      root.style.setProperty("--banner", `${next.bannerHeight}px`);
      window.dispatchEvent(new Event("aurora-shell-scale"));
      setMetrics(next);
    };

    apply();
    window.addEventListener("resize", apply);

    return () => {
      window.removeEventListener("resize", apply);
      const root = document.documentElement;
      delete root.dataset.auroraShellScaled;
      delete root.dataset.auroraSize;
      root.style.removeProperty("--aurora-shell-zoom");
      root.style.removeProperty("--gap");
      root.style.removeProperty("--bar");
      root.style.removeProperty("--plot");
      root.style.removeProperty("--banner");
    };
  }, []);

  return metrics;
}
