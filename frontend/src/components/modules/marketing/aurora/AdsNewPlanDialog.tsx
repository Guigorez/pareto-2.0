"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, ChevronDown, Info, Loader2, Package, Plus, Search } from "lucide-react";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import styles from "./central-ads.module.css";
import type { ProductProfileCatalogItem } from "@/hooks/use-product-profile";
import {
  getAdsChannelMeta,
  type AdsChannelMeta,
  type ConcreteAdsChannelId,
} from "./central-ads.types";

const PLAN_CHANNEL_ORDER: readonly ConcreteAdsChannelId[] = [
  "ML",
  "SHOPEE",
  "AMAZON",
  "TIKTOK",
  "MAGALU",
];

const DURATION_OPTIONS = [
  { value: 1, label: "Um dia" },
  { value: 3, label: "3 dias" },
  { value: 7, label: "Uma semana" },
  { value: 14, label: "14 dias" },
  { value: 30, label: "30 dias" },
] as const;

const FIELD_LABEL_CLASS =
  "grid min-w-0 gap-[7px] text-[12.5px] font-medium text-[var(--aurora-muted,#736f7e)]";

const INPUT_CLASS =
  "h-[40px] w-full min-w-0 rounded-[10px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#ffffff)] px-3 text-[13.5px] font-normal text-[var(--aurora-ink,#24212e)] outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[var(--aurora-muted,#736f7e)] placeholder:opacity-60 focus:border-[var(--aurora-purple,#7753d9)] focus:ring-1 focus:ring-[var(--aurora-purple,#7753d9)] motion-reduce:transition-none";

const POPOVER_CONTENT_CLASS =
  "z-[80] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-panel,#fcfbfd)] p-0 text-[var(--aurora-ink,#24212e)] shadow-xl duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0";

export interface AdsNewPlanSubmitPayload {
  campaignName: string;
  productSku: string;
  channel: ConcreteAdsChannelId;
  startDate: string;
  durationDays: number;
  budget: number;
}

interface AdsNewPlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDate?: string | null;
  initialChannel?: ConcreteAdsChannelId | null;
  initialSku?: string | null;
  initialBudget?: number | null;
  auroraZoom?: number;
  catalog: ProductProfileCatalogItem[];
  onSubmit: (payload: AdsNewPlanSubmitPayload) => Promise<void> | void;
  isSubmitting?: boolean;
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function todayIso(): string {
  return isoDate(new Date());
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

function mondayOfIso(value: string): string {
  const date = parseIsoDate(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.getDay();
  date.setDate(date.getDate() - day + (day === 0 ? -6 : 1));
  return isoDate(date);
}

function formatWeekRange(startIso: string): string {
  const monday = mondayOfIso(startIso);
  const start = parseIsoDate(monday);
  if (Number.isNaN(start.getTime())) return "—";
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const format = (date: Date) =>
    date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${format(start)} – ${format(end)}`;
}

function formatShortDate(date: Date): string {
  return date
    .toLocaleDateString("pt-BR", { day: "numeric", month: "short" })
    .replace(/ de /, " ")
    .replace(/\.$/, "");
}

function parseBudgetInput(value: string): number {
  const raw = value
    .replace(/R\$\s?/gi, "")
    .replace(/\s/g, "")
    .trim();
  if (!raw) return Number.NaN;

  let normalized: string;
  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, "");
  } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
    normalized = raw;
  } else {
    return Number.NaN;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  return `R$ ${safe.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatBudgetInput(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return "";
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function foldText(value: string): string {
  return value
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function cleanName(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function firstImageUrl(value: string | null | undefined): string | null {
  const raw = value ? value.split(",")[0].trim() : "";
  return raw.length > 0 ? raw : null;
}

interface PlanProduct {
  key: string;
  sku: string;
  name: string;
  hasDistinctName: boolean;
  image: string | null;
  rank: number;
}

function resolveDescriptiveName(
  items: Array<string | null | undefined>,
  sku: string,
): string | null {
  for (const raw of items) {
    const name = cleanName(raw);
    if (name.length > 0 && foldText(name) !== foldText(sku)) return name;
  }
  return null;
}

function normalizePlanCatalog(catalog: ProductProfileCatalogItem[]): PlanProduct[] {
  const byKey = new Map<string, PlanProduct>();

  for (const item of catalog) {
    const sku = cleanName(item.product_sku);
    if (!sku) continue;
    const key = foldText(sku);
    const descriptive = resolveDescriptiveName([item.display_name, item.erp_name], sku);
    const image = firstImageUrl(item.image_url);
    const existing = byKey.get(key);

    if (!existing) {
      byKey.set(key, {
        key,
        sku,
        name: descriptive ?? sku,
        hasDistinctName: Boolean(descriptive),
        image,
        rank: 0,
      });
      continue;
    }

    if (!existing.hasDistinctName && descriptive) {
      existing.name = descriptive;
      existing.hasDistinctName = true;
    }
    if (!existing.image && image) {
      existing.image = image;
    }
  }

  const products = Array.from(byKey.values());
  for (const product of products) {
    // Nome descritivo primeiro; dentro de cada grupo, quem tem imagem real.
    product.rank = (product.hasDistinctName ? 0 : 2) + (product.image ? 0 : 1);
  }
  products.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }) ||
      a.sku.localeCompare(b.sku, "pt-BR", { sensitivity: "base" }),
  );
  return products;
}

function MarketplaceLogo({ meta }: { meta: AdsChannelMeta }) {
  return (
    <span
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center overflow-hidden rounded-[4px]",
        meta.darkBg && "bg-[#121119]",
      )}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={meta.logo} alt="" className="size-full object-contain" />
    </span>
  );
}

interface AdsNewPlanFormProps {
  initialDate: string;
  initialChannel: ConcreteAdsChannelId;
  initialSku?: string | null;
  initialBudget?: number | null;
  catalog: ProductProfileCatalogItem[];
  onClose: () => void;
  onSubmit: (payload: AdsNewPlanSubmitPayload) => Promise<void> | void;
  isSubmitting?: boolean;
}

function AdsNewPlanForm({
  initialDate,
  initialChannel,
  initialSku,
  initialBudget,
  catalog,
  onClose,
  onSubmit,
  isSubmitting,
}: AdsNewPlanFormProps) {
  const [campaignName, setCampaignName] = useState("");
  const [productSku, setProductSku] = useState(() => cleanName(initialSku));
  const [channel, setChannel] = useState<ConcreteAdsChannelId>(initialChannel);
  const [startDate, setStartDate] = useState(initialDate);
  const [durationDays, setDurationDays] = useState<number>(1);
  const [durationOpen, setDurationOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState(() => formatBudgetInput(initialBudget));
  const [error, setError] = useState<string | null>(null);
  const [productOpen, setProductOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const channelMetas = useMemo(
    () => PLAN_CHANNEL_ORDER.map((id) => getAdsChannelMeta(id)),
    [],
  );

  const products = useMemo(() => normalizePlanCatalog(catalog), [catalog]);

  const effectiveSku = productSku || products[0]?.sku || "";
  const selectedProduct =
    products.find((product) => product.sku === effectiveSku) ??
    products.find((product) => product.key === foldText(effectiveSku)) ??
    null;
  const resolvedSku = selectedProduct?.sku ?? effectiveSku;

  const normalizedSearch = foldText(productSearch);
  const filteredProducts = useMemo(() => {
    if (!normalizedSearch) return products;
    return products.filter((product) =>
      `${foldText(product.name)} ${foldText(product.sku)}`.includes(normalizedSearch),
    );
  }, [normalizedSearch, products]);

  const currentDurationOption =
    DURATION_OPTIONS.find((option) => option.value === durationDays) ?? DURATION_OPTIONS[0];

  const parsedBudget = parseBudgetInput(budgetInput);
  const summaryBudget = Number.isFinite(parsedBudget) ? Math.max(0, parsedBudget) : 0;

  const intervalLabel = useMemo(() => {
    if (!startDate) return "Escolha a data inicial";
    const start = parseIsoDate(startDate);
    if (Number.isNaN(start.getTime())) return "Escolha a data inicial";
    if (durationDays <= 1) return formatShortDate(start);
    const end = new Date(start);
    end.setDate(end.getDate() + durationDays - 1);
    return `${formatShortDate(start)} – ${formatShortDate(end)}`;
  }, [durationDays, startDate]);

  const weekLabel = useMemo(
    () => formatWeekRange(startDate || initialDate),
    [initialDate, startDate],
  );

  const busy = submitting || Boolean(isSubmitting);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = campaignName.trim();
    if (!trimmedName) {
      setError("Dê um nome à campanha.");
      return;
    }
    if (!resolvedSku) {
      setError("Selecione um produto do catálogo para o plano.");
      return;
    }
    if (!startDate) {
      setError("Informe a data inicial.");
      return;
    }
    const rawBudget = budgetInput.trim();
    const budget = parseBudgetInput(budgetInput);
    if (!rawBudget || !Number.isFinite(budget)) {
      setError("Informe um orçamento válido (ex.: 1200,50 ou 1200.50).");
      return;
    }
    if (budget <= 0) {
      setError("O orçamento deve ser maior que zero.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        campaignName: trimmedName,
        productSku: resolvedSku,
        channel,
        startDate,
        durationDays,
        budget,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Não foi possível salvar o plano semanal.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form noValidate className={cn("flex flex-col gap-4 md:gap-[17px]", styles.dialogRise)} onSubmit={handleSubmit}>
      <div className="flex items-start justify-between gap-3">
        <DialogTitle className="text-[20px] font-semibold leading-none tracking-[-0.025em] text-[var(--aurora-ink,#24212e)]">
          Planejar campanha
        </DialogTitle>
        <button
          type="button"
          onClick={onClose}
          className="-mr-1 -mt-1 flex size-8 items-center justify-center rounded-full text-[20px] leading-none text-[var(--aurora-muted,#736f7e)] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover,#f6f5fa)] hover:text-[var(--aurora-ink,#24212e)] motion-safe:active:scale-90 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--aurora-purple,#7753d9)]"
          aria-label="Fechar"
        >
          ×
        </button>
      </div>

      <label className={FIELD_LABEL_CLASS}>
        Nome da campanha
        <input
          type="text"
          name="campaign"
          maxLength={60}
          autoComplete="off"
          placeholder="Ex. Linha de escritório"
          value={campaignName}
          onChange={(event) => {
            setCampaignName(event.target.value);
            setError(null);
          }}
          className={INPUT_CLASS}
        />
      </label>

      <div className={FIELD_LABEL_CLASS}>
        <span id="ads-plan-product-label">Produto</span>
        <Popover
          modal={false}
          open={productOpen}
          onOpenChange={(open) => {
            setProductOpen(open);
            if (!open) setProductSearch("");
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              role="combobox"
              aria-expanded={productOpen}
              aria-haspopup="listbox"
              aria-controls="ads-plan-product-options"
              aria-labelledby="ads-plan-product-label"
              className={cn(
                "flex h-[47px] w-full min-w-0 items-center gap-2.5 rounded-[10px] border bg-[var(--aurora-canvas,#ffffff)] px-2.5 pr-3 text-left outline-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.995] motion-reduce:transition-none",
                productOpen
                  ? "border-[var(--aurora-purple,#7753d9)] ring-1 ring-[var(--aurora-purple,#7753d9)]"
                  : "border-[var(--aurora-line,#eae8ee)] hover:border-[var(--aurora-purple,#7753d9)]/45 focus-visible:border-[var(--aurora-purple,#7753d9)] focus-visible:ring-1 focus-visible:ring-[var(--aurora-purple,#7753d9)]",
              )}
            >
              {selectedProduct ? (
                <>
                  <ProductThumbnail
                    size="sm"
                    src={selectedProduct.image}
                    alt={selectedProduct.name}
                    className="size-[31px] rounded-lg border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-panel,#fcfbfd)] text-[var(--aurora-muted,#736f7e)]"
                    fallbackIcon={
                      <Package
                        className="size-4 text-[var(--aurora-muted,#736f7e)]"
                        aria-hidden="true"
                      />
                    }
                  />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-[var(--aurora-ink,#24212e)]">
                    {selectedProduct.hasDistinctName ? (
                      <>
                        <span className="font-medium">{selectedProduct.name}</span>
                        <span className="text-[var(--aurora-muted,#736f7e)]">
                          {" "}
                          · {selectedProduct.sku}
                        </span>
                      </>
                    ) : (
                      <span className="font-medium">{selectedProduct.sku}</span>
                    )}
                  </span>
                </>
              ) : (
                <>
                  <span className="flex size-[31px] shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-panel,#fcfbfd)] text-[var(--aurora-muted,#736f7e)]">
                    <Package className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="flex-1 truncate text-[13.5px] text-[var(--aurora-muted,#736f7e)]">
                    Selecione um produto do catálogo
                  </span>
                </>
              )}
              <ChevronDown
                className={cn(
                  "size-[15px] shrink-0 text-[var(--aurora-muted,#736f7e)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  productOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={6}
            className={cn(
              POPOVER_CONTENT_CLASS,
              "w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] min-w-0 md:min-w-[320px]",
            )}
          >
            <div className="border-b border-[var(--aurora-line,#eae8ee)] p-2">
              <div className="flex h-9 items-center gap-2 rounded-lg border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#ffffff)] px-2.5 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:border-[var(--aurora-purple,#7753d9)] focus-within:ring-1 focus-within:ring-[var(--aurora-purple,#7753d9)] motion-reduce:transition-none">
                <Search
                  className="size-3.5 shrink-0 text-[var(--aurora-muted,#736f7e)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Buscar produto ou SKU"
                  aria-label="Buscar produto ou SKU"
                  autoComplete="off"
                  className="h-full w-full min-w-0 bg-transparent text-[13px] text-[var(--aurora-ink,#24212e)] outline-none placeholder:text-[var(--aurora-muted,#736f7e)] placeholder:opacity-60"
                />
              </div>
            </div>
            <div
              id="ads-plan-product-options"
              role="listbox"
              aria-labelledby="ads-plan-product-label"
              className="max-h-[240px] overflow-y-auto overscroll-contain p-1.5"
              onWheel={(event) => event.stopPropagation()}
            >
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => {
                  const selected = product.sku === resolvedSku;
                  return (
                    <button
                      key={product.key}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setProductSku(product.sku);
                        setProductOpen(false);
                        setProductSearch("");
                        setError(null);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transition-none",
                        selected
                          ? "bg-[var(--aurora-tint,#f0ebff)] text-[var(--aurora-deep,#6842c2)]"
                          : "text-[var(--aurora-ink,#24212e)] hover:bg-[var(--aurora-hover,#f6f5fa)]",
                      )}
                    >
                      <ProductThumbnail
                        size="sm"
                        src={product.image}
                        alt={product.name}
                        className="size-[31px] rounded-lg border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-panel,#fcfbfd)] text-[var(--aurora-muted,#736f7e)]"
                        fallbackIcon={
                          <Package
                            className="size-4 text-[var(--aurora-muted,#736f7e)]"
                            aria-hidden="true"
                          />
                        }
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium">
                          {product.hasDistinctName ? product.name : product.sku}
                        </span>
                        {product.hasDistinctName ? (
                          <span className="block truncate text-[11px] text-[var(--aurora-muted,#736f7e)]">
                            {product.sku}
                          </span>
                        ) : null}
                      </span>
                      {selected ? (
                        <Check className={cn("size-3.5 shrink-0", styles.dialogPop)} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })
              ) : (
                <p className="px-3 py-6 text-center text-[12.5px] text-[var(--aurora-muted,#736f7e)]">
                  Nenhum produto encontrado.
                </p>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <fieldset className="min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 text-[12.5px] font-medium text-[var(--aurora-muted,#736f7e)]">
          Canal
        </legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-[1.35fr_1fr_1fr_1fr_1fr]">
          {channelMetas.map((meta) => {
            const selected = channel === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                aria-pressed={selected}
                title={meta.label}
                onClick={() => {
                  setChannel(meta.id);
                  setError(null);
                }}
                className={cn(
                  "flex h-[42px] min-w-0 items-center justify-center gap-1.5 rounded-[10px] border px-2.5 text-[12px] font-medium leading-none tracking-[-0.01em] whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.97] motion-reduce:transition-none last:col-span-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--aurora-purple,#7753d9)] md:h-[40px] md:text-[11.5px] md:last:col-span-1",
                  selected
                    ? "border-[var(--aurora-purple,#7753d9)] bg-[var(--aurora-tint,#f0ebff)] text-[var(--aurora-deep,#6842c2)] shadow-[0_1px_2px_rgba(33,30,48,0.06)]"
                    : "border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#ffffff)] text-[var(--aurora-ink,#24212e)] hover:bg-[var(--aurora-hover,#f6f5fa)]",
                )}
              >
                <MarketplaceLogo meta={meta} />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.1fr_1fr_1.1fr]">
        <label className={cn(FIELD_LABEL_CLASS, "col-span-2 md:col-span-1")}>
          Início
          <input
            type="date"
            name="start"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              setError(null);
            }}
            className={cn(
              INPUT_CLASS,
              "h-[40px] rounded-[10px] [color-scheme:light] dark:[color-scheme:dark]",
            )}
          />
        </label>

        <div className={FIELD_LABEL_CLASS}>
          <span id="ads-plan-duration-label">Duração</span>
          <Popover
            modal={false}
            open={durationOpen}
            onOpenChange={setDurationOpen}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                role="combobox"
                aria-expanded={durationOpen}
                aria-haspopup="listbox"
                aria-controls="ads-plan-duration-options"
                aria-labelledby="ads-plan-duration-label"
                className={cn(
                  "flex h-[40px] w-full min-w-0 items-center justify-between gap-2 rounded-[10px] border bg-[var(--aurora-canvas,#ffffff)] px-3 text-left text-[13.5px] font-normal text-[var(--aurora-ink,#24212e)] outline-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.995] motion-reduce:transition-none",
                  durationOpen
                    ? "border-[var(--aurora-purple,#7753d9)] ring-1 ring-[var(--aurora-purple,#7753d9)]"
                    : "border-[var(--aurora-line,#eae8ee)] hover:border-[var(--aurora-purple,#7753d9)]/45 focus-visible:border-[var(--aurora-purple,#7753d9)] focus-visible:ring-1 focus-visible:ring-[var(--aurora-purple,#7753d9)]",
                )}
              >
                <span className="truncate">{currentDurationOption.label}</span>
                <ChevronDown
                  className={cn(
                    "size-[15px] shrink-0 text-[var(--aurora-muted,#736f7e)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    durationOpen && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={6}
              className={cn(
                POPOVER_CONTENT_CLASS,
                "w-[var(--radix-popover-trigger-width)] min-w-[150px] p-1.5",
              )}
            >
              <div
                id="ads-plan-duration-options"
                role="listbox"
                aria-labelledby="ads-plan-duration-label"
                className="grid gap-0.5"
              >
                {DURATION_OPTIONS.map((option) => {
                  const selected = durationDays === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setDurationDays(option.value);
                        setDurationOpen(false);
                        setError(null);
                      }}
                      className={cn(
                        "flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[12.5px] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--aurora-purple,#7753d9)]",
                        selected
                          ? "bg-[var(--aurora-tint,#f0ebff)] font-semibold text-[var(--aurora-deep,#6842c2)]"
                          : "text-[var(--aurora-ink,#24212e)] hover:bg-[var(--aurora-hover,#f6f5fa)]",
                      )}
                    >
                      <span>{option.label}</span>
                      {selected ? (
                        <Check className={cn("size-3.5 shrink-0", styles.dialogPop)} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <label className={FIELD_LABEL_CLASS}>
          Orçamento total
          <span className="flex h-[40px] items-center rounded-[10px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#ffffff)] px-3 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:border-[var(--aurora-purple,#7753d9)] focus-within:ring-1 focus-within:ring-[var(--aurora-purple,#7753d9)] motion-reduce:transition-none">
            <span className="shrink-0 text-[12.5px] text-[var(--aurora-muted,#736f7e)]">
              R$
            </span>
            <input
              type="text"
              name="budget"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              value={budgetInput}
              onChange={(event) => {
                setBudgetInput(event.target.value);
                setError(null);
              }}
              className="h-full w-full min-w-0 bg-transparent pl-2 text-right text-[13.5px] text-[var(--aurora-ink,#24212e)] tabular-nums outline-none placeholder:text-[var(--aurora-muted,#736f7e)] placeholder:opacity-60"
            />
          </span>
        </label>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-tint,#f0ebff)] px-4 py-3 transition-[background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
        <span className="min-w-0 truncate text-[12.5px] font-medium text-[var(--aurora-deep,#6842c2)]">
          {intervalLabel}
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-[13px] font-semibold text-[var(--aurora-ink,#24212e)] tabular-nums">
            {formatCurrency(summaryBudget)}
          </span>
          {durationDays > 1 ? (
            <span className="text-[11px] font-medium text-[var(--aurora-muted,#736f7e)] tabular-nums">
              {formatCurrency(summaryBudget / durationDays)}/dia
            </span>
          ) : null}
        </span>
      </div>

      <div className="flex flex-col gap-3 pt-2 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          {error ? (
            <p
              role="alert"
              className="flex items-start gap-1.5 text-[12px] leading-snug font-medium text-red-600 dark:text-red-400"
            >
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-[12px] text-[var(--aurora-muted,#736f7e)]">
              <Info className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Salvo na semana de {weekLabel}</span>
            </p>
          )}
        </div>
        <div className="flex w-full shrink-0 items-center gap-2 md:w-auto">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-10 flex-1 rounded-[10px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#ffffff)] px-4 text-[12.5px] font-medium text-[var(--aurora-ink,#24212e)] transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover,#f6f5fa)] motion-safe:active:scale-[0.98] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--aurora-purple,#7753d9)] disabled:cursor-not-allowed disabled:opacity-50 md:h-[38px] md:flex-none"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--aurora-purple,#7753d9)] px-4 text-[12.5px] font-semibold text-white transition-[background-color,color,box-shadow,transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-deep,#6842c2)] motion-safe:active:scale-[0.98] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple,#7753d9)]/40 disabled:cursor-not-allowed disabled:opacity-60 md:h-[38px] md:flex-none dark:bg-[var(--aurora-purple,#b095ff)] dark:text-[#221a3a] dark:hover:bg-[var(--aurora-deep,#c3aafa)]"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="size-4" aria-hidden="true" />
            )}
            {busy ? "Salvando..." : "Criar plano"}
          </button>
        </div>
      </div>
    </form>
  );
}

export function AdsNewPlanDialog({
  open,
  onOpenChange,
  initialDate,
  initialChannel,
  initialSku,
  initialBudget,
  auroraZoom,
  catalog,
  onSubmit,
  isSubmitting,
}: AdsNewPlanDialogProps) {
  const resolvedDate = initialDate || todayIso();
  const resolvedChannel: ConcreteAdsChannelId = initialChannel ?? "SHOPEE";
  const resolvedSku = initialSku ?? null;
  const resolvedBudget =
    typeof initialBudget === "number" && Number.isFinite(initialBudget) && initialBudget > 0
      ? initialBudget
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        overlayClassName="bg-[#1c1828]/35 backdrop-blur-[3px]"
        style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
        className="max-w-[600px] gap-0 overflow-y-auto overscroll-contain rounded-[16px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#ffffff)] p-4 text-[var(--aurora-ink,#24212e)] shadow-2xl shadow-black/20 outline-none duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 md:max-w-[600px] md:px-[28px] md:py-[26px]"
      >
        {open ? (
          <AdsNewPlanForm
            key={`${resolvedDate}:${resolvedChannel}:${resolvedSku ?? ""}:${resolvedBudget ?? ""}`}
            initialDate={resolvedDate}
            initialChannel={resolvedChannel}
            initialSku={resolvedSku}
            initialBudget={resolvedBudget}
            catalog={catalog}
            onClose={() => onOpenChange(false)}
            onSubmit={onSubmit}
            isSubmitting={isSubmitting}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
