"use client";

import { Info, X } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css";
import fichaStyles from "@/features/operacoes/ficha/product-ficha.module.css";
import { cn, formatNumber } from "@/lib/utils";

export interface ProductCountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sku: string;
  productName: string;
  family: string;
  imageUrl?: string | null;
  systemStock: number;
  incomingQty: number;
  value: string;
  onValueChange: (value: string) => void;
  onSave: () => void;
  isValid: boolean;
  auroraZoom?: number;
}

export function ProductCountDialog({
  open,
  onOpenChange,
  sku,
  productName,
  family,
  imageUrl,
  systemStock,
  incomingQty,
  value,
  onValueChange,
  onSave,
  isValid,
  auroraZoom,
}: ProductCountDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[480px] overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-xl"
        overlayClassName="bg-[#1b1627]/45 backdrop-blur-[2px]"
        style={
          auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined
        }
      >
        <div
          className={cn(
            styles.auroraModalInner,
            fichaStyles.dialogMotion,
            fichaStyles.dialogStagger,
          )}
        >
          <div className={styles.auroraModalHeader}>
            <DialogTitle className={styles.auroraModalTitle}>
              Contagem física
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

          <div className={styles.itemSummary}>
            <div className="flex min-w-0 items-center gap-3">
              <ProductThumbnail src={imageUrl} alt={productName} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {productName}
                </p>
                <p className="truncate text-xs text-muted-foreground">{sku}</p>
              </div>
            </div>
            <span className={cn(styles.hubTag, styles.hubTagPlum)}>
              {family}
            </span>
          </div>

          <div className={styles.countEntry}>
            <Label htmlFor="product-count-input" className="font-normal">
              Unidades no depósito
            </Label>
            <Input
              id="product-count-input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="—"
              className="w-32 text-right tabular-nums max-[767px]:w-full"
              aria-describedby="product-count-hint"
              value={value}
              onChange={(event) => onValueChange(event.target.value)}
              aria-invalid={value.trim() !== "" && !isValid}
              onKeyDown={(event) => {
                if (event.key === "Enter" && isValid) {
                  event.preventDefault();
                  onSave();
                }
              }}
            />
          </div>

          <p id="product-count-hint" className={styles.hubNote}>
            <Info className="size-3.5" aria-hidden="true" />
            <span>
              Saldo no sistema: {formatNumber(systemStock)} un.
              {incomingQty > 0
                ? ` · ${formatNumber(incomingQty)} un. previstas em importações.`
                : ""}{" "}
              A contagem fica salva localmente neste navegador e não altera o
              saldo do servidor.
            </span>
          </p>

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
              type="button"
              className={styles.primaryButton}
              onClick={onSave}
              disabled={!isValid}
            >
              Guardar contagem
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ProductCountDialog;
