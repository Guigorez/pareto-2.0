# Implementação: Períodos Semanais Customizados (7 Dias Corridos)

## Contexto

O sistema de metas semanais usa atualmente semanas de calendário (`date-fns`), que **não reflete** o modelo do negócio. A empresa opera com **períodos de 7 dias consecutivos** numerados sequencialmente desde maio/2020.

### Dados Fornecidos pelo Usuário

- **292 períodos** (06/05/2020 → 30/12/2025)
- Períodos históricos (2020-2021) têm irregularidades (gaps, sobreposições, durações variáveis)
- A partir de ~2022, padrão estável de 7 dias corridos

### Âncora Escolhida

Usar um ponto recente e **comprovadamente estável**: **Período 283 = 22/10/2025**

```
Fórmula:
  PeriodStart(N) = 22/10/2025 + (N - 283) × 7 dias
  PeriodEnd(N)   = PeriodStart(N) + 6 dias
  PeriodOf(date) = 283 + floor((date - 22/10/2025) / 7)
```

### Regra de Atribuição ao Mês

Um período pertence ao mês onde cai a **maioria dos seus dias** (≥ 4 de 7).

### Verificação Rápida

| Período | Fórmula       | Dados do usuário | ✓ |
|---------|---------------|------------------|---|
| 283     | 22/10/2025    | 22/10/2025       | ✅ |
| 284     | 29/10/2025    | 29/10/2025       | ✅ |
| 292     | 24/12/2025    | 24/12/2025       | ✅ |
| 300     | 18/02/2026    | (futuro - hoje)  | 📍 |

**Período atual (20/02/2026) = 300** (18/02 → 24/02)

---

## Proposed Changes

### 1. Frontend: Reescrever `date-utils.ts`

#### [MODIFY] [date-utils.ts](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/lib/date-utils.ts)

Substituir completamente a lógica de semanas de calendário por:

- `ANCHOR_DATE = new Date(2025, 9, 22)` + `ANCHOR_PERIOD = 283`
- `getPeriodNumber(date)` → número do período
- `getPeriodDates(periodNumber)` → `{ start, end }`
- `getPeriodsForMonth(monthStr)` → períodos que pertencem ao mês (regra maioria)
- `getCurrentPeriod()` → período atual

---

### 2. Backend: Criar utilitário Python

#### [NEW] [period_utils.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/sales/period_utils.py)

Espelho Python da lógica TS:

- `ANCHOR_DATE = date(2025, 10, 22)`, `ANCHOR_PERIOD = 283`
- `get_period_number(d)`, `get_period_dates(n)`, `get_periods_for_month(y, m)`, `get_current_period()`

---

### 3. Backend: Novo endpoint de períodos

#### [MODIFY] [router.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/sales/router.py)

Novo `GET /sales/goals/periods/{year}/{month}` retornando:

```json
{
  "periods": [
    { "number": 298, "start": "2026-02-04", "end": "2026-02-10", "days_in_month": 7 },
    { "number": 301, "start": "2026-02-25", "end": "2026-03-03", "days_in_month": 4 }
  ],
  "current_period": 300
}
```

---

### 4. Frontend: Atualizar tela semanal

#### [MODIFY] [weekly/page.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/app/sales/goals/%5Bperiod%5D/weekly/page.tsx)

- Cabeçalho: `Semana {n}` → `Período {n}` com datas
- Lock: `week.number === currentPeriodNumber`
- Save: `{ period: 300, volume: 50, price: 100 }` ao invés de `{ week: 1, ... }`

---

## Verificação

1. Validar que `getCurrentPeriod()` = 300 (para hoje 20/02/2026)
2. Validar que Fevereiro 2026 retorna períodos 298-301
3. Criar meta → semanal → confirmar que os períodos e datas estão corretos
4. Salvar → verificar `weekly_config` no banco com `period: N`
