"use client";

import { useId, type FormEvent } from "react";
import { ArrowRight, Info, X } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import fichaStyles from "@/features/operacoes/ficha/product-ficha.module.css";
import { cn } from "@/lib/utils";

export interface ProductEditFormValues {
  displayName: string;
  supplierName: string;
  supplierLeadTime: string;
  ncm: string;
  ean: string;
  taxCredit: string;
  costPrice: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightKg: string;
  storageRate: string;
  unitsPerPallet: string;
  notes: string;
}

export interface ProductEditSpecsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sku: string;
  values: ProductEditFormValues;
  onChange: (patch: Partial<ProductEditFormValues>) => void;
  onSave: () => void;
  isSaving?: boolean;
  auroraZoom?: number;
}

const FIELD_LABEL_CLASS =
  "whitespace-nowrap text-[12px] leading-[1.3] font-[500] tracking-[-0.005em] text-[var(--aurora-muted)] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:text-[var(--aurora-deep)] motion-reduce:transition-none";

const FIELD_CONTROL_CLASS =
  "h-[38px] min-w-0 rounded-[9px] border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 text-[13px] font-[465] text-[var(--aurora-ink)] shadow-none placeholder:text-[var(--aurora-soft)] transition-[border-color,background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--aurora-purple)]/45 focus-visible:border-[var(--aurora-purple)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-tint)] motion-reduce:transition-none";

type FieldKey = keyof ProductEditFormValues;

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputMode?: "numeric" | "decimal" | "text";
  maxLength?: number;
  placeholder?: string;
}

function Field({
  id,
  label,
  value,
  onChange,
  inputMode,
  maxLength,
  placeholder = "—",
}: FieldProps) {
  return (
    <div className="group grid min-w-0 grid-cols-1 content-end gap-1.5">
      <Label htmlFor={id} className={FIELD_LABEL_CLASS}>
        {label}
      </Label>
      <Input
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD_CONTROL_CLASS}
      />
    </div>
  );
}

export function ProductEditSpecsDialog({
  open,
  onOpenChange,
  sku,
  values,
  onChange,
  onSave,
  isSaving = false,
  auroraZoom,
}: ProductEditSpecsDialogProps) {
  const idPrefix = useId();
  const fieldId = (key: FieldKey) => `${idPrefix}-${key}`;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    onSave();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[600px] overflow-hidden rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-0 text-[var(--aurora-ink)] shadow-xl"
        overlayClassName="bg-[#1b1627]/45 backdrop-blur-[2px]"
        style={
          auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined
        }
      >
        <div
          className={cn(
            "max-h-[90vh] min-w-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6",
            fichaStyles.dialogMotion,
          )}
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <DialogTitle className="text-[19px] leading-tight font-[620] tracking-[-0.025em] text-[var(--aurora-ink)]">
              Ficha técnica · {sku}
            </DialogTitle>
            <button
              type="button"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--aurora-muted)] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:outline-none motion-safe:active:scale-95 motion-reduce:transition-none"
              onClick={() => onOpenChange(false)}
              aria-label="Fechar"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <form
            id={`${idPrefix}-specs-form`}
            className={cn(
              "flex min-w-0 flex-col gap-3.5",
              fichaStyles.dialogStagger,
            )}
            onSubmit={handleSubmit}
          >
            <Field
              id={fieldId("displayName")}
              label="Nome de exibição"
              value={values.displayName}
              onChange={(value) => onChange({ displayName: value })}
              placeholder="Nome do produto"
            />

            <div className="grid min-w-0 grid-cols-1 items-end gap-x-3 gap-y-3.5 sm:grid-cols-2">
              <Field
                id={fieldId("costPrice")}
                label="Custo de importação / CMV (R$)"
                value={values.costPrice}
                onChange={(value) => onChange({ costPrice: value })}
                inputMode="decimal"
                maxLength={12}
              />
              <Field
                id={fieldId("taxCredit")}
                label="Crédito de ICMS (R$)"
                value={values.taxCredit}
                onChange={(value) => onChange({ taxCredit: value })}
                inputMode="decimal"
                maxLength={12}
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 items-end gap-x-3 gap-y-3.5 sm:grid-cols-2">
              <Field
                id={fieldId("ncm")}
                label="NCM"
                value={values.ncm}
                onChange={(value) => onChange({ ncm: value })}
              />
              <Field
                id={fieldId("ean")}
                label="EAN"
                value={values.ean}
                onChange={(value) => onChange({ ean: value })}
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 items-end gap-x-3 gap-y-3.5 sm:grid-cols-2">
              <Field
                id={fieldId("supplierName")}
                label="Fornecedor"
                value={values.supplierName}
                onChange={(value) => onChange({ supplierName: value })}
              />
              <Field
                id={fieldId("supplierLeadTime")}
                label="Lead time (dias)"
                value={values.supplierLeadTime}
                onChange={(value) => onChange({ supplierLeadTime: value })}
                inputMode="numeric"
                maxLength={12}
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 items-end gap-x-3 gap-y-3.5 sm:grid-cols-2">
              <Field
                id={fieldId("weightKg")}
                label="Peso (kg)"
                value={values.weightKg}
                onChange={(value) => onChange({ weightKg: value })}
                inputMode="decimal"
                maxLength={12}
              />
              <Field
                id={fieldId("unitsPerPallet")}
                label="Unidades por palete (un.)"
                value={values.unitsPerPallet}
                onChange={(value) => onChange({ unitsPerPallet: value })}
                inputMode="numeric"
                maxLength={12}
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 items-end gap-x-3 gap-y-3.5 sm:grid-cols-2">
              <Field
                id={fieldId("storageRate")}
                label="Armazenagem mensal por m² (R$)"
                value={values.storageRate}
                onChange={(value) => onChange({ storageRate: value })}
                inputMode="decimal"
                maxLength={12}
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 items-end gap-x-3 gap-y-3.5 sm:grid-cols-3">
              <Field
                id={fieldId("lengthCm")}
                label="Comprimento (cm)"
                value={values.lengthCm}
                onChange={(value) => onChange({ lengthCm: value })}
                inputMode="decimal"
                maxLength={12}
              />
              <Field
                id={fieldId("widthCm")}
                label="Largura (cm)"
                value={values.widthCm}
                onChange={(value) => onChange({ widthCm: value })}
                inputMode="decimal"
                maxLength={12}
              />
              <Field
                id={fieldId("heightCm")}
                label="Altura (cm)"
                value={values.heightCm}
                onChange={(value) => onChange({ heightCm: value })}
                inputMode="decimal"
                maxLength={12}
              />
            </div>

            <div className="group grid min-w-0 grid-cols-1 gap-1.5">
              <Label
                htmlFor={fieldId("notes")}
                className={FIELD_LABEL_CLASS}
              >
                Descrição
              </Label>
              <Textarea
                id={fieldId("notes")}
                rows={3}
                maxLength={1500}
                placeholder="Observações sobre o produto"
                value={values.notes}
                onChange={(event) =>
                  onChange({ notes: event.target.value })
                }
                className="min-h-[84px] resize-y rounded-[9px] border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 py-2.5 text-[13px] leading-relaxed font-[425] text-[var(--aurora-ink)] shadow-none placeholder:text-[var(--aurora-soft)] transition-[border-color,background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--aurora-purple)]/45 focus-visible:border-[var(--aurora-purple)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-tint)] motion-reduce:transition-none"
              />
            </div>

            <p className="flex items-start gap-2 rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--aurora-muted)]">
              <Info
                className="mt-0.5 size-3.5 shrink-0 text-[var(--aurora-soft)]"
                aria-hidden="true"
              />
              <span>Deixe em branco os campos ainda não informados.</span>
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                className="inline-flex h-9 items-center justify-center rounded-[9px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3.5 text-[12.5px] font-[500] text-[var(--aurora-ink)] transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--aurora-purple)]/35 hover:bg-[var(--aurora-hover)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:outline-none motion-safe:active:scale-[0.97] motion-reduce:transition-none"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--aurora-purple)] px-4 text-[13px] font-[560] text-white transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-deep)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--aurora-canvas)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 motion-safe:active:scale-[0.97] motion-reduce:transition-none dark:text-[#221a3a]"
                disabled={isSaving}
                aria-busy={isSaving || undefined}
              >
                Salvar ficha
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ProductEditSpecsDialog;
