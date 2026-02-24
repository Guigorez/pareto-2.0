# 🔮 PLAN: Motor de Previsão de Demanda (Forecasting)

> **Prioridade:** Killer Feature  
> **Estimativa total:** 8-10h  
> **Risco:** Baixo (dados abundantes desde 2022, libs leves)  
> **Custo:** R$ 0

---

## Contexto

O Pareto ERP já sincroniza vendas diárias do SQL Server (AtonERP) para SQLite local via `sync_engine.py`. A tabela `sales` contém dados desde 2022 com `issue_date`, `items` (JSON com SKU/qty/revenue), `channel` e `total_value`. O estoque atual está na tabela `inventory` com `sku`, `quantity` e `cost_price`.

### Tentativas anteriores do usuário
| Tentativa | Problema |
|-----------|----------|
| **Prophet (Meta)** | Falha na instalação (pystan/C++ no Windows) |
| **Pandas puro (média móvel)** | Precisão ~70% — não captura sazonalidade nem tendência |

### Decisão técnica
**Holt-Winters (ETS)** via `statsmodels` — mesmo algoritmo base do Prophet, mas sem dependência de compilador C++. Instalação limpa com `pip install statsmodels`. Precisão esperada: **85-92%** para séries de e-commerce com 3+ anos de dados.

---

## Arquitetura

```
                    ┌─────────────────────────────┐
                    │    SQL Server (AtonERP)      │
                    │    Vendas desde 2022         │
                    └──────────┬──────────────────┘
                               │ sync_engine.py (já existe)
                               ▼
                    ┌─────────────────────────────┐
                    │   SQLite (sales + inventory) │
                    └──────────┬──────────────────┘
                               │
                 ┌─────────────┼─────────────────┐
                 ▼             ▼                  ▼
         ┌──────────┐  ┌────────────┐    ┌──────────────┐
         │ Agregação │  │ Holt-      │    │ Gemini Flash │
         │ por SKU   │  │ Winters    │    │ Interpretação│
         │ (pandas)  │  │ (forecast) │    │ (insights)   │
         └─────┬────┘  └─────┬──────┘    └──────┬───────┘
               └──────────────┼──────────────────┘
                              ▼
              ┌───────────────────────────────┐
              │ GET /api/v1/forecast/{sku}    │
              │ GET /api/v1/forecast/alerts   │
              └──────────────┬────────────────┘
                             ▼
              ┌───────────────────────────────┐
              │ Frontend: ForecastDashboard   │
              │ - Gráfico Recharts (área)     │
              │ - Alertas de Stockout         │
              │ - Sugestões de recompra       │
              │ - Interpretação AI            │
              └───────────────────────────────┘
```

---

## Fases de Implementação

### Fase 1: Data Pipeline + Modelo (3-4h)
**Agent:** `backend-specialist`

#### T1.1 — Agregação de vendas por SKU/dia

A tabela `sales` armazena `items` como JSON string. Precisamos:
1. Extrair SKU + quantity de cada venda
2. Agrupar por SKU + dia → série temporal
3. Preencher dias sem venda com 0 (séries completas)

```python
# Input: tabela sales com items JSON
# Output: DataFrame com colunas [date, sku, qty_sold, revenue]
```

#### T1.2 — Motor de previsão Holt-Winters

Fluxo de decisão por SKU:

```
Dados do SKU
    │
    ├── > 365 dias? → Holt-Winters sazonal (seasonal_periods=7)
    │                  + tendência multiplicativa
    │
    ├── 90-365 dias? → Holt-Winters simples (sem sazonalidade)
    │
    └── < 90 dias?   → Simple Exponential Smoothing
                       + aviso "dados insuficientes"
```

- Horizonte de previsão: **30, 60 e 90 dias** (os 3 sempre calculados)
- Intervalo de confiança: **80%** (band superior e inferior)
- Métricas de qualidade: **MAPE** (Mean Absolute Percentage Error) treinado com holdout dos últimos 30 dias

#### T1.3 — Cálculo de stockout

```python
stockout_date = None
estoque_atual = inventory.quantity  # consulta tabela inventory
consumo_acumulado = 0

for dia in forecast_30d:
    consumo_acumulado += dia.predicted_qty
    if consumo_acumulado >= estoque_atual:
        stockout_date = dia.date
        break
```

Saída: `{"days_until_stockout": 22, "stockout_date": "2026-03-16"}`

#### T1.4 — Integração com Gemini Flash (interpretação)

Usar a mesma key já configurada para gerar:
- Resumo em português do forecast
- Recomendação de recompra considerando lead time
- Comparação com performance dos últimos 3 meses

**Arquivos:**
```
backend/app/modules/forecasting/__init__.py         [NEW]
backend/app/modules/forecasting/service.py          [NEW] — Motor ETS + pipeline
backend/app/modules/forecasting/router.py           [NEW] — Endpoints REST
backend/requirements.txt                            [MODIFY] — +statsmodels +scikit-learn
backend/app/main.py                                 [MODIFY] — Registrar router
```

---

### Fase 2: Endpoints REST (1h)
**Agent:** `backend-specialist`

| Endpoint | Descrição | Response |
|----------|-----------|----------|
| `GET /api/v1/forecast/{sku}` | Previsão de um SKU | forecast, confiança, stockout, MAPE |
| `GET /api/v1/forecast/top-risk` | Top 10 SKUs com risco de stockout | lista ordenada por urgência |
| `GET /api/v1/forecast/alerts` | Alertas: stockout < 30 dias | cria Notifications no banco |

---

### Fase 3: Frontend — Dashboard de Previsão (3-4h)
**Agent:** `frontend-specialist`

#### T3.1 — Página /sales/forecast

Nova rota com:
- Seletor de produto (combobox com busca)
- Gráfico Recharts com:
  - Linha sólida: vendas reais (últimos 90 dias)
  - Linha pontilhada: previsão (30/60/90 dias)
  - Área sombreada: intervalo de confiança 80%
- Cards de resumo: estoque atual, previsão 30d, dias até stockout, MAPE

#### T3.2 — Alertas de Stockout

Painel com cards vermelhos/amarelos:
```
🔴 Coleira LED — Stockout em 12 dias (estoque: 42 un)
🟡 Saco de Boxe — Stockout em 28 dias (estoque: 156 un)
🟢 Bebedouro Pet — OK por 60+ dias (estoque: 430 un)
```

#### T3.3 — Integração com NotificationBell

Ao calcular forecast, se `days_until_stockout < 30`:
→ Criar notificação automática na tabela `notifications` (já implementada)
→ Aparece no sino do header com link para `/sales/forecast?sku=XXX`

**Arquivos:**
```
frontend/src/app/(dashboard)/sales/forecast/page.tsx         [NEW]
frontend/src/components/modules/forecasting/ForecastChart.tsx [NEW]
frontend/src/components/modules/forecasting/StockoutPanel.tsx [NEW]
frontend/src/api/forecast.ts                                 [NEW]
frontend/src/components/layout/Sidebar.tsx                   [MODIFY] — Adicionar rota
```

---

### Fase 4: Validação + Polish (1h)
**Agent:** `debugger` + `frontend-specialist`

- [ ] Testar com 5+ SKUs reais (verificar MAPE < 25%)
- [ ] Verificar edge cases: SKU sem vendas, SKU descontinuado, SKU novo
- [ ] Garantir que o gráfico é responsivo (mobile)
- [ ] Build Next.js passa sem erros

---

## Stack Técnico

| Componente | Tecnologia | Custo | RAM |
|------------|-----------|-------|-----|
| Modelo | statsmodels (ETS/Holt-Winters) | R$ 0 | ~50 MB |
| Features | pandas + numpy (já instalados) | R$ 0 | 0 |
| Interpretação | Gemini Flash Free Tier | R$ 0 | 0 |
| Visualização | Recharts (já instalado) | R$ 0 | 0 |
| Alertas | NotificationBell (já implementado) | R$ 0 | 0 |

**Instalação:**
```bash
pip install statsmodels scikit-learn  # ~40 MB, sem compilador
```

---

## Riscos e Mitigações

| Risco | Impacto | Mitigação |
|-------|---------|-----------|
| SKUs com < 90 dias de dados | Previsão imprecisa | Fallback para Simple Exponential Smoothing + aviso "dados insuficientes" |
| Promoções distorcem a série | Picos falsos | Detecção de outliers via IQR antes do treino |
| Sazonalidade complexa (Natal + Dia dos Namorados) | Modelo não captura | Holt-Winters multiplicativo com `seasonal_periods=7` (semanal) |
| statsmodels pesado para muitos SKUs | Lentidão | Cache de resultados por 24h, calcular sob demanda (não batch) |

---

## Decisões Tomadas

- ✅ **Holt-Winters** (statsmodels) em vez de Prophet (problemas de instalação)
- ✅ **Gemini Flash** para interpretação (key já configurada)
- ✅ **3 horizontes** fixos: 30, 60 e 90 dias
- ✅ **Intervalo 80%** de confiança (padrão da indústria para e-commerce)
- ✅ **Alerta automático** quando stockout < 30 dias (integra NotificationBell)
- ✅ **Sem batch processing** — calcula sob demanda por SKU para economizar RAM

---

## Checklist de Conclusão

- [ ] `pip install statsmodels scikit-learn` funciona no ambiente
- [ ] Endpoint `/forecast/{sku}` retorna dados com MAPE < 25%
- [ ] Gráfico renderiza corretamente com banda de confiança
- [ ] Alertas de stockout aparecem no NotificationBell
- [ ] Build Next.js passa com exit code 0
- [ ] Testado com pelo menos 5 SKUs reais do banco
