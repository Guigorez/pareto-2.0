# Plan: Fix ALL Calculation Errors (Definitive)

> **Strategy**: Single, complete rewrite of `recalculate_order` with ALL verified formulas.

---

## Confirmed Formulas (Verified Against Spreadsheet)

### Pass 1 — Item Basics & Payment

| Field | Formula | Verified |
|---|---|---|
| `fob_30_percent` | `TTL_FOB * 0.30` | ✅ 1248 |
| `fob_70_percent` | `TTL_FOB * 0.70` | ✅ 2912 |
| `payment_exw` | `TTL_EXW * brazil_man_rate` (BRL) | ✅ 7051.2 |
| `payment_est` | `TTL_FOB * brazil_man_rate` (BRL) | ✅ 23504 |
| `payment_100_usd` | `brazil_man_rate` (the rate) | ✅ 5.65 |
| `total_payment` | `ROUNDUP(TTL_FOB * PYMT_100_USD, 2)` or fallback `PYMT_EST` | ✅ 23517.92 |
| `payment_percent` | `TTL_PYMT / order_total_PYMT` | ✅ |

### Pass 2 — Freight, CIF, Taxes

| Field | Formula | Note |
|---|---|---|
| `freight_cost` | `% CBM × Frete_Marítimo_BRL` | **BRL = USD × brazil_man** |
| `freight_di` | `% NW × Frete_Marítimo_BRL` | **KEY FIX: uses NW, not CBM** |
| `insurance_cost` | `% FOB × Insurance_BRL` | Same as current |
| `insurance_di` | `% NW × Insurance_BRL` | **NEW: uses NW** |
| `customs_value` | `PYMT_EXW + FREIGHT_DI + INSURANCE_DI` | ✅ 7604.42 |

### Pass 3 — Import Costs

| Field | Formula |
|---|---|
| `total_import_cost` | `SUM(TTL_PYMT, DI_TAXES, BRAZIL_MAN, ICMS, FREIGHT, THC, INSURANCE, COACHING)` |
| `real_total_import_cost` | `TTL_IMPORT_COST + TTL_EXTRA_COST` |
| `final_total_cost` | `% ENTER_INVOICE × operation_global_final` (approx: `= REAL_TTL_IMPORT_COST`) |

### Profitability

| Field | Formula |
|---|---|
| `unit_import_cost` | `FINAL_TTL_COST / QTT` |
| `unit_final_cost` | `UCI + sales_taxes` |
| `markup` | `(SALE - UCF) / UCF` |
| `mc` | `SALE - UCF` (per unit) |
| `mc_percent` | `MC / SALE` |
| `our_price` | Complex: `MROUND((SALE - shipping_tier) * 0.9, 5) - 0.1` |
| `margin_no_difal` | `MC_NETO + DIFAL` |

---

## Model Change

Add to `ImportOperationBase`:
```python
brazil_man_rate: float = Field(default=1.0, description="Dólar Brazil Man")
```

## Critical Bug Summary

1. **`customs_value`**: Used `payment_exw * usd_rate` (double conversion). Fix: `= PYMT_EXW + FREIGHT_DI + INSURANCE_DI`
2. **`freight_di`**: Set equal to `freight_cost`. Fix: uses **NW ratio** not CBM
3. **`total_import_cost`**: Missing `TTL_PYMT` (the biggest component!). Fix: include it
4. **11 fields never assigned**: `fob_70_percent`, `payment_est`, `payment_percent`, `our_price`, `margin_no_difal`, etc.
5. **`total_freight_brl`**: Used `freight_USD * dolar_compras`. Fix: use `× brazil_man_rate`
