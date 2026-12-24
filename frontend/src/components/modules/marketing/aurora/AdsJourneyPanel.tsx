"use client";

import Link from "next/link";
import { memo, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  CornerDownRight,
  Eye,
  Info,
  MousePointerClick,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import {
  ADS_CHANNELS,
  fmtInt,
  fmtMoney,
  fmtPct1,
  fmtRoas,
  getAdsChannelMeta,
  type AdsChannelId,
  type AggregatedAdsStats,
  type ConcreteAdsChannelId,
  type ConsolidatedAdCampaign,
} from "./central-ads.types";
import styles from "./central-ads.module.css";

type ChartMode = "funnel" | "channel";
type StageKey = "impressions" | "clicks" | "addToCart" | "orders";

interface StageDefinition {
  label: string;
  key: StageKey;
  icon: typeof Eye;
  hint: string;
}

const STAGES: readonly StageDefinition[] = [
  {
    label: "Impressões",
    key: "impressions",
    icon: Eye,
    hint: "Vezes em que os anúncios foram exibidos.",
  },
  {
    label: "Cliques",
    key: "clicks",
    icon: MousePointerClick,
    hint: "Cliques nos anúncios exibidos.",
  },
  {
    label: "Carrinhos",
    key: "addToCart",
    icon: ShoppingCart,
    hint: "Adições de produtos ao carrinho.",
  },
  {
    label: "Pedidos Ads",
    key: "orders",
    icon: ShoppingBag,
    hint: "Pedidos atribuídos aos anúncios.",
  },
];

const STAGE_ICON_CLASSES = [
  styles.stageIcon0,
  styles.stageIcon1,
  styles.stageIcon2,
  styles.stageIcon3,
];

const PALETTE = ["#7451da", "#9561e2", "#cf76ae", "#fe906a", "#ffbc71"] as const;
const WIND_FACTORS = [0.84, 0.39, -0.15, -0.65] as const;

function safeNumber(value: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function campaignCopy(campaign: ConsolidatedAdCampaign): {
  title: string;
  subtitle: string;
} {
  const product = campaign.productName?.trim() ?? "";
  const name = campaign.campaignName?.trim() ?? "";
  const sku = campaign.sku?.trim() ?? "";
  const title = product || name || sku || "Campanha";
  const subtitleParts: string[] = [];
  const campaignName = name && name !== title ? name : "";
  if (campaignName) subtitleParts.push(campaignName);
  if (sku && sku !== title && sku !== campaignName) subtitleParts.push(sku);
  return { title, subtitle: subtitleParts.join(" · ") };
}

function ChannelMark({ channelId }: { channelId: ConcreteAdsChannelId }) {
  const meta = getAdsChannelMeta(channelId);

  return (
    <span
      className={cn(styles.marketMark, meta.darkBg && styles.marketMarkDark)}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={meta.logo} alt="" width={20} height={20} />
    </span>
  );
}

export interface AdsJourneyPanelProps {
  campaigns: ConsolidatedAdCampaign[];
  allChannelCampaigns: ConsolidatedAdCampaign[];
  stats: AggregatedAdsStats;
  selectedChannel: AdsChannelId;
  onSelectChannel: (channel: AdsChannelId) => void;
  onOpenCampaignDetail: (campaign: ConsolidatedAdCampaign) => void;
  onResetPeriod?: () => void;
  isLoading?: boolean;
  auroraZoom?: number;
}

export const AdsJourneyPanel = memo(function AdsJourneyPanel({
  campaigns,
  allChannelCampaigns,
  stats,
  selectedChannel,
  onSelectChannel,
  onOpenCampaignDetail,
  onResetPeriod,
  isLoading = false,
  auroraZoom,
}: AdsJourneyPanelProps) {
  const [mode, setMode] = useState<ChartMode>("funnel");
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const [stageModal, setStageModal] = useState<number | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const stageListRef = useRef<HTMLDivElement>(null);
  const waveClipId = `ad-wave-${useId().replace(/:/g, "")}`;
  const inkGradId = `ad-ink-${useId().replace(/:/g, "")}`;
  const shineGradId = `ad-shine-${useId().replace(/:/g, "")}`;

  const values = useMemo(
    () => STAGES.map((stage) => safeNumber(stats[stage.key])),
    [stats],
  );

  const heights = useMemo(() => {
    const max = Math.max(1, ...values);
    return values.map((value) => (Math.log1p(value) / Math.log1p(max)) * 77);
  }, [values]);

  const wave = (factor: number) => {
    const y = (index: number) => 84 - heights[index] * factor;
    return (
      `M0 ${y(0)}H100` +
      [0, 1, 2]
        .map((index) => {
          const x = 100 + index * 200;
          return `C${x + 105} ${y(index)} ${x + 95} ${y(index + 1)} ${x + 200} ${y(index + 1)}`;
        })
        .join("") +
      "H800"
    );
  };

  const shape =
    wave(1) +
    `V${84 + heights[3]}H700` +
    [2, 1, 0]
      .map((index) => {
        const x = 100 + index * 200;
        return `C${x + 95} ${84 + heights[index + 1]} ${x + 105} ${84 + heights[index]} ${x} ${84 + heights[index]}`;
      })
      .join("") +
    "H0Z";

  const conversionRate = (index: number) =>
    values[index - 1] > 0 ? fmtPct1((values[index] / values[index - 1]) * 100) : "—";

  const ranking = useMemo(() => {
    const rows = ADS_CHANNELS.map((channel) => {
      const channelCampaigns = allChannelCampaigns.filter(
        (campaign) => campaign.channelId === channel.id,
      );
      const revenue = channelCampaigns.reduce(
        (sum, campaign) => sum + (campaign.revenue || 0),
        0,
      );
      const spend = channelCampaigns.reduce(
        (sum, campaign) => sum + (campaign.spend || 0),
        0,
      );
      const hasData = channelCampaigns.some((campaign) => campaign.hasData);
      return {
        channelId: channel.id,
        label: channel.label,
        revenue,
        spend,
        hasData,
      };
    })
      .filter((row) => row.hasData)
      .sort((a, b) => b.revenue - a.revenue);

    return rows;
  }, [allChannelCampaigns]);

  const activeStage = stageModal !== null ? STAGES[stageModal] : null;

  const stageRows = useMemo(() => {
    if (!activeStage) return [];
    return campaigns
      .filter((campaign) => campaign.hasData)
      .slice()
      .sort(
        (a, b) =>
          safeNumber(b[activeStage.key]) - safeNumber(a[activeStage.key]),
      );
  }, [activeStage, campaigns]);

  const maxRankRevenue = Math.max(1, ranking[0]?.revenue ?? 0);

  const setHovered = (index: number | null) => setHoveredStage(index);

  const handleStageListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      stageListRef.current?.querySelectorAll<HTMLButtonElement>("[data-stage-option]") ?? [],
    );
    if (buttons.length === 0) return;
    event.preventDefault();
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex < 0) {
      buttons[0]?.focus();
      return;
    }
    let nextIndex = currentIndex;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % buttons.length;
    if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    }
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = buttons.length - 1;
    buttons[nextIndex]?.focus();
  };

  return (
    <section className={styles.adFunnelPane}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Jornada dos anúncios</h2>
        <button
          type="button"
          className={cn(
            styles.chartAbout,
            "motion-safe:active:scale-90 motion-reduce:transform-none",
          )}
          onClick={() => setAboutOpen(true)}
          aria-label="Entender a amostra"
          title="Entender a amostra"
        >
          <Info size={15} aria-hidden="true" />
        </button>
        <span className={styles.push} />
        <div className={styles.choice} role="group" aria-label="Visualização da jornada">
          <button
            type="button"
            className={cn(
              styles.choiceButton,
              mode === "funnel" && styles.chosen,
              "motion-safe:active:scale-[0.96] motion-reduce:transform-none",
            )}
            aria-pressed={mode === "funnel"}
            onClick={() => setMode("funnel")}
          >
            Funil
          </button>
          <button
            type="button"
            className={cn(
              styles.choiceButton,
              mode === "channel" && styles.chosen,
              "motion-safe:active:scale-[0.96] motion-reduce:transform-none",
            )}
            aria-pressed={mode === "channel"}
            onClick={() => setMode("channel")}
          >
            Por canal
          </button>
        </div>
      </div>

      {isLoading ? (
        <div
          className={cn(
            styles.adBlank,
            "motion-safe:animate-enter-smooth motion-reduce:animate-none",
          )}
          role="status"
          aria-live="polite"
        >
          <BarChart3 size={24} aria-hidden="true" />
          <b>Carregando jornada dos anúncios</b>
        </div>
      ) : !stats.hasData ? (
        <div
          className={cn(
            styles.adBlank,
            "motion-safe:animate-enter-smooth motion-reduce:animate-none",
          )}
        >
          <BarChart3 size={24} aria-hidden="true" />
          <b>Sem resultados neste período</b>
          {onResetPeriod && (
            <button type="button" className={styles.linkAction} onClick={onResetPeriod}>
              Ver período atual
            </button>
          )}
        </div>
      ) : mode === "funnel" ? (
        <div
          className={cn(
            styles.adFlow,
            "motion-safe:animate-enter-smooth motion-reduce:animate-none",
          )}
        >
          <div className={styles.stageLabels}>
            {STAGES.map((stage, index) => {
              const Icon = stage.icon;
              return (
                <button
                  key={stage.key}
                  type="button"
                  className={cn(
                    styles.adStage,
                    STAGE_ICON_CLASSES[index],
                    "transition-[color,translate,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.97] motion-reduce:transform-none",
                    hoveredStage === index && styles.adStageHovered,
                  )}
                  onClick={() => setStageModal(index)}
                  onPointerEnter={() => setHovered(index)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(index)}
                  onBlur={() => setHovered(null)}
                  aria-label={`${stage.label}: ${fmtInt(values[index])}. ${stage.hint} Clique para detalhar por campanha.`}
                  title={`Detalhar ${stage.label} (${fmtInt(values[index])})`}
                >
                  <span>
                    <Icon size={16} aria-hidden="true" />
                    {stage.label}
                  </span>
                  <strong className="transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">
                    {fmtInt(values[index])}
                  </strong>
                </button>
              );
            })}
          </div>

          <div className={styles.river}>
            <svg
              className={styles.riverSvg}
              viewBox="0 0 800 168"
              preserveAspectRatio="none"
              role="img"
              aria-label={`Jornada dos anúncios: ${STAGES.map(
                (stage, index) => `${stage.label}: ${fmtInt(values[index])}`,
              ).join(", ")}`}
            >
              <defs>
                <linearGradient id={inkGradId}>
                  {PALETTE.map((color, index) => (
                    <stop key={color} offset={index / 4} stopColor={color} />
                  ))}
                </linearGradient>
                <linearGradient id={shineGradId} x2=".1" y2="1">
                  <stop stopColor="#fff" stopOpacity=".12" />
                  <stop offset=".65" stopColor="#fff" stopOpacity=".04" />
                  <stop offset="1" stopColor="#3d1777" stopOpacity=".18" />
                </linearGradient>
                <clipPath id={waveClipId}>
                  <path d={shape} />
                </clipPath>
              </defs>
              <g clipPath={`url(#${waveClipId})`}>
                <rect width="800" height="168" fill={`url(#${inkGradId})`} />
                <rect width="800" height="168" fill={`url(#${shineGradId})`} />
                {Array.from({ length: 17 }, (_, index) => (
                  <path
                    key={index}
                    d={wave((index - 8) / 9)}
                    stroke="#fff"
                    strokeWidth=".85"
                    strokeOpacity={index % 2 ? 0.18 : 0.32}
                    fill="none"
                  />
                ))}
                {WIND_FACTORS.map((factor, index) => (
                  <path
                    key={factor}
                    className={styles.wind}
                    d={wave(factor)}
                    stroke="white"
                    strokeWidth="1.6"
                    opacity=".69"
                    strokeLinecap="round"
                    fill="none"
                    style={{ animationDelay: `-${4 * index}s` }}
                  />
                ))}
              </g>
            </svg>

            {STAGES.map((stage, index) => (
              <button
                key={stage.key}
                type="button"
                className={cn(
                  styles.stageHit,
                  "transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                )}
                onClick={() => setStageModal(index)}
                onPointerEnter={() => setHovered(index)}
                onPointerLeave={() => setHovered(null)}
                onFocus={() => setHovered(index)}
                onBlur={() => setHovered(null)}
                aria-label={`${stage.label}: ${fmtInt(values[index])}. Ver campanhas deste estágio.`}
                title={`Ver ${stage.label} (${fmtInt(values[index])})`}
                aria-haspopup="dialog"
                tabIndex={-1}
                style={
                  hoveredStage === index
                    ? { background: "rgba(173, 153, 232, 0.06)" }
                    : undefined
                }
              />
            ))}

            {[1, 2, 3].map((index) => (
              <span
                key={index}
                className={styles.adRatio}
                style={{ left: `${index * 25}%` }}
              >
                {conversionRate(index)}
                <ArrowRight size={12} aria-hidden="true" />
              </span>
            ))}
          </div>

          <div
            className={cn(
              styles.adFlowFoot,
              "[animation-delay:220ms] motion-safe:animate-enter-smooth motion-reduce:animate-none",
            )}
          >
            <CornerDownRight size={14} aria-hidden="true" />
            <span>De clique a pedido</span>
            <b>{values[1] > 0 ? fmtPct1((values[3] / values[1]) * 100) : "—"}</b>
            <span className={styles.push} />
            <span className={styles.adScale}>Escala logarítmica</span>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            styles.adRanking,
            "motion-safe:animate-enter-smooth motion-reduce:animate-none",
          )}
        >
          {ranking.map((row) => {
            const roas = row.spend > 0 ? row.revenue / row.spend : null;
            const barWidth = Math.min(100, Math.max(0, (row.revenue / maxRankRevenue) * 100));
            return (
              <button
                key={row.channelId}
                type="button"
                className={cn(
                  styles.adRank,
                  "transition-[background-color,color,translate,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:translate-x-0.5 motion-safe:active:scale-[0.985] motion-reduce:transform-none",
                )}
                onClick={() => onSelectChannel(row.channelId)}
                aria-pressed={selectedChannel === row.channelId}
                title={`Filtrar campanhas pelo canal ${row.label}`}
              >
                <ChannelMark channelId={row.channelId} />
                <span title={row.label}>{row.label}</span>
                <span className={styles.rankBar} aria-hidden="true">
                  <span
                    className={cn(
                      styles.rankBarFill,
                      "transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    )}
                    style={{ width: `${barWidth}%` }}
                  />
                </span>
                <b>{fmtMoney(row.revenue)}</b>
                <small>{roas != null ? `${fmtRoas(roas)} ROAS` : "— ROAS"}</small>
              </button>
            );
          })}
          {selectedChannel !== "ALL" && (
            <button
              type="button"
              className={cn(
                styles.linkAction,
                "motion-safe:active:scale-[0.96] motion-reduce:transform-none",
              )}
              onClick={() => onSelectChannel("ALL")}
            >
              Ver todos os canais
            </button>
          )}
        </div>
      )}

      <Dialog
        open={stageModal !== null}
        onOpenChange={(open) => {
          if (!open) setStageModal(null);
        }}
      >
        <DialogContent
          overlayClassName="duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0"
          className="sm:max-w-md duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-1 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0"
          style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
        >
          <DialogHeader>
            <DialogTitle>
              {activeStage ? `${activeStage.label} por campanha` : "Por campanha"}
            </DialogTitle>
            <DialogDescription>{activeStage?.hint ?? ""}</DialogDescription>
          </DialogHeader>
          {stageRows.length > 0 && activeStage ? (
            <div
              ref={stageListRef}
              className={styles.adStageList}
              onKeyDown={handleStageListKeyDown}
            >
              {stageRows.map((campaign, index) => {
                const { title, subtitle } = campaignCopy(campaign);
                const stageValue = fmtInt(safeNumber(campaign[activeStage.key]));
                return (
                  <button
                    key={campaign.id}
                    type="button"
                    data-stage-option
                    className={cn(
                      styles.adStageOption,
                      "group motion-safe:animate-enter-smooth motion-safe:active:scale-[0.985] motion-reduce:animate-none",
                    )}
                    style={{ animationDelay: `${Math.min(index, 8) * 26}ms` }}
                    aria-label={`${title}${subtitle ? `, ${subtitle}` : ""}: ${stageValue} ${activeStage.label}. Abrir detalhe da campanha.`}
                    onClick={() => {
                      setStageModal(null);
                      onOpenCampaignDetail(campaign);
                    }}
                  >
                    <ChannelMark channelId={campaign.channelId} />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate" title={title}>
                        {title}
                      </span>
                      {subtitle ? (
                        <small
                          className="truncate text-xs font-normal text-muted-foreground"
                          title={subtitle}
                        >
                          {subtitle}
                        </small>
                      ) : null}
                    </span>
                    <b
                      className="tabular-nums"
                      style={{ minWidth: 64, textAlign: "right" }}
                    >
                      {stageValue}
                    </b>
                    <ChevronRight
                      size={14}
                      aria-hidden="true"
                      className="shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none"
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <p
              className={cn(
                styles.subtle,
                "motion-safe:animate-enter-smooth motion-reduce:animate-none",
              )}
            >
              Nenhuma campanha com dados neste estágio.
            </p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
        <DialogContent
          overlayClassName="duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0"
          className="sm:max-w-md duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-1 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0"
          style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
        >
          <DialogHeader>
            <DialogTitle>Jornada dos anúncios</DialogTitle>
            <DialogDescription>
              Como o rio de etapas e a escala logarítmica são calculados.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              As alturas do rio usam uma escala logarítmica para que volumes muito diferentes
              continuem visíveis no mesmo gráfico. As taxas entre etapas usam os valores reais
              de cada etapa.
            </p>
            <p>
              Os números vêm das métricas atribuídas aos anúncios no período, na ordem
              Impressões → Cliques → Carrinhos → Pedidos Ads, agregadas das campanhas
              sincronizadas dos canais selecionados.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
});

export interface AdsKpiInfoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stats: AggregatedAdsStats;
  auroraZoom?: number;
}

export const AdsKpiInfoDialog = memo(function AdsKpiInfoDialog({
  open,
  onOpenChange,
  stats,
  auroraZoom,
}: AdsKpiInfoDialogProps) {
  const hasSalesRevenue =
    stats.salesRevenue != null &&
    Number.isFinite(stats.salesRevenue) &&
    stats.salesRevenue > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0"
        className="sm:max-w-md duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-1 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0"
        style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
      >
        <DialogHeader>
          <DialogTitle>Desempenho de Ads</DialogTitle>
          <DialogDescription>
            Origem dos números e definição dos indicadores de mídia paga.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            As plataformas atribuem{" "}
            <strong className="font-semibold text-foreground">
              {stats.hasData ? fmtMoney(stats.adsRevenue) : "—"}
            </strong>{" "}
            a anúncios no período. O investimento foi de{" "}
            <strong className="font-semibold text-foreground">
              {stats.hasData ? fmtMoney(stats.spend) : "—"}
            </strong>{" "}
            para uma verba planejada de{" "}
            <strong className="font-semibold text-foreground">
              {stats.hasPlan ? fmtMoney(stats.budget) : "—"}
            </strong>
            .
          </p>
          <p>
            <strong className="font-semibold text-foreground">ROAS</strong> mede a receita
            atribuída por real investido.{" "}
            <strong className="font-semibold text-foreground">ACOS</strong> divide o
            investimento pela receita atribuída.
          </p>
          <p>
            <strong className="font-semibold text-foreground">TACOS</strong> divide o
            investimento pelo faturamento total em Vendas.{" "}
            {hasSalesRevenue
              ? `A base de vendas deste período é ${fmtMoney(stats.salesRevenue as number)}.`
              : "Não há base de vendas comparável neste recorte."}
          </p>
        </div>
        <div className="flex justify-end">
          <Link
            href="/vendas"
            className={cn(styles.linkAction, "inline-flex items-center gap-1")}
            onClick={() => onOpenChange(false)}
          >
            Ir para Vendas
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
});
