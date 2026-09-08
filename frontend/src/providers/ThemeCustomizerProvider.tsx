"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useTheme } from "next-themes";

export type ThemeColor =
  | "default"
  | "red"
  | "orange"
  | "amber"
  | "yellow"
  | "lime"
  | "green"
  | "emerald"
  | "teal"
  | "cyan"
  | "sky"
  | "blue"
  | "indigo"
  | "violet"
  | "purple"
  | "fuchsia"
  | "pink"
  | "rose";
export type ChartColorPalette =
  | "default"
  | "red"
  | "orange"
  | "amber"
  | "yellow"
  | "lime"
  | "green"
  | "emerald"
  | "teal"
  | "cyan"
  | "sky"
  | "blue"
  | "indigo"
  | "violet"
  | "purple"
  | "fuchsia"
  | "pink"
  | "rose";

export type FontFamily =
  | "default"
  | "inter"
  | "roboto"
  | "poppins"
  | "montserrat"
  | "ptsans"
  | "overpassmono";

export type DisplayFont =
  | "default"
  | "geist"
  | "montserrat"
  | "poppins"
  | "jakarta"
  | "outfit"
  | "kumbh"
  | "hedvig";

export type UiScale = "none" | "xs" | "lg";
export type UiRadius = "none" | "sm" | "md" | "lg" | "xl";
export type ContentLayout = "full" | "centered";
export type SidebarCollapseMode = "expanded" | "icon" | "offcanvas";
export type SidebarVariant = "inset" | "sidebar" | "floating";

export interface ThemeCustomizerConfig {
  themeColor: ThemeColor;
  chartColors: ChartColorPalette;
  font: FontFamily;
  displayFont: DisplayFont;
  scale: UiScale;
  radius: UiRadius;
  contentLayout: ContentLayout;
  sidebarCollapse: SidebarCollapseMode;
  sidebarVariant: SidebarVariant;
}

export const THEME_COLOR_OPTIONS: { id: ThemeColor; name: string; dotColor: string }[] = [
  { id: "default", name: "Padrão", dotColor: "#171717" },
  { id: "red", name: "Vermelho", dotColor: "#dc2626" },
  { id: "orange", name: "Laranja", dotColor: "#ea580c" },
  { id: "amber", name: "Âmbar", dotColor: "#d97706" },
  { id: "yellow", name: "Amarelo", dotColor: "#ca8a04" },
  { id: "lime", name: "Lima", dotColor: "#65a30d" },
  { id: "green", name: "Verde", dotColor: "#16a34a" },
  { id: "emerald", name: "Esmeralda", dotColor: "#059669" },
  { id: "teal", name: "Verde Petróleo", dotColor: "#0d9488" },
  { id: "cyan", name: "Ciano", dotColor: "#0891b2" },
  { id: "sky", name: "Azul Céu", dotColor: "#0284c7" },
  { id: "blue", name: "Azul", dotColor: "#2563eb" },
  { id: "indigo", name: "Índigo", dotColor: "#4f46e5" },
  { id: "violet", name: "Violeta", dotColor: "#7c3aed" },
  { id: "purple", name: "Roxo", dotColor: "#9333ea" },
  { id: "fuchsia", name: "Fúcsia", dotColor: "#c026d3" },
  { id: "pink", name: "Rosa", dotColor: "#db2777" },
  { id: "rose", name: "Rosé", dotColor: "#e11d48" },
];

export const CHART_PALETTES: { id: ChartColorPalette; name: string; colors: string[] }[] = [
  { id: "default", name: "Padrão", colors: ["#18181b", "#52525b", "#71717a", "#a1a1aa", "#d4d4d8"] },
  { id: "red", name: "Vermelho", colors: ["#dc2626", "#ef4444", "#f87171", "#fca5a5", "#fecaca"] },
  { id: "orange", name: "Laranja", colors: ["#ea580c", "#f97316", "#fb923c", "#fdba74", "#fed7aa"] },
  { id: "amber", name: "Âmbar", colors: ["#b45309", "#d97706", "#f59e0b", "#fbbf24", "#fde68a"] },
  { id: "yellow", name: "Amarelo", colors: ["#a16207", "#ca8a04", "#d97706", "#eab308", "#fde047"] },
  { id: "lime", name: "Lima", colors: ["#4d7c0f", "#65a30d", "#84cc16", "#a3e635", "#bef264"] },
  { id: "green", name: "Verde", colors: ["#16a34a", "#22c55e", "#4ade80", "#86efac", "#bbf7d0"] },
  { id: "emerald", name: "Esmeralda", colors: ["#059669", "#10b981", "#34d399", "#6ee7b7", "#a7f3d0"] },
  { id: "teal", name: "Verde Petróleo", colors: ["#0f766e", "#0d9488", "#14b8a6", "#2dd4bf", "#5eead4"] },
  { id: "cyan", name: "Ciano", colors: ["#0e7490", "#0891b2", "#06b6d4", "#22d3ee", "#67e8f9"] },
  { id: "sky", name: "Azul Céu", colors: ["#0369a1", "#0284c7", "#0ea5e9", "#38bdf8", "#7dd3fc"] },
  { id: "blue", name: "Azul", colors: ["#2563eb", "#3b82f6", "#60a5fa", "#93c5fd", "#bfdbfe"] },
  { id: "indigo", name: "Índigo", colors: ["#4f46e5", "#6366f1", "#818cf8", "#a5b4fc", "#c7d2fe"] },
  { id: "violet", name: "Violeta", colors: ["#7c3aed", "#8b5cf6", "#a78bfa", "#c4b5fd", "#ddd6fe"] },
  { id: "purple", name: "Roxo", colors: ["#9333ea", "#a855f7", "#c084fc", "#d8b4fe", "#e9d5ff"] },
  { id: "fuchsia", name: "Fúcsia", colors: ["#c026d3", "#d946ef", "#e879f9", "#f0abfc", "#fae8ff"] },
  { id: "pink", name: "Rosa", colors: ["#db2777", "#ec4899", "#f472b6", "#f9a8d4", "#fbcfe8"] },
  { id: "rose", name: "Rosé", colors: ["#e11d48", "#f43f5e", "#fb7185", "#fda4af", "#fecdd3"] },
];

export const FONT_OPTIONS: { id: FontFamily; name: string; fontClass: string }[] = [
  { id: "default", name: "Padrão", fontClass: "font-default" },
  { id: "inter", name: "Inter", fontClass: "font-inter" },
  { id: "roboto", name: "Roboto", fontClass: "font-roboto" },
  { id: "poppins", name: "Poppins", fontClass: "font-poppins" },
  { id: "montserrat", name: "Montserrat", fontClass: "font-montserrat" },
  { id: "ptsans", name: "PT Sans", fontClass: "font-ptsans" },
  { id: "overpassmono", name: "Overpass Mono", fontClass: "font-overpassmono" },
];

export const DISPLAY_FONT_OPTIONS: { id: DisplayFont; name: string; fontClass: string }[] = [
  { id: "default", name: "Padrão", fontClass: "font-display-default" },
  { id: "geist", name: "Geist", fontClass: "font-display-geist" },
  { id: "montserrat", name: "Montserrat", fontClass: "font-display-montserrat" },
  { id: "poppins", name: "Poppins", fontClass: "font-display-poppins" },
  { id: "jakarta", name: "Plus Jakarta Sans", fontClass: "font-display-jakarta" },
  { id: "outfit", name: "Outfit", fontClass: "font-display-outfit" },
  { id: "kumbh", name: "Kumbh Sans", fontClass: "font-display-kumbh" },
  { id: "hedvig", name: "Hedvig Letters Serif", fontClass: "font-display-hedvig" },
];

export const RADIUS_VALUES: Record<UiRadius, string> = {
  none: "0px",
  sm: "4px",
  md: "6px",
  lg: "10px",
  xl: "16px",
};

const DEFAULT_CONFIG: ThemeCustomizerConfig = {
  themeColor: "default",
  chartColors: "default",
  font: "default",
  displayFont: "default",
  scale: "none",
  radius: "md",
  contentLayout: "full",
  sidebarCollapse: "expanded",
  sidebarVariant: "inset",
};

const THEME_COLOR_CSS: Record<
  ThemeColor,
  {
    light: { primary: string; primaryForeground: string; ring: string };
    dark: { primary: string; primaryForeground: string; ring: string };
  }
> = {
  default: {
    light: { primary: "#171717", primaryForeground: "#ffffff", ring: "hsla(212, 100%, 48%, 1)" },
    dark: { primary: "#f4f4f5", primaryForeground: "#101012", ring: "hsla(212, 100%, 48%, 1)" },
  },
  red: {
    light: { primary: "#dc2626", primaryForeground: "#ffffff", ring: "#ef4444" },
    dark: { primary: "#ef4444", primaryForeground: "#ffffff", ring: "#f87171" },
  },
  orange: {
    light: { primary: "#ea580c", primaryForeground: "#ffffff", ring: "#f97316" },
    dark: { primary: "#f97316", primaryForeground: "#ffffff", ring: "#fb923c" },
  },
  amber: {
    light: { primary: "#b45309", primaryForeground: "#ffffff", ring: "#d97706" },
    dark: { primary: "#fbbf24", primaryForeground: "#18181b", ring: "#f59e0b" },
  },
  yellow: {
    light: { primary: "#a16207", primaryForeground: "#ffffff", ring: "#ca8a04" },
    dark: { primary: "#facc15", primaryForeground: "#18181b", ring: "#eab308" },
  },
  lime: {
    light: { primary: "#65a30d", primaryForeground: "#ffffff", ring: "#84cc16" },
    dark: { primary: "#84cc16", primaryForeground: "#18181b", ring: "#a3e635" },
  },
  green: {
    light: { primary: "#16a34a", primaryForeground: "#ffffff", ring: "#22c55e" },
    dark: { primary: "#22c55e", primaryForeground: "#ffffff", ring: "#4ade80" },
  },
  emerald: {
    light: { primary: "#059669", primaryForeground: "#ffffff", ring: "#10b981" },
    dark: { primary: "#10b981", primaryForeground: "#ffffff", ring: "#34d399" },
  },
  teal: {
    light: { primary: "#0d9488", primaryForeground: "#ffffff", ring: "#14b8a6" },
    dark: { primary: "#14b8a6", primaryForeground: "#ffffff", ring: "#2dd4bf" },
  },
  cyan: {
    light: { primary: "#0891b2", primaryForeground: "#ffffff", ring: "#06b6d4" },
    dark: { primary: "#06b6d4", primaryForeground: "#ffffff", ring: "#22d3ee" },
  },
  sky: {
    light: { primary: "#0284c7", primaryForeground: "#ffffff", ring: "#0ea5e9" },
    dark: { primary: "#0ea5e9", primaryForeground: "#ffffff", ring: "#38bdf8" },
  },
  blue: {
    light: { primary: "#2563eb", primaryForeground: "#ffffff", ring: "#3b82f6" },
    dark: { primary: "#3b82f6", primaryForeground: "#ffffff", ring: "#60a5fa" },
  },
  indigo: {
    light: { primary: "#4f46e5", primaryForeground: "#ffffff", ring: "#6366f1" },
    dark: { primary: "#6366f1", primaryForeground: "#ffffff", ring: "#818cf8" },
  },
  violet: {
    light: { primary: "#7c3aed", primaryForeground: "#ffffff", ring: "#8b5cf6" },
    dark: { primary: "#8b5cf6", primaryForeground: "#ffffff", ring: "#a78bfa" },
  },
  purple: {
    light: { primary: "#9333ea", primaryForeground: "#ffffff", ring: "#a855f7" },
    dark: { primary: "#a855f7", primaryForeground: "#ffffff", ring: "#c084fc" },
  },
  fuchsia: {
    light: { primary: "#c026d3", primaryForeground: "#ffffff", ring: "#d946ef" },
    dark: { primary: "#d946ef", primaryForeground: "#ffffff", ring: "#e879f9" },
  },
  pink: {
    light: { primary: "#db2777", primaryForeground: "#ffffff", ring: "#ec4899" },
    dark: { primary: "#ec4899", primaryForeground: "#ffffff", ring: "#f472b6" },
  },
  rose: {
    light: { primary: "#e11d48", primaryForeground: "#ffffff", ring: "#f43f5e" },
    dark: { primary: "#f43f5e", primaryForeground: "#ffffff", ring: "#fb7185" },
  },
};

interface ThemeCustomizerContextType {
  config: ThemeCustomizerConfig;
  chartPalette: string[];
  setThemeColor: (color: ThemeColor) => void;
  setChartColors: (palette: ChartColorPalette) => void;
  setFont: (font: FontFamily) => void;
  setDisplayFont: (font: DisplayFont) => void;
  setScale: (scale: UiScale) => void;
  setRadius: (radius: UiRadius) => void;
  setContentLayout: (layout: ContentLayout) => void;
  setSidebarCollapse: (collapse: SidebarCollapseMode) => void;
  setSidebarVariant: (variant: SidebarVariant) => void;
  resetToDefault: () => void;
  randomize: () => void;
}

const ThemeCustomizerContext = createContext<ThemeCustomizerContextType | undefined>(undefined);

const STORAGE_KEY = "pareto_customizer_config_v2";

export function ThemeCustomizerProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<ThemeCustomizerConfig>(DEFAULT_CONFIG);
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setConfig((prev) => ({ ...prev, ...parsed }));
      }
    } catch (e) {
      console.error("Failed to load theme customizer config", e);
    }
    setMounted(true);
  }, []);

  // Save to localStorage
  const updateConfig = (updater: (prev: ThemeCustomizerConfig) => ThemeCustomizerConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (e) {
        console.error("Failed to persist theme customizer config", e);
      }
      return next;
    });
  };

  // Apply DOM CSS Variables & Classes
  useEffect(() => {
    if (!mounted || typeof document === "undefined") return;

    const root = document.documentElement;
    const isDark = resolvedTheme === "dark";
    const isSepia = resolvedTheme === "sepia";

    // 1. Radius
    root.style.setProperty("--radius", RADIUS_VALUES[config.radius]);

    // 2. Theme color
    const colorValues = THEME_COLOR_CSS[config.themeColor] || THEME_COLOR_CSS.default;
    let themeProps = isDark ? colorValues.dark : colorValues.light;
    if (config.themeColor === "default" && isSepia) {
      themeProps = {
        primary: "#9a3412",
        primaryForeground: "#fdfcf9",
        ring: "#9a3412"
      };
    }

    root.style.setProperty("--primary", themeProps.primary);
    root.style.setProperty("--primary-foreground", themeProps.primaryForeground);
    root.style.setProperty("--ring", themeProps.ring);
    root.style.setProperty("--sidebar-ring", themeProps.ring);
    root.style.setProperty("--sidebar-primary", themeProps.primary);
    root.style.setProperty("--sidebar-primary-foreground", themeProps.primaryForeground);

    // 3. Chart colors
    const colorsToApply = (config.chartColors === "default" && isSepia)
      ? ["#9a3412", "#c2410c", "#b45309", "#787168", "#a8a29e"]
      : (CHART_PALETTES.find((p) => p.id === config.chartColors) || CHART_PALETTES[0]).colors;

    colorsToApply.forEach((color, idx) => {
      root.style.setProperty(`--chart-${idx + 1}`, color);
    });

    // 4. Scale class on root (never use CSS zoom to prevent viewport clipping and coordinate distortion)
    root.style.removeProperty("zoom");
    root.classList.remove("scale-xs", "scale-lg");
    if (config.scale === "xs") {
      root.classList.add("scale-xs");
    } else if (config.scale === "lg") {
      root.classList.add("scale-lg");
    }

    // 5. Body fonts — sepia forces serif editorial font when user hasn't customized
    const body = document.body;
    body.classList.remove(
      "font-default",
      "font-inter",
      "font-roboto",
      "font-poppins",
      "font-montserrat",
      "font-ptsans",
      "font-overpassmono",
      "font-geist",
      "font-jakarta",
      "font-outfit",
      "font-system",
      "font-sepia"
    );
    if (isSepia && config.font === "default") {
      body.classList.add("font-sepia");
    } else {
      body.classList.add(`font-${config.font}`);
    }

    // 6. Display fonts — sepia forces Hedvig Serif for titles when user hasn't customized
    body.classList.remove(
      "font-display-default",
      "font-display-geist",
      "font-display-montserrat",
      "font-display-poppins",
      "font-display-jakarta",
      "font-display-outfit",
      "font-display-kumbh",
      "font-display-hedvig",
      "font-display-serif",
      "font-display-space",
      "font-display-cabinet",
      "font-display-mono",
      "font-display-sepia"
    );
    if (isSepia && config.displayFont === "default") {
      body.classList.add("font-display-sepia");
    } else {
      body.classList.add(`font-display-${config.displayFont}`);
    }

    // Also inject Google Fonts link dynamically if not already present
    if (!document.getElementById("pareto-customizer-google-fonts")) {
      const link = document.createElement("link");
      link.id = "pareto-customizer-google-fonts";
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Hedvig+Letters+Serif:opsz@12..24&family=Inter:wght@400;500;600;700&family=Kumbh+Sans:wght@400;500;600;700&family=Montserrat:wght@400;500;600;700&family=Outfit:wght@400;500;600;700&family=Overpass+Mono:wght@400;500;600;700&family=PT+Sans:wght@400;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&family=Roboto:wght@400;500;700&family=Space+Grotesk:wght@500;600;700&display=swap";
      document.head.appendChild(link);
    }
  }, [config, mounted, resolvedTheme]);

  const setThemeColor = (themeColor: ThemeColor) => updateConfig((prev) => ({ ...prev, themeColor }));
  const setChartColors = (chartColors: ChartColorPalette) => updateConfig((prev) => ({ ...prev, chartColors }));
  const setFont = (font: FontFamily) => updateConfig((prev) => ({ ...prev, font }));
  const setDisplayFont = (displayFont: DisplayFont) => updateConfig((prev) => ({ ...prev, displayFont }));
  const setScale = (scale: UiScale) => updateConfig((prev) => ({ ...prev, scale }));
  const setRadius = (radius: UiRadius) => updateConfig((prev) => ({ ...prev, radius }));
  const setContentLayout = (contentLayout: ContentLayout) => updateConfig((prev) => ({ ...prev, contentLayout }));
  const setSidebarCollapse = (sidebarCollapse: SidebarCollapseMode) => updateConfig((prev) => ({ ...prev, sidebarCollapse }));
  const setSidebarVariant = (sidebarVariant: SidebarVariant) => updateConfig((prev) => ({ ...prev, sidebarVariant }));

  const resetToDefault = () => {
    setConfig(DEFAULT_CONFIG);
    setTheme("light");
    if (typeof document !== "undefined") {
      document.documentElement.style.removeProperty("zoom");
      document.documentElement.classList.remove("scale-xs", "scale-lg");
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_CONFIG));
    } catch (e) {
      console.error(e);
    }
  };

  const randomize = () => {
    const themeColors: ThemeColor[] = [
      "default", "red", "orange", "amber", "yellow", "lime", "green", "emerald",
      "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"
    ];
    const chartPalettes: ChartColorPalette[] = [
      "default", "red", "orange", "amber", "yellow", "lime", "green", "emerald",
      "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"
    ];
    const fonts: FontFamily[] = ["default", "inter", "roboto", "poppins", "montserrat", "ptsans", "overpassmono"];
    const displayFonts: DisplayFont[] = [
      "default", "geist", "montserrat", "poppins", "jakarta", "outfit", "kumbh", "hedvig"
    ];
    const scales: UiScale[] = ["none", "xs", "lg"];
    const radiuses: UiRadius[] = ["none", "sm", "md", "lg", "xl"];
    const layouts: ContentLayout[] = ["full", "centered"];
    const variants: SidebarVariant[] = ["inset", "sidebar", "floating"];

    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    const randomized: ThemeCustomizerConfig = {
      themeColor: pick(themeColors),
      chartColors: pick(chartPalettes),
      font: pick(fonts),
      displayFont: pick(displayFonts),
      scale: pick(scales),
      radius: pick(radiuses),
      contentLayout: pick(layouts),
      sidebarCollapse: "expanded",
      sidebarVariant: pick(variants),
    };

    updateConfig(() => randomized);
  };

  const chartPalette = React.useMemo(() => {
    const isSepia = resolvedTheme === "sepia";
    if (config.chartColors === "default" && isSepia) {
      return ["#9a3412", "#c2410c", "#b45309", "#787168", "#a8a29e"];
    }
    const pal = CHART_PALETTES.find((p) => p.id === config.chartColors) || CHART_PALETTES[0];
    return pal.colors;
  }, [config.chartColors, resolvedTheme]);

  return (
    <ThemeCustomizerContext.Provider
      value={{
        config,
        chartPalette,
        setThemeColor,
        setChartColors,
        setFont,
        setDisplayFont,
        setScale,
        setRadius,
        setContentLayout,
        setSidebarCollapse,
        setSidebarVariant,
        resetToDefault,
        randomize,
      }}
    >
      {children}
    </ThemeCustomizerContext.Provider>
  );
}

export const useThemeCustomizer = () => {
  const context = useContext(ThemeCustomizerContext);
  if (!context) {
    throw new Error("useThemeCustomizer must be used within ThemeCustomizerProvider");
  }
  return context;
};
