# 🚀 Plano de Evolução Futura — Pareto ERP 2.0

> Documento de referência com sugestões de evolução priorizadas por impacto e esforço.
> Criado em: 23/02/2026 | Status: **Backlog para análise**

---

## 🟢 Tier 1 — Quick Wins (1-2 sessões cada)

### 1.1 Sugestões de Exemplo no Assistente AI
**Esforço:** ~1h | **Impacto:** UX

O chatbox hoje exige que o usuário saiba formular perguntas. Adicionar botões clicáveis com queries pré-montadas:
- "Top 10 produtos vendidos este mês"
- "Faturamento total da semana"
- "Quais SKUs estão com estoque abaixo de 30?"
- "Qual contêiner teve maior custo de importação?"

**Implementação:** Chips no frontend do `AIChatBox.tsx` que preenchem o input e enviam automaticamente.

---

### 1.2 Dashboard de Margem Real por Produto
**Esforço:** ~4h | **Impacto:** Estratégico

Cruzar `purchase_item.unit_final_cost` (custo real de importação) com vendas em `sales.items` para calcular a **margem real** — não a margem teórica do cadastro, mas o quanto realmente sobrou por SKU.

**Visualização:** Tabela ordenável + scatter plot (Volume × Margem) para identificar:
- ⭐ Stars: alta margem + alto volume
- 💀 Dogs: baixa margem + baixo volume
- 🧐 Question Marks: alto volume, margem espremida

**Dados necessários:** Já disponíveis no banco. Zero migrations.

---

### 1.3 Exportar DRE para PDF
**Esforço:** ~2h | **Impacto:** Operacional

O motor PDF (`fpdf2`) já está instalado. Criar um 5º template que exporte a DRE (P&L) mensal em PDF para envio para contabilidade/diretoria.

---

## 🟡 Tier 2 — Médio Prazo (Valor Estratégico)

### 2.1 ⭐ Recomendação Automática de Recompra
**Esforço:** ~6h | **Impacto:** Muito Alto

> **Prioridade #1** — Aproveita 100% da infra existente.

O motor de forecasting já calcula stockout. O próximo passo natural é gerar uma **lista de compras sugerida**:

**Lógica:**
1. Para cada SKU com risco `critical` ou `warning`:
   - Calcular `quantidade_sugerida = forecast_60d - estoque_atual + margem_segurança`
   - Estimar `custo_aproximado = quantidade × unit_fob × câmbio`
   - Considerar `lead_time_importacao` (configurável por fornecedor, default 90 dias)
2. Agrupar por fornecedor para otimizar consolidação de contêiner
3. Gerar PDF com a lista ou alimentar o Planning de Compras

**Frontend:** Nova aba em `/purchases/planning` com tabela de sugestões + botão "Criar Operação a partir da Sugestão"

**Backend:** Novo endpoint `GET /api/v1/forecast/reorder-suggestions`

---

### 2.2 Análise ABC/XYZ de Estoque
**Esforço:** ~4h | **Impacto:** Alto

Classificação automática dos SKUs:
- **ABC (Pareto de receita):** A = top 20% faturamento, B = próximos 30%, C = restante
- **XYZ (Variabilidade de vendas):** X = vendas estáveis, Y = moderadas, Z = erráticas

**Resultado:** Matriz 3×3 que define a estratégia de estoque:
| | X (Estável) | Y (Moderada) | Z (Errática) |
|---|---|---|---|
| **A** | Estoque alto, recompra automática | Estoque médio, monitorar | Estoque sob demanda |
| **B** | Estoque médio | Revisar quinzenal | Sob demanda |
| **C** | Estoque mínimo | Sob demanda | Avaliar descontinuar |

**Dados:** Vêm 100% de `sales.items` + `inventory`. Sem novas tabelas.

---

### 2.3 Workflow de Aprovação de Compras
**Esforço:** ~8h | **Impacto:** Governança

Para operações acima de um valor configurável (ex: USD 10.000):
1. Status intermediário `pending_approval` antes de `active`
2. Notificação push para o aprovador (role: Financeiro ou Admin)
3. Tela de aprovação com resumo da operação + comparação com forecast
4. Log de auditoria: quem aprovou, quando, por quê

**Requer:** Novo campo `approval_status` em `purchase_import_operation` + migration Alembic.

---

## 🔴 Tier 3 — Visão de Futuro

### 3.1 App Mobile (React Native)
**Esforço:** ~40h | **Impacto:** Acessibilidade

Dashboard enxuto para celular com:
- KPIs do dia (faturamento, pedidos, ticket médio)
- Alertas de stockout via push notification
- Aprovação de compras via mobile
- Chat com o Assistente AI

**Stack sugerida:** Expo + React Native Paper (design) + mesmo backend FastAPI.

---

### 3.2 Integração Direta com Marketplaces
**Esforço:** ~20h | **Impacto:** Automação

Conectar via API oficial para eliminar dependência do ERP legado:
- **Mercado Livre:** API de pedidos + estoque + anúncios
- **Shopee:** API de vendas + frete + avaliações
- **Shopify/Loja própria:** Webhooks de pedido

**Benefício:** Dados em tempo real vs. sync diário do ERP.

---

### 3.3 Multi-empresa / Multi-CNPJ
**Esforço:** ~30h | **Impacto:** Escalabilidade

Se a operação expandir para mais de uma razão social:
- Tenant isolation por `company_id` em todas as tabelas
- Selector de empresa no header
- P&L e estoque separados por CNPJ
- Consolidação opcional para visão grupo

---

## 📊 Matriz de Priorização

```
        IMPACTO ALTO
             │
   2.1 ⭐    │    3.2
  Recompra   │  Marketplaces
             │
─────────────┼──────────────── ESFORÇO
             │
   1.2       │    3.1
  Margem     │   Mobile
             │
        IMPACTO BAIXO
```

**Recomendação de execução:**
1. 🟢 **1.1** (Sugestões no Chat) — 1 hora, melhora percebida imediata
2. 🟢 **1.2** (Margem Real) — 4 horas, valor estratégico direto
3. 🟡 **2.1** (Recompra Automática) — 6 horas, diferencial competitivo
4. 🟡 **2.2** (ABC/XYZ) — 4 horas, inteligência de estoque
5. Restante conforme necessidade do negócio.
