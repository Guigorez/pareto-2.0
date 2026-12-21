"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  CalendarDays,
  ChartLine,
  ChevronDown,
  Equal,
  Pause,
  Pencil,
  Plus,
  TrendingUp,
} from "lucide-react";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { AdsEditDayTarget } from "@/components/modules/marketing/aurora/AdsEditDayDialog";
import {
  CAMPAIGN_ACTION_OPTIONS,
  fmtInt,
  fmtMoney,
  fmtPct1,
  fmtRoas,
  getAdsChannelMeta,
  type CampaignActionStatus,
  type ConcreteAdsChannelId,
  type ConsolidatedAdCampaign,
} from "./central-ads.types";
import styles from "./central-ads.module.css";

export interface AdsCampaignDetailViewProps {
  campaign: ConsolidatedAdCampaign;
  action: CampaignActionStatus;
  onActionChange: (key: string, action: CampaignActionStatus) => void;
  onPlanAnother: (prefill?: {
    sku?: string;
    channel?: ConcreteAdsChannelId;
    date?: string;
  }) => void;
  onOpenWeeklyBudget: () => void;
  onEditDay?: (target: AdsEditDayTarget) => void;
}

const ACTION_LABEL: Record<CampaignActionStatus, string> = {
  keep: "Manter",
  scale: "Escalar",
  optimize: "Otimizar",
  reduce: "Reduzir",
  pause: "Pausar",
};

function actionLabel(action: CampaignActionStatus): string {
  return (
    CAMPAIGN_ACTION_OPTIONS.find((option) => option.id === action)?.label ??
    ACTION_LABEL[action] ??
    action
  );
}

function actionIconElement(action: CampaignActionStatus, className: string) {
  if (action === "scale") return <TrendingUp className={className} aria-hidden="true" />;
  if (action === "optimize") return <ArrowUpRight className={className} aria-hidden="true" />;
  if (action === "reduce") return <ArrowDownRight className={className} aria-hidden="true" />;
  if (action === "pause") return <Pause className={className} aria-hidden="true" />;
  return <Equal className={className} aria-hidden="true" />;
}

function actionClass(action: CampaignActionStatus): string {
  if (action === "scale") return styles.actScale;
  if (action === "optimize") return styles.actOptimize;
  if (action === "reduce") return styles.actReduce;
  if (action === "pause") return styles.actPause;
  return styles.actKeep;
}

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatDayLabel(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date
    .toLocaleDateString("pt-BR", { day: "numeric", month: "short" })
    .replace(".", "");
}

function campaignSubtitle(campaign: ConsolidatedAdCampaign): string {
  const campaignName = campaign.campaignName.trim();
  const productName = campaign.productName.trim();
  const sku = campaign.sku.trim();
  const distinct =
    campaignName.length > 0 && foldText(campaignName) !== foldText(productName);
  const parts = distinct ? [productName, sku] : [sku];
  return parts.filter(Boolean).join(" · ");
}

function CampaignDetailActionMenu({
  campaign,
  status,
  onActionChange,
}: {
  campaign: ConsolidatedAdCampaign;
  status: CampaignActionStatus;
  onActionChange: (key: string, action: CampaignActionStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = `Ação de ${campaign.campaignName || campaign.productName}: ${actionLabel(status)}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(styles.adAction, actionClass(status))}
          title={`${label} (alterar)`}
          aria-label={`${label}. Alterar ação`}
        >
          {actionIconElement(status, "size-3")}
          {actionLabel(status)}
          <ChevronDown className="size-3" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-52 p-1.5">
        <div
          className="flex flex-col gap-0.5"
          role="menu"
          aria-label={`Ações para ${campaign.campaignName || campaign.productName}`}
        >
          {CAMPAIGN_ACTION_OPTIONS.map((option) => {
            const selected = option.id === status;
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted",
                  selected && "bg-muted/70 text-foreground",
                )}
                onClick={() => {
                  onActionChange(campaign.id, option.id);
                  setOpen(false);
                }}
              >
                <span
                  className={cn(
                    "inline-flex size-5 items-center justify-center rounded-md",
                    actionClass(option.id),
                  )}
                  aria-hidden="true"
                >
                  {actionIconElement(option.id, "size-3")}
                </span>
                <span className="flex-1">{option.label}</span>
                {selected ? <span aria-hidden="true">•</span> : null}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AdsCampaignDetailView({
  campaign,
  action,
  onActionChange,
  onPlanAnother,
  onOpenWeeklyBudget,
  onEditDay,
}: AdsCampaignDetailViewProps) {
  const channelMeta = getAdsChannelMeta(campaign.channelId);
  const channelName = campaign.channelLabel.trim() || channelMeta.label;
  const title = campaign.campaignName.trim() || campaign.productName;
  const subtitle = campaignSubtitle(campaign);

  return (
    <section className={styles.adDetail}>
      <div className={styles.detailHeading}>
        <div className={styles.detailDrawing}>
          <ProductThumbnail
            src={campaign.imageUrl}
            alt={campaign.productName}
            size="md"
          />
        </div>
        <div className={styles.detailHeadingCopy}>
          <h2>{title}</h2>
          <small>{subtitle}</small>
        </div>
        <span className={styles.push} />
        <span className={styles.marketTitle} title={channelName}>
          <span
            className={cn(
              "inline-flex size-[26px] shrink-0 items-center justify-center overflow-hidden rounded-[8px]",
              channelMeta.darkBg && "bg-zinc-900",
            )}
            aria-hidden="true"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={channelMeta.logo} alt="" className="size-full object-contain" />
          </span>
          {channelName}
        </span>
        <CampaignDetailActionMenu
          campaign={campaign}
          status={action}
          onActionChange={onActionChange}
        />
      </div>

      <div className={styles.detailKpis}>
        <div className={styles.adKpi}>
          <span>Orçamento</span>
          <strong>{campaign.budget > 0 ? fmtMoney(campaign.budget) : "—"}</strong>
        </div>
        <div className={styles.adKpi}>
          <span>Investimento</span>
          <strong>{fmtMoney(campaign.spend)}</strong>
        </div>
        <div className={styles.adKpi}>
          <span>Receita Ads</span>
          <strong>{fmtMoney(campaign.revenue)}</strong>
        </div>
        <div className={styles.adKpi}>
          <span>ROAS</span>
          <strong>{campaign.roas != null ? fmtRoas(campaign.roas) : "—"}</strong>
        </div>
        <div className={styles.adKpi}>
          <span>ACOS</span>
          <strong>{campaign.acos != null ? fmtPct1(campaign.acos) : "—"}</strong>
        </div>
        <div className={styles.adKpi}>
          <span>TACOS</span>
          <strong>{campaign.tacos != null ? fmtPct1(campaign.tacos) : "—"}</strong>
        </div>
      </div>

      <div className={styles.detailStrip}>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>Resultados por dia</h3>
          <span className={styles.push} />
          <button
            type="button"
            className={styles.plainButton}
            onClick={() =>
              onPlanAnother({ sku: campaign.sku, channel: campaign.channelId })
            }
          >
            <Plus size={15} aria-hidden="true" />
            Planejar outra campanha
          </button>
        </div>

        <div className={styles.detailTable}>
          <div className={cn(styles.detailRow, styles.detailHead)}>
            <span>Dia</span>
            <span>Orçamento</span>
            <span>Gasto</span>
            <span>Impressões</span>
            <span>Cliques</span>
            <span>Carrinhos</span>
            <span>Pedidos</span>
            <span>Receita Ads</span>
            <span aria-hidden="true" />
          </div>
          {campaign.days.length === 0 ? (
            <div className={styles.noResults}>Sem resultados neste período.</div>
          ) : (
            campaign.days.map((day) => (
              <button
                key={day.date}
                type="button"
                className={styles.detailRow}
                title={`Editar ${formatDayLabel(day.date)}`}
                onClick={() => onEditDay?.({ campaign, date: day.date, day })}
              >
                <b>{formatDayLabel(day.date)}</b>
                <span>{fmtMoney(day.budget ?? 0)}</span>
                <span>{fmtMoney(day.spent ?? 0)}</span>
                <span>{fmtInt(day.impressions ?? 0)}</span>
                <span>{fmtInt(day.clicks ?? 0)}</span>
                <span>{fmtInt(day.add_to_cart ?? 0)}</span>
                <span>{fmtInt(day.orders_with_ads ?? 0)}</span>
                <b>{fmtMoney(day.revenue ?? 0)}</b>
                <Pencil size={14} aria-hidden="true" />
              </button>
            ))
          )}
        </div>
      </div>

      <div className={styles.adBridges}>
        <button
          type="button"
          className={styles.linkAction}
          onClick={onOpenWeeklyBudget}
        >
          <CalendarDays size={16} aria-hidden="true" />
          Orçamento semanal
        </button>
        <span className={styles.push} />
        <Link href="/vendas" className={cn(styles.plainButton, "no-underline")}>
          <ChartLine size={16} aria-hidden="true" />
          Ver em Vendas
        </Link>
        <Link
          href={`/vendas/viabilidade-margem?sku=${encodeURIComponent(campaign.sku)}`}
          className={cn(styles.primaryButton, "no-underline")}
        >
          <Calculator size={16} aria-hidden="true" />
          Simular margem
        </Link>
      </div>
    </section>
  );
}
