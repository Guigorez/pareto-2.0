"use client";

import React, { useState } from "react";
import { useTheme } from "next-themes";
import {
  Palette,
  Shuffle,
  RotateCcw,
  ChevronDown,
  Sun,
  Moon,
  Coffee,
  Monitor,
  Ban,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  useThemeCustomizer,
  THEME_COLOR_OPTIONS,
  CHART_PALETTES,
  FONT_OPTIONS,
  DISPLAY_FONT_OPTIONS,
  ThemeColor,
  ChartColorPalette,
  FontFamily,
  DisplayFont,
  UiScale,
  UiRadius,
  ContentLayout,
  SidebarCollapseMode,
  SidebarVariant,
} from "@/providers/ThemeCustomizerProvider";
import { cn } from "@/lib/utils";

interface SegmentedButtonProps<T extends string> {
  value: T;
  options: { label: React.ReactNode; value: T }[];
  onChange: (val: T) => void;
}

function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: SegmentedButtonProps<T>) {
  return (
    <div
      className="grid w-full gap-1.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const isSelected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex items-center justify-center h-8 px-2 text-xs rounded-md transition-all cursor-pointer select-none outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 border",
              isSelected
                ? "bg-card text-foreground border-border shadow-2xs font-semibold"
                : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40 border-border/60 font-medium"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function ThemeCustomizer() {
  const [open, setOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  const {
    config,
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
  } = useThemeCustomizer();

  const selectedThemeColor =
    THEME_COLOR_OPTIONS.find((t) => t.id === config.themeColor) ||
    THEME_COLOR_OPTIONS[0];

  const selectedChartPalette =
    CHART_PALETTES.find((p) => p.id === config.chartColors) ||
    CHART_PALETTES[0];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer",
            open && "bg-muted text-foreground"
          )}
          title="Personalizar aparência"
          aria-label="Personalizar aparência"
        >
          <Palette className="h-4 w-4" />
        </button>
      </SheetTrigger>

      <SheetContent
        side="right"
        className="w-full sm:w-[360px] sm:max-w-[400px] p-0 flex flex-col gap-0 bg-card border-l border-border text-foreground shadow-2xl h-dvh max-h-dvh"
      >
        {/* Header */}
        <SheetHeader className="px-5 py-4 border-b border-border/80 shrink-0 text-left">
          <SheetTitle className="text-base font-semibold leading-none tracking-tight font-display">
            Personalizar
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground mt-1">
            Ajuste a aparência e estilo do painel.
          </SheetDescription>
        </SheetHeader>

        {/* Scrollable controls */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5 custom-scrollbar">

        {/* 1. Theme Color */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Cor do tema:
          </label>
          <Select
            value={config.themeColor}
            onValueChange={(val) => setThemeColor(val as ThemeColor)}
          >
            <SelectTrigger className="w-full justify-between h-9 bg-card hover:bg-muted/40 border border-border shadow-2xs rounded-md px-3">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                  style={{ backgroundColor: selectedThemeColor.dotColor }}
                />
                <span className="text-xs font-medium">{selectedThemeColor.name}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 opacity-50 shrink-0" />
            </SelectTrigger>
            <SelectContent position="popper">
              {THEME_COLOR_OPTIONS.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 shadow-xs border border-border/40"
                      style={{ backgroundColor: item.dotColor }}
                    />
                    <span className="text-xs font-medium">{item.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 2. Chart Colors */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Cores dos gráficos:
          </label>
          <Select
            value={config.chartColors}
            onValueChange={(val) => setChartColors(val as ChartColorPalette)}
          >
            <SelectTrigger className="w-full justify-between h-9 bg-card hover:bg-muted/40 border border-border shadow-2xs rounded-md px-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {selectedChartPalette.colors.map((c, i) => (
                    <span
                      key={i}
                      className="w-2 h-2 rounded-full shrink-0 shadow-xs"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <span className="text-xs font-medium ml-1">
                  {selectedChartPalette.name}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 opacity-50 shrink-0" />
            </SelectTrigger>
            <SelectContent position="popper">
              {CHART_PALETTES.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {p.colors.map((c, i) => (
                        <span
                          key={i}
                          className="w-2 h-2 rounded-full shrink-0 shadow-xs"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-medium ml-1">{p.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 3. Font */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Fonte do sistema:
          </label>
          <Select
            value={config.font}
            onValueChange={(val) => setFont(val as FontFamily)}
          >
            <SelectTrigger className="w-full justify-between h-9 bg-card hover:bg-muted/40 border border-border shadow-2xs rounded-md px-3">
              <span className={cn("text-xs font-medium", FONT_OPTIONS.find(f => f.id === config.font)?.fontClass)}>
                {FONT_OPTIONS.find(f => f.id === config.font)?.name || "Padrão"}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-50 shrink-0" />
            </SelectTrigger>
            <SelectContent position="popper">
              {FONT_OPTIONS.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  <span className={cn("text-xs", f.fontClass)}>
                    {f.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 4. Display Font */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Fonte dos títulos:
          </label>
          <Select
            value={config.displayFont}
            onValueChange={(val) => setDisplayFont(val as DisplayFont)}
          >
            <SelectTrigger className="w-full justify-between h-9 bg-card hover:bg-muted/40 border border-border shadow-2xs rounded-md px-3">
              <span className={cn("text-xs font-medium", DISPLAY_FONT_OPTIONS.find(f => f.id === config.displayFont)?.fontClass)}>
                {DISPLAY_FONT_OPTIONS.find(f => f.id === config.displayFont)?.name || "Padrão"}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-50 shrink-0" />
            </SelectTrigger>
            <SelectContent position="popper">
              {DISPLAY_FONT_OPTIONS.map((df) => (
                <SelectItem key={df.id} value={df.id}>
                  <span className={cn("text-xs", df.fontClass)}>
                    {df.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 5. Scale */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Escala:
          </label>
          <SegmentedControl<UiScale>
            value={config.scale}
            options={[
              { label: <Ban className="w-3.5 h-3.5" />, value: "none" },
              { label: "XS", value: "xs" },
              { label: "LG", value: "lg" },
            ]}
            onChange={setScale}
          />
        </div>

        {/* 6. Radius */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Arredondamento (Raio):
          </label>
          <SegmentedControl<UiRadius>
            value={config.radius}
            options={[
              { label: <Ban className="w-3.5 h-3.5" />, value: "none" },
              { label: "SM", value: "sm" },
              { label: "MD", value: "md" },
              { label: "LG", value: "lg" },
              { label: "XL", value: "xl" },
            ]}
            onChange={setRadius}
          />
        </div>

        {/* 7. Color schema */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Modo de cor:
          </label>
          <SegmentedControl<string>
            value={theme || "light"}
            options={[
              {
                label: (
                  <div className="flex items-center gap-1">
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    <span>Claro</span>
                  </div>
                ),
                value: "light",
              },
              {
                label: (
                  <div className="flex items-center gap-1">
                    <Moon className="w-3.5 h-3.5 text-blue-400" />
                    <span>Escuro</span>
                  </div>
                ),
                value: "dark",
              },
              {
                label: (
                  <div className="flex items-center gap-1">
                    <Coffee className="w-3.5 h-3.5 text-amber-700" />
                    <span>Sépia</span>
                  </div>
                ),
                value: "sepia",
              },
              {
                label: (
                  <div className="flex items-center gap-1">
                    <Monitor className="w-3.5 h-3.5 text-slate-500" />
                    <span>Sistema</span>
                  </div>
                ),
                value: "system",
              },
            ]}
            onChange={(val) => setTheme(val)}
          />
        </div>

        {/* 8. Content Layout */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Layout do conteúdo:
          </label>
          <SegmentedControl<ContentLayout>
            value={config.contentLayout}
            options={[
              { label: "Completo", value: "full" },
              { label: "Centralizado", value: "centered" },
            ]}
            onChange={setContentLayout}
          />
        </div>

        {/* 9. Sidebar collapse */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Recolhimento do menu:
          </label>
          <SegmentedControl<SidebarCollapseMode>
            value={config.sidebarCollapse}
            options={[
              { label: "Expandido", value: "expanded" },
              { label: "Ícones", value: "icon" },
              { label: "Oculto", value: "offcanvas" },
            ]}
            onChange={setSidebarCollapse}
          />
        </div>

        {/* 10. Sidebar variant */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground/90">
            Estilo do menu lateral:
          </label>
          <SegmentedControl<SidebarVariant>
            value={config.sidebarVariant}
            options={[
              { label: "Embutido", value: "inset" },
              { label: "Lateral", value: "sidebar" },
              { label: "Flutuante", value: "floating" },
            ]}
            onChange={setSidebarVariant}
          />
        </div>

        </div>

        {/* Action Buttons Footer */}
        <SheetFooter className="p-4 border-t border-border/80 shrink-0 bg-muted/20 flex flex-row items-center justify-between gap-2.5 sm:space-x-0">
          <button
            type="button"
            onClick={randomize}
            className="flex-1 inline-flex items-center justify-center gap-2 h-9 px-3 text-xs font-semibold rounded-md border border-border bg-card hover:bg-muted/50 text-foreground transition-all cursor-pointer shadow-2xs active:scale-[0.98] outline-none"
          >
            <Shuffle className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Aleatório</span>
          </button>
          <button
            type="button"
            onClick={resetToDefault}
            className="flex-1 inline-flex items-center justify-center gap-2 h-9 px-3 text-xs font-semibold rounded-md bg-foreground text-background hover:bg-foreground/90 transition-all cursor-pointer shadow-2xs active:scale-[0.98] outline-none"
          >
            <RotateCcw className="w-3.5 h-3.5 opacity-80" />
            <span>Restaurar</span>
          </button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
