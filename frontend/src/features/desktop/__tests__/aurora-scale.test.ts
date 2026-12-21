import { describe, expect, it } from "vitest";
import { computeDesktopAuroraMetrics } from "../use-desktop-aurora-scale";

describe("computeDesktopAuroraMetrics", () => {
  it("matches the Aurora shell at 1920x1040", () => {
    expect(computeDesktopAuroraMetrics(1920, 1040)).toEqual({
      zoom: 1.1064,
      scaledWidth: 1735,
      scaledHeight: 939,
      size: "large",
      sideWidth: 245,
      barHeight: 50,
      gap: 32,
      plotHeight: 150,
      bannerHeight: 220,
      short: false,
      low: false,
      compact: false,
    });
  });

  it("matches the Aurora shell at 1440x900", () => {
    expect(computeDesktopAuroraMetrics(1440, 900)).toEqual({
      zoom: 1,
      scaledWidth: 1440,
      scaledHeight: 900,
      size: "large",
      sideWidth: 228,
      barHeight: 50,
      gap: 32,
      plotHeight: 144,
      bannerHeight: 211,
      short: false,
      low: false,
      compact: false,
    });
  });

  it("matches the Aurora shell at 1280x720", () => {
    expect(computeDesktopAuroraMetrics(1280, 720)).toEqual({
      zoom: 1,
      scaledWidth: 1280,
      scaledHeight: 720,
      size: "small",
      sideWidth: 206,
      barHeight: 44,
      gap: 25,
      plotHeight: 108,
      bannerHeight: 169,
      short: true,
      low: true,
      compact: true,
    });
  });

  it("matches the Aurora shell at 2560x1440", () => {
    expect(computeDesktopAuroraMetrics(2560, 1440)).toEqual({
      zoom: 1.5319,
      scaledWidth: 1671,
      scaledHeight: 940,
      size: "large",
      sideWidth: 245,
      barHeight: 50,
      gap: 32,
      plotHeight: 150,
      bannerHeight: 220,
      short: false,
      low: false,
      compact: false,
    });
  });

  it("falls back to zoom 1 for degenerate viewport sizes", () => {
    const metrics = computeDesktopAuroraMetrics(0, 0);
    expect(metrics.zoom).toBe(1);
    expect(metrics.scaledWidth).toBe(0);
    expect(metrics.scaledHeight).toBe(0);
  });
});
