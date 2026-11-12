'use client';

import { BareButton } from "@/components/ui/button"
import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import * as topojson from 'topojson-client';
import * as d3Geo from 'd3-geo';
import type { FeatureCollection, Feature, Geometry } from 'geojson';
import { Plus, Minus, RotateCcw } from 'lucide-react';
import { useTheme } from 'next-themes';
import { StateSalesMetric, SalesMetricType } from '../types';
import { BRAZIL_STATES_META } from '../data/brazil-states-meta';
import { formatCurrency, cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export interface StateFeatureProps {
  codarea: string;
}

export type BrazilGeoCollection = FeatureCollection<Geometry, StateFeatureProps>;
export type BrazilStateFeature = Feature<Geometry, StateFeatureProps>;

interface BrazilResponsiveCanvasMapProps {
  stateMap: Record<string, StateSalesMetric>;
  selectedMetric: SalesMetricType;
  selectedUF: string | null;
  onSelectUF: (uf: string | null) => void;
  activeRegionFilter?: string | null;
  className?: string;
}

interface Transform {
  x: number;
  y: number;
  k: number;
}

export function BrazilResponsiveCanvasMap({
  stateMap,
  selectedMetric,
  selectedUF,
  onSelectUF,
  activeRegionFilter,
  className,
}: BrazilResponsiveCanvasMapProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [geoData, setGeoData] = useState<BrazilGeoCollection | null>(null);
  const [hoveredUF, setHoveredUF] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, k: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Load IBGE TopoJSON
  useEffect(() => {
    let isMounted = true;
    async function loadMap() {
      try {
        const response = await fetch('/maps/brazil-states-topo.json');
        if (!response.ok) throw new Error('Failed to load local map mesh');
        const topo = await response.json();
        const objKey = Object.keys(topo.objects)[0];
        const geojson = topojson.feature<StateFeatureProps>(topo, topo.objects[objKey]);
        if (isMounted) {
          setGeoData(geojson as unknown as BrazilGeoCollection);
        }
      } catch (err) {
        console.error('Error loading Brazil TopoJSON:', err);
      }
    }
    loadMap();
    return () => {
      isMounted = false;
    };
  }, []);

  // Compute maximum metric value
  const metricMax = useMemo(() => {
    const values = Object.values(stateMap).map((st) => {
      if (selectedMetric === 'revenue') return st.revenue;
      if (selectedMetric === 'orders') return st.orders;
      if (selectedMetric === 'ticket') return st.avgTicket;
      return st.revenue;
    });
    return Math.max(...values, 1);
  }, [stateMap, selectedMetric]);

  // Dynamic theme-aware state colors
  const getStateColor = useCallback(
    (uf: string, isHovered: boolean, isSelected: boolean) => {
      const state = stateMap[uf];
      const val = state
        ? selectedMetric === 'revenue'
          ? state.revenue
          : selectedMetric === 'orders'
          ? state.orders
          : state.avgTicket
        : 0;

      // Dim state if region filter is active and does not match
      if (activeRegionFilter && state && state.region !== activeRegionFilter) {
        return {
          fill: isDark ? 'rgba(39, 39, 42, 0.35)' : 'rgba(244, 244, 245, 0.65)',
          stroke: isDark ? 'rgba(63, 63, 70, 0.45)' : 'rgba(212, 212, 216, 0.6)',
          lineWidth: 0.8,
        };
      }

      const ratio = Math.max(0, Math.min(1, val / metricMax));
      const intensity = Math.pow(ratio, 0.5);

      if (isSelected || isHovered) {
        return {
          fill: isDark ? 'rgba(99, 102, 241, 0.72)' : 'rgba(79, 70, 229, 0.65)',
          stroke: isDark ? '#818cf8' : '#4338ca',
          lineWidth: 2.2,
        };
      }

      if (isDark) {
        // Dark theme: zinc-900 with MoleUI indigo intensity
        const baseR = 39, baseG = 39, baseB = 42;
        const targetR = 79, targetG = 70, targetB = 229;
        const r = Math.round(baseR + (targetR - baseR) * intensity);
        const g = Math.round(baseG + (targetG - baseG) * intensity);
        const b = Math.round(baseB + (targetB - baseB) * intensity);
        return {
          fill: `rgb(${r}, ${g}, ${b})`,
          stroke: 'rgba(82, 82, 91, 0.65)',
          lineWidth: 1.0,
        };
      } else {
        // Light theme: clean zinc-100 with indigo intensity
        const baseR = 244, baseG = 244, baseB = 245;
        const targetR = 129, targetG = 140, targetB = 248;
        const r = Math.round(baseR + (targetR - baseR) * intensity);
        const g = Math.round(baseG + (targetG - baseG) * intensity);
        const b = Math.round(baseB + (targetB - baseB) * intensity);
        return {
          fill: `rgb(${r}, ${g}, ${b})`,
          stroke: 'rgba(212, 212, 216, 0.9)',
          lineWidth: 1.0,
        };
      }
    },
    [stateMap, selectedMetric, metricMax, activeRegionFilter, isDark]
  );

  // Main Canvas Render
  const renderMap = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !geoData) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const dpr = window.devicePixelRatio || 1;

    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.scale(dpr, dpr);

    const logicalWidth = width / dpr;
    const logicalHeight = height / dpr;

    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);

    const padding = 24;
    const projection = d3Geo
      .geoMercator()
      .fitExtent(
        [
          [padding, padding],
          [logicalWidth - padding, logicalHeight - padding],
        ],
        geoData
      );

    const geoPath = d3Geo.geoPath(projection, ctx);
    const centroidsByUf: Record<string, [number, number]> = {};

    // Draw state polygons
    const features = geoData.features || [];
    features.forEach((feature: BrazilStateFeature) => {
      const codarea = feature.properties?.codarea;
      const meta = BRAZIL_STATES_META[codarea];
      if (!meta) return;

      const uf = meta.uf;
      const isHovered = hoveredUF === uf;
      const isSelected = selectedUF === uf;
      const style = getStateColor(uf, isHovered, isSelected);

      ctx.beginPath();
      geoPath(feature);
      ctx.fillStyle = style.fill;
      ctx.fill();

      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.lineWidth / transform.k;
      ctx.stroke();

      const centroid = geoPath.centroid(feature);
      if (centroid && !isNaN(centroid[0]) && !isNaN(centroid[1])) {
        centroidsByUf[uf] = centroid;
      }
    });

    // Draw state abbreviation labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    features.forEach((feature: BrazilStateFeature) => {
      const codarea = feature.properties?.codarea;
      const meta = BRAZIL_STATES_META[codarea];
      if (!meta) return;

      const uf = meta.uf;
      const centroid = centroidsByUf[uf];
      if (!centroid) return;

      const isHovered = hoveredUF === uf;
      const isSelected = selectedUF === uf;

      const lx = centroid[0];
      let ly = centroid[1];
      if (uf === 'DF') ly += 3;

      ctx.font = `600 ${Math.max(9, 11 / Math.sqrt(transform.k))}px var(--font-sans, sans-serif)`;
      ctx.fillStyle = isHovered || isSelected
        ? (isDark ? '#ffffff' : '#0f172a')
        : (isDark ? '#94a3b8' : '#475569');
      ctx.fillText(uf, lx, ly);
    });

    ctx.restore();
  }, [
    geoData,
    transform,
    hoveredUF,
    selectedUF,
    getStateColor,
    isDark,
  ]);

  // Responsive ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      renderMap();
    };

    const observer = new ResizeObserver(() => {
      handleResize();
    });

    observer.observe(container);
    handleResize();

    return () => observer.disconnect();
  }, [renderMap]);

  useEffect(() => {
    renderMap();
  }, [renderMap]);

  // Detect state under cursor
  const findUFAtPoint = useCallback(
    (canvasX: number, canvasY: number): string | null => {
      if (!canvasRef.current || !geoData) return null;
      const dpr = window.devicePixelRatio || 1;

      const invX = (canvasX - transform.x) / transform.k;
      const invY = (canvasY - transform.y) / transform.k;

      const padding = 24;
      const projection = d3Geo
        .geoMercator()
        .fitExtent(
          [
            [padding, padding],
            [canvasRef.current.width / dpr - padding, canvasRef.current.height / dpr - padding],
          ],
          geoData
        );

      const [lon, lat] = projection.invert?.([invX, invY]) || [NaN, NaN];
      if (isNaN(lon) || isNaN(lat)) return null;

      const features = geoData.features || [];
      for (const feature of features) {
        if (d3Geo.geoContains(feature, [lon, lat])) {
          const codarea = feature.properties?.codarea;
          const meta = BRAZIL_STATES_META[codarea];
          return meta ? meta.uf : null;
        }
      }
      return null;
    },
    [geoData, transform]
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (isDragging) {
      setTransform((prev: Transform) => ({
        ...prev,
        x: prev.x + (e.clientX - dragStart.x),
        y: prev.y + (e.clientY - dragStart.y),
      }));
      setDragStart({ x: e.clientX, y: e.clientY });
      return;
    }

    const uf = findUFAtPoint(x, y);
    setHoveredUF(uf);
    if (uf) {
      setTooltipPos({ x: e.clientX, y: e.clientY });
    } else {
      setTooltipPos(null);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const uf = findUFAtPoint(x, y);
      onSelectUF(uf === selectedUF ? null : uf);
    }
    setIsDragging(false);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
    setHoveredUF(null);
    setTooltipPos(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const newK = Math.max(0.7, Math.min(6.0, transform.k * factor));

    setTransform((prev: Transform) => ({
      k: newK,
      x: mouseX - (mouseX - prev.x) * (newK / prev.k),
      y: mouseY - (mouseY - prev.y) * (newK / prev.k),
    }));
  };

  const hoveredState = hoveredUF ? stateMap[hoveredUF] : null;

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative w-full h-[380px] sm:h-[460px] lg:h-[500px] flex items-center justify-center bg-zinc-50/40 dark:bg-[#18181b]/40 border border-zinc-200/60 dark:border-zinc-800/60 rounded-xl overflow-hidden select-none',
        className
      )}
    >
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onWheel={handleWheel}
        className={cn(
          'w-full h-full cursor-grab active:cursor-grabbing block',
          hoveredUF && 'cursor-pointer'
        )}
      />

      {/* Floating Zoom / Reset buttons */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1 bg-white/95 dark:bg-[#18181b]/95 backdrop-blur-xs border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-1 shadow-xs z-10">
        <BareButton
          type="button"
          onClick={() => setTransform((prev: Transform) => ({ ...prev, k: Math.min(prev.k * 1.25, 6) }))}
          title="Aproximar"
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </BareButton>
        <BareButton
          type="button"
          onClick={() => setTransform((prev: Transform) => ({ ...prev, k: Math.max(prev.k * 0.8, 0.7) }))}
          title="Afastar"
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </BareButton>
        <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 my-auto" />
        <BareButton
          type="button"
          onClick={() => setTransform({ x: 0, y: 0, k: 1 })}
          title="Redefinir visualização"
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </BareButton>
      </div>

      {/* Pareto-styled Floating Tooltip */}
      {hoveredUF && hoveredState && tooltipPos && (
        <div
          className="fixed pointer-events-none z-50 transform -translate-x-1/2 -translate-y-full mb-3 bg-white/95 dark:bg-[#18181b]/95 border border-zinc-200/80 dark:border-zinc-800/80 text-foreground rounded-xl p-3 shadow-xl min-w-[210px] text-xs"
          style={{
            left: `${tooltipPos.x}px`,
            top: `${tooltipPos.y - 10}px`,
          }}
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-zinc-200/80 dark:border-zinc-800/80 mb-2">
            <div className="flex items-center gap-1.5">
              <Badge variant="secondary" size="xs" className="font-mono">
                {hoveredState.uf}
              </Badge>
              <span className="font-semibold truncate max-w-[120px]">
                {hoveredState.name}
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground">
              {hoveredState.region}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Faturamento:</span>
              <span className="font-semibold font-mono tabular-nums">
                {formatCurrency(hoveredState.revenue)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Participação:</span>
              <span className="font-medium text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
                {hoveredState.sharePercent.toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Pedidos:</span>
              <span className="font-mono tabular-nums">
                {hoveredState.orders.toLocaleString('pt-BR')} ped.
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Ticket Médio:</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(hoveredState.avgTicket)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
