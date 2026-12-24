"use client";

import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  getAdsChannelMeta,
  type AdsChannelMeta,
  type ConsolidatedAdCampaign,
} from "./central-ads.types";

export interface AdsEditDayTarget {
  campaign: ConsolidatedAdCampaign;
  date: string; // YYYY-MM-DD
  day?: {
    date: string;
    budget: number;
    spent: number;
    revenue: number;
    impressions: number;
    clicks: number;
    add_to_cart: number;
    orders_with_ads: number;
    items_sold: number;
  } | null;
}

export interface AdsEditDaySavePayload {
  product_sku: string;
  channel: string;
  marketplace: string;
  spend_date: string;
  budget: number;
  spent: number;
  revenue: number;
  impressions: number;
  clicks: number;
  add_to_cart: number;
  orders_with_ads: number;
  items_sold: number;
}

export interface AdsEditDayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: AdsEditDayTarget | null;
  isPending?: boolean;
  auroraZoom?: number;
  onSave: (payload: AdsEditDaySavePayload) => Promise<void> | void;
}

const FIELD_LABEL_CLASS =
  "grid min-w-0 gap-[7px] text-[12.5px] font-medium text-[var(--aurora-muted,#736f7e)] dark:text-white/55";

const BOX_CLASS =
  "flex h-[39px] items-center rounded-[8px] border border-[var(--aurora-line,#eae8ee)] bg-white px-3 transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#d8d2e8] focus-within:border-[#7753d9] focus-within:shadow-[0_0_0_3px_rgba(119,83,217,0.12)] focus-within:ring-1 focus-within:ring-[#7753d9] dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20";

const INT_INPUT_CLASS =
  "h-[39px] w-full min-w-0 rounded-[8px] border border-[var(--aurora-line,#eae8ee)] bg-white px-3 text-right text-[13.5px] font-normal text-[#24212e] tabular-nums outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[#aaa6b3] hover:border-[#d8d2e8] focus:border-[#7753d9] focus:shadow-[0_0_0_3px_rgba(119,83,217,0.12)] focus:ring-1 focus:ring-[#7753d9] dark:border-white/10 dark:bg-white/[0.03] dark:text-white dark:placeholder:text-white/30 dark:hover:border-white/20";

const EASE_SMOOTH = "ease-[cubic-bezier(0.22,1,0.36,1)]";

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

function formatShortDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date
    .toLocaleDateString("pt-BR", { day: "numeric", month: "short" })
    .replace(/ de /, " ")
    .replace(/\.$/, "");
}

function formatFullDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function campaignSubtitle(campaign: ConsolidatedAdCampaign): string {
  const campaignName = campaign.campaignName.trim();
  const sku = campaign.sku.trim();
  const productName = campaign.productName.trim();
  const distinct =
    campaignName.length > 0 && foldText(campaignName) !== foldText(productName);
  return (distinct ? [campaignName, sku] : [sku]).filter(Boolean).join(" · ");
}

function formatMoneyInput(value: number | undefined | null): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return "";
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatIntInput(value: number | undefined | null): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return "";
  }
  return Math.round(value).toLocaleString("pt-BR");
}

function parsePtBrNumber(value: string): number {
  const raw = value
    .replace(/R\$\s?/gi, "")
    .replace(/\s/g, "")
    .trim();
  if (!raw) return 0;

  let normalized: string;
  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, "");
  } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
    normalized = raw;
  } else {
    return 0;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

function parseIntegerInput(value: string): number {
  return Math.round(parsePtBrNumber(value));
}

function ChannelLogo({ meta }: { meta: AdsChannelMeta }) {
  const isMl = meta.id === "ML";
  const isTiktok = meta.id === "TIKTOK";
  return (
    <span
      className={cn(
        "inline-flex size-[26px] shrink-0 items-center justify-center overflow-hidden rounded-[8px]",
        isMl && "bg-[#ffe505]",
        isTiktok && "bg-[#121119]",
      )}
      title={meta.label}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={meta.logo}
        alt=""
        className={cn("object-contain", isMl ? "size-[86%]" : "size-full")}
      />
    </span>
  );
}

interface MoneyFieldProps {
  label: string;
  value: string;
  placeholder: string;
  name: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}

function MoneyField({
  label,
  value,
  placeholder,
  name,
  autoFocus,
  onChange,
}: MoneyFieldProps) {
  return (
    <label className={FIELD_LABEL_CLASS}>
      {label}
      <span className={BOX_CLASS}>
        <span className="shrink-0 text-[12.5px] text-[#8b8794] dark:text-white/45">
          R$
        </span>
        <input
          type="text"
          name={name}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-full w-full min-w-0 bg-transparent pl-2 text-right text-[13.5px] text-[#24212e] tabular-nums outline-none placeholder:text-[#aaa6b3] dark:text-white dark:placeholder:text-white/30"
        />
      </span>
    </label>
  );
}

interface IntFieldProps {
  label: string;
  value: string;
  name: string;
  onChange: (value: string) => void;
}

function IntField({ label, value, name, onChange }: IntFieldProps) {
  return (
    <label className={FIELD_LABEL_CLASS}>
      {label}
      <input
        type="text"
        name={name}
        inputMode="numeric"
        autoComplete="off"
        placeholder="—"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={INT_INPUT_CLASS}
      />
    </label>
  );
}

interface AdsEditDayFormProps {
  target: AdsEditDayTarget;
  onClose: () => void;
  onSave: (payload: AdsEditDaySavePayload) => Promise<void> | void;
  isPending?: boolean;
}

function AdsEditDayForm({
  target,
  onClose,
  onSave,
  isPending,
}: AdsEditDayFormProps) {
  const { campaign, date, day } = target;
  const channelMeta = getAdsChannelMeta(campaign.channelId);
  const marketplace = campaign.channelLabel.trim() || channelMeta.marketplaceName;

  const [budget, setBudget] = useState(() => formatMoneyInput(day?.budget));
  const [spent, setSpent] = useState(() => formatMoneyInput(day?.spent));
  const [revenue, setRevenue] = useState(() => formatMoneyInput(day?.revenue));
  const [impressions, setImpressions] = useState(() =>
    formatIntInput(day?.impressions),
  );
  const [clicks, setClicks] = useState(() => formatIntInput(day?.clicks));
  const [addToCart, setAddToCart] = useState(() =>
    formatIntInput(day?.add_to_cart),
  );
  const [ordersWithAds, setOrdersWithAds] = useState(() =>
    formatIntInput(day?.orders_with_ads),
  );
  const [itemsSold, setItemsSold] = useState(() =>
    formatIntInput(day?.items_sold),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = submitting || Boolean(isPending);
  const productName = campaign.productName.trim() || campaign.sku;
  const subtitle = campaignSubtitle(campaign);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSave({
        product_sku: campaign.sku,
        channel: campaign.channelId,
        marketplace,
        spend_date: date,
        budget: parsePtBrNumber(budget),
        spent: parsePtBrNumber(spent),
        revenue: parsePtBrNumber(revenue),
        impressions: parseIntegerInput(impressions),
        clicks: parseIntegerInput(clicks),
        add_to_cart: parseIntegerInput(addToCart),
        orders_with_ads: parseIntegerInput(ordersWithAds),
        items_sold: parseIntegerInput(itemsSold),
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Não foi possível salvar o dia.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form noValidate className="flex flex-col gap-4 md:gap-[17px]" onSubmit={handleSubmit}>
      <div className="flex items-start justify-between gap-3 motion-safe:animate-enter-smooth motion-reduce:animate-none">
        <DialogTitle className="text-[20px] leading-none font-semibold tracking-[-0.025em] text-[#24212e] dark:text-white">
          Editar dia · {formatShortDate(date)}
        </DialogTitle>
        <button
          type="button"
          onClick={onClose}
          className="-mt-1 -mr-1 flex size-8 items-center justify-center rounded-full text-[20px] leading-none text-[#8b8794] transition-[background-color,color,rotate,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/[0.05] hover:text-[#24212e] focus-visible:ring-1 focus-visible:ring-[#7753d9] focus-visible:outline-none motion-safe:hover:rotate-90 motion-safe:active:scale-90 motion-reduce:transform-none dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
          aria-label="Fechar"
        >
          ×
        </button>
      </div>

      <div className="flex items-center gap-2.5 border-b border-[var(--aurora-line,#eae8ee)] pb-4 [animation-delay:40ms] motion-safe:animate-enter-smooth motion-reduce:animate-none">
        <ProductThumbnail
          size="sm"
          src={campaign.imageUrl}
          alt={productName}
          className="size-[36px] rounded-[8px]"
        />
        <span className="grid min-w-0 flex-1 gap-[2px]">
          <span
            title={productName}
            className="truncate text-[13.5px] font-semibold text-[#24212e] dark:text-white"
          >
            {productName}
          </span>
          {subtitle ? (
            <span className="truncate text-[12px] text-[var(--aurora-muted,#736f7e)] dark:text-white/55">
              {subtitle}
            </span>
          ) : null}
        </span>
        <ChannelLogo meta={channelMeta} />
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 [animation-delay:75ms] motion-safe:animate-enter-smooth motion-reduce:animate-none md:grid-cols-4 md:gap-x-3.5 md:gap-y-4">
        <MoneyField
          label="Orçamento"
          name="budget"
          value={budget}
          placeholder="0,00"
          autoFocus
          onChange={(value) => {
            setBudget(value);
            setError(null);
          }}
        />
        <MoneyField
          label="Gasto"
          name="spent"
          value={spent}
          placeholder="—"
          onChange={(value) => {
            setSpent(value);
            setError(null);
          }}
        />
        <MoneyField
          label="Receita Ads"
          name="revenue"
          value={revenue}
          placeholder="—"
          onChange={(value) => {
            setRevenue(value);
            setError(null);
          }}
        />
        <IntField
          label="Impressões"
          name="impressions"
          value={impressions}
          onChange={(value) => {
            setImpressions(value);
            setError(null);
          }}
        />
        <IntField
          label="Cliques"
          name="clicks"
          value={clicks}
          onChange={(value) => {
            setClicks(value);
            setError(null);
          }}
        />
        <IntField
          label="Carrinhos"
          name="add_to_cart"
          value={addToCart}
          onChange={(value) => {
            setAddToCart(value);
            setError(null);
          }}
        />
        <IntField
          label="Pedidos Ads"
          name="orders_with_ads"
          value={ordersWithAds}
          onChange={(value) => {
            setOrdersWithAds(value);
            setError(null);
          }}
        />
        <IntField
          label="Itens vendidos"
          name="items_sold"
          value={itemsSold}
          onChange={(value) => {
            setItemsSold(value);
            setError(null);
          }}
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="text-[12px] leading-snug font-medium text-red-600 [animation-delay:110ms] motion-safe:animate-enter-smooth motion-reduce:animate-none dark:text-red-400"
        >
          {error}
        </p>
      ) : (
        <p className="text-[12px] text-[var(--aurora-muted,#736f7e)] [animation-delay:110ms] motion-safe:animate-enter-smooth motion-reduce:animate-none dark:text-white/55">
          Alterações salvas diretamente para {formatFullDate(date)} no canal{" "}
          {channelMeta.label}.
        </p>
      )}

      <div className="flex items-center gap-2.5 pt-2 [animation-delay:145ms] motion-safe:animate-enter-smooth motion-reduce:animate-none md:justify-end">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="h-10 flex-1 rounded-[8px] border border-[#e5e3ea] bg-white px-4 text-[12.5px] font-medium text-[#24212e] transition-[background-color,border-color,color,box-shadow,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#f7f6fa] focus-visible:ring-1 focus-visible:ring-[#7753d9] focus-visible:outline-none motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none md:h-9 md:flex-none dark:border-white/10 dark:bg-transparent dark:text-white/80 dark:hover:bg-white/[0.06]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={busy}
          className={`group inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#7753d9] px-4 text-[12.5px] font-semibold text-white transition-[background-color,box-shadow,scale] duration-200 ${EASE_SMOOTH} hover:bg-[#6642c7] hover:shadow-[0_6px_18px_-6px_rgba(119,83,217,0.65)] focus-visible:ring-2 focus-visible:ring-[#7753d9]/40 focus-visible:outline-none motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none motion-reduce:transform-none md:h-9 md:flex-none`}
        >
          <Check
            className={`size-[15px] transition-transform duration-200 ${EASE_SMOOTH} motion-safe:group-hover:scale-110 motion-safe:group-active:scale-90`}
            aria-hidden="true"
          />
          Salvar dia
        </button>
      </div>
    </form>
  );
}

export function AdsEditDayDialog({
  open,
  onOpenChange,
  target,
  isPending,
  auroraZoom,
  onSave,
}: AdsEditDayDialogProps) {
  const formKey = target
    ? `${target.campaign.id}:${target.campaign.channelId}:${target.campaign.sku}:${target.date}:${target.day?.budget ?? ""}:${target.day?.spent ?? ""}:${target.day?.revenue ?? ""}:${target.day?.impressions ?? ""}:${target.day?.clicks ?? ""}:${target.day?.add_to_cart ?? ""}:${target.day?.orders_with_ads ?? ""}:${target.day?.items_sold ?? ""}`
    : "empty";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        overlayClassName={`bg-[#1c1828]/35 backdrop-blur-[3px] duration-300 ${EASE_SMOOTH} motion-reduce:duration-0`}
        style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
        className={`max-w-[600px] gap-0 overflow-y-auto overscroll-contain rounded-[16px] border border-black/5 bg-white p-4 text-[#24212e] shadow-2xl shadow-black/20 outline-none duration-300 ${EASE_SMOOTH} data-[state=open]:slide-in-from-bottom-1 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0 dark:border-white/10 dark:bg-[#231f33] dark:text-white md:max-w-[600px] md:px-7 md:py-6`}
      >
        {open && target ? (
          <AdsEditDayForm
            key={formKey}
            target={target}
            onClose={() => onOpenChange(false)}
            onSave={onSave}
            isPending={isPending}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
