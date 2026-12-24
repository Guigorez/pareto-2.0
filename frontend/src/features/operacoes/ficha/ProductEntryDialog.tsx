"use client";

import type { FormEvent } from "react";
import { ArrowRight, Info, X } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css";
import fichaStyles from "@/features/operacoes/ficha/product-ficha.module.css";
import { cn, formatNumber } from "@/lib/utils";

export interface ProductEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sku: string;
  productName: string;
  /** Mantido como prop opcional para chamadores existentes; não é usado no diálogo. */
  family?: string;
  imageUrl?: string | null;
  currentStock: number;
  /** Mantido como prop opcional para chamadores existentes; não é usado no diálogo. */
  currentCost?: number;
  quantity: string;
  unitCost: string;
  note: string;
  onQuantityChange: (value: string) => void;
  onUnitCostChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  previewWeightedCost?: number | null;
  validationError?: string | null;
  auroraZoom?: number;
}

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return currencyFormatter.format(value);
}

function parseQuantity(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function parseFinite(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

const fieldInputClass =
  "h-[38px] rounded-[8px] border-[color:var(--aurora-line)] bg-[color:var(--aurora-canvas)] px-2.5 text-[13px] font-[465] text-[color:var(--aurora-ink)] shadow-none placeholder:text-[color:var(--aurora-soft)] focus-visible:border-[color:var(--aurora-purple)] focus-visible:ring-2 focus-visible:ring-[color:var(--aurora-tint)] focus-visible:ring-offset-0 aria-invalid:border-rose-500 aria-invalid:ring-rose-500/15 aria-invalid:focus-visible:border-rose-500 dark:aria-invalid:border-rose-400";

const fieldLabelClass =
  "text-[12.5px] leading-none font-[480] text-[color:var(--aurora-muted)] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:text-[color:var(--aurora-deep)] motion-reduce:transition-none";

export function ProductEntryDialog({
  open,
  onOpenChange,
  sku,
  productName,
  imageUrl,
  currentStock,
  quantity,
  unitCost,
  note,
  onQuantityChange,
  onUnitCostChange,
  onNoteChange,
  onSubmit,
  isSubmitting = false,
  previewWeightedCost,
  validationError,
  auroraZoom,
}: ProductEntryDialogProps) {
  const parsedQty = parseQuantity(quantity);

  const trimmedQuantity = quantity.trim();
  const parsedQuantityField = parseFinite(trimmedQuantity);
  const quantityFieldInvalid =
    Boolean(validationError) &&
    (parsedQuantityField == null || parsedQuantityField <= 0);

  const trimmedUnitCost = unitCost.trim();
  const parsedCostField = parseFinite(trimmedUnitCost);
  const costFieldInvalid =
    Boolean(validationError) &&
    trimmedUnitCost !== "" &&
    (parsedCostField == null || parsedCostField < 0);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    onSubmit();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[500px] overflow-hidden rounded-[20px] border border-[color:var(--aurora-line)] bg-[color:var(--aurora-canvas)] p-0 text-[color:var(--aurora-ink)] shadow-xl sm:p-0"
        overlayClassName="bg-[#1b1627]/45 backdrop-blur-[2px]"
        style={
          auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined
        }
      >
        <div
          className={cn(styles.auroraModalInner, fichaStyles.dialogMotion)}
        >
          <div className={styles.auroraModalHeader}>
            <DialogTitle className={styles.auroraModalTitle}>
              Nova entrada
            </DialogTitle>
            <button
              type="button"
              className={styles.auroraModalClose}
              onClick={() => onOpenChange(false)}
              aria-label="Fechar"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <form
            className={cn("flex flex-col", fichaStyles.dialogStagger)}
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--aurora-line)] bg-[color:var(--aurora-panel)] px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumbnail src={imageUrl} alt={productName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-[560] text-[color:var(--aurora-ink)]">
                    {productName}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[color:var(--aurora-muted)]">
                    {sku}
                  </p>
                </div>
              </div>
              <span className={cn(styles.hubTag, styles.hubTagPlum)}>
                Local
              </span>
            </div>

            <div className="group mt-3.5 grid gap-1.5">
              <Label htmlFor="product-entry-note" className={fieldLabelClass}>
                Documento ou origem
              </Label>
              <Input
                id="product-entry-note"
                type="text"
                autoComplete="off"
                placeholder="Referência opcional"
                className={fieldInputClass}
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
              />
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <div className="group grid min-w-0 content-start gap-1.5">
                <Label
                  htmlFor="product-entry-quantity"
                  className={fieldLabelClass}
                >
                  Quantidade recebida
                </Label>
                <Input
                  id="product-entry-quantity"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  placeholder="Unidades"
                  className={cn(fieldInputClass, "tabular-nums")}
                  value={quantity}
                  onChange={(event) => onQuantityChange(event.target.value)}
                  aria-invalid={quantityFieldInvalid}
                />
              </div>

              <div className="group grid min-w-0 content-start gap-1.5">
                <Label
                  htmlFor="product-entry-unit-cost"
                  className={fieldLabelClass}
                >
                  Custo unitário (R$)
                </Label>
                <Input
                  id="product-entry-unit-cost"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Opcional"
                  className={cn(fieldInputClass, "tabular-nums")}
                  value={unitCost}
                  onChange={(event) => onUnitCostChange(event.target.value)}
                  aria-invalid={costFieldInvalid}
                />
              </div>
            </div>

            <div className={cn(fichaStyles.entryPreview, "mt-3.5")}>
              <div className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <span className="text-[color:var(--aurora-muted)]">
                  Saldo anterior
                </span>
                <span className="tabular-nums text-[color:var(--aurora-ink)]">
                  {formatNumber(currentStock)} un.
                </span>
              </div>
              <div
                style={{ borderTop: "1px solid var(--aurora-line)" }}
                aria-hidden="true"
              />
              <div className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <span className="text-[color:var(--aurora-muted)]">
                  Após a entrada
                </span>
                <b
                  key={
                    parsedQty > 0
                      ? `after-${currentStock + parsedQty}`
                      : "after-empty"
                  }
                  className={cn(
                    "font-[560] tabular-nums text-[color:var(--aurora-ink)]",
                    fichaStyles.valueSwap,
                  )}
                >
                  {parsedQty > 0
                    ? `${formatNumber(currentStock + parsedQty)} un.`
                    : "—"}
                </b>
              </div>
              {previewWeightedCost != null && parsedQty > 0 ? (
                <div className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 flex items-center justify-between gap-3 border-t border-[color:var(--aurora-line)] pb-2.5 pt-2 text-xs motion-safe:duration-[260ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
                  <span className="text-[color:var(--aurora-muted)]">
                    Novo custo médio
                  </span>
                  <span
                    key={`weighted-${previewWeightedCost}`}
                    className={cn(
                      "tabular-nums text-[color:var(--aurora-muted)]",
                      fichaStyles.valueSwap,
                    )}
                  >
                    {formatCurrency(previewWeightedCost)}
                  </span>
                </div>
              ) : null}
            </div>

            <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-[color:var(--aurora-muted)]">
              <Info
                className="mt-0.5 size-3.5 shrink-0 text-[color:var(--aurora-soft)]"
                aria-hidden="true"
              />
              <span>
                A entrada registra a movimentação no histórico e atualiza o
                saldo físico deste SKU.
              </span>
            </p>

            {validationError ? (
              <p
                role="alert"
                className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 mt-2 text-xs text-rose-600 motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none dark:text-rose-400"
              >
                {validationError}
              </p>
            ) : null}

            <div className={styles.auroraModalActions}>
              <button
                type="button"
                className={styles.plainButton}
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </button>
              <span className={styles.push} aria-hidden="true" />
              <button
                type="submit"
                className={styles.primaryButton}
                disabled={isSubmitting}
                aria-busy={isSubmitting || undefined}
              >
                Registrar entrada
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ProductEntryDialog;
