# 🟢 Plano de Prioridade Baixa — Diferencial Competitivo & Inteligência

> **Objetivo:** Transformar o Pareto ERP de um sistema de gestão em uma plataforma com inteligência integrada.  
> **Estimativa total:** ~15-25 horas de trabalho  
> **Risco de não fazer:** Nenhum risco imediato, mas perda de oportunidade de diferenciação no mercado.

---

## 1. Motor de Previsão de Demanda (Forecasting) 🔮

### Visão
Usar os dados históricos de vendas sincronizados do ERP para prever a demanda futura e sugerir reabastecimento inteligente.

### Problema que Resolve
- "Quanto devo comprar do produto X na próxima importação?"
- "Vai faltar estoque antes do próximo container chegar?"
- "Qual o melhor momento para iniciar uma nova operação?"

### Plano de Ação

#### Fase 1: Análise de Dados Históricos (3-4h)

**Pré-requisito:** Dados de vendas diárias sincronizados do ERP (já existem via `sync_engine.py`)

```python
# Estrutura dos dados necessários
{
  "sku": "COL-LED-001",
  "date": "2026-01-15",
  "quantity_sold": 23,
  "revenue": 1150.00,
  "channel": "mercado_livre"
}
```

**Modelo:** Prophet (Meta) ou StatsForecast (Nixtla)
- Vantagem: Lida com sazonalidade, feriados brasileiros, tendências
- Lightweight: Roda no backend sem GPU

**Arquivos:**
```
backend/app/modules/forecasting/service.py          [NEW]
backend/app/modules/forecasting/router.py           [NEW]
backend/app/modules/forecasting/models.py           [NEW]
backend/requirements.txt                            [MODIFY] — prophet/statsforecast
```

#### Fase 2: Dashboard de Previsão (3-4h)

```
┌──────────────────────────────────────────────┐
│ 📈 Previsão de Demanda — Coleira LED Pet     │
│                                              │
│  [Gráfico de linha com banda de confiança]   │
│  ──── Vendas reais                           │
│  ---- Previsão (30 dias)                     │
│  ░░░░ Intervalo de confiança (80%)           │
│                                              │
│  Estoque atual: 342 un                       │
│  Previsão 30d:  450 un vendidas              │
│  ⚠️ Stockout previsto em: 22 dias            │
│                                              │
│  💡 Sugestão: Iniciar compra de 500un        │
│     Lead time estimado: 45 dias              │
│     Custo estimado: R$ 12.350,00             │
└──────────────────────────────────────────────┘
```

**Componentes:**
```
frontend/src/components/modules/forecasting/ForecastChart.tsx     [NEW]
frontend/src/components/modules/forecasting/StockoutAlert.tsx     [NEW]
frontend/src/components/modules/forecasting/ReorderSuggestion.tsx [NEW]
frontend/src/app/(dashboard)/forecasting/page.tsx                 [NEW]
```

#### Fase 3: Alertas Automáticos (2h)
- Notificação quando stockout está previsto em < 30 dias
- Sugestão automática de quantidade e timing de recompra
- Consideração do lead time de importação (fabricação + transporte + aduana)

### Stack Técnico

| Componente | Tecnologia | Justificativa |
|------------|-----------|---------------|
| Modelo | StatsForecast (AutoARIMA) | Leve, sem GPU, ótimo para séries temporais |
| Dados | Vendas diárias por SKU | Já sincronizados do ERP |
| Visualização | Recharts (área + linha) | Já no projeto |
| Alertas | Toast + Badge no sidebar | Integra com UX existente |

### Decisões do Usuário
- Horizonte de previsão: 30, 60 ou 90 dias?
- Quer considerar promoções/sazonalidades manualmente?
- Integrar com módulo de compras (auto-preencher PI)?

---

## 2. Assistente Inteligente — Chatbox com Agente NLQ 🧠

> **Decisão:** ~~Zvec~~ descartado. O hardware local (8GB RAM, sem GPU) inviabiliza modelos de embedding em memória. A nova abordagem usa **Gemini Flash Free Tier** (R$ 0, 1.500 req/dia) + **SQLite FTS5** para buscas rápidas.

### Visão
Um chatbox interno no ERP onde o usuário faz perguntas em linguagem natural e recebe respostas baseadas nos dados reais do banco de dados. Funciona como um **analista de dados pessoal 24h**, sem custo, sem hardware extra.

### Problema que Resolve
- *"Quais vendas do Saco de Boxe tiveram margem de 17%?"* → Retorna as linhas reais de venda filtradas
- *"Qual produto deu mais lucro no mês passado?"* → Consulta, calcula e responde
- *"Compare a margem da Coleira LED entre janeiro e fevereiro"* → Gera tabela comparativa
- *"Quais operações de importação estão atrasadas?"* → Cruza datas da timeline

### Arquitetura (2 Camadas, R$ 0)

```
┌─────────────────────────────────────────────────────┐
│                    FRONTEND                         │
│                                                     │
│  Ctrl+K (Busca Rápida)    💬 Chatbox (Canto Dir.)  │
│  ├─ Navegar páginas       ├─ Perguntas complexas    │
│  ├─ Achar operações       ├─ Filtros com contexto   │
│  └─ FTS5 (offline)        └─ Memória de conversa    │
│                                                     │
├─────────────────────────────────────────────────────┤
│                    BACKEND                          │
│                                                     │
│  Camada 1: SQLite FTS5     Camada 2: Gemini Flash   │
│  ├─ Busca textual rápida   ├─ Text → SQL            │
│  ├─ Ranking de relevância  ├─ Executa query no DB   │
│  ├─ Zero RAM extra         ├─ Interpreta resultado  │
│  └─ Funciona offline       └─ Free tier (1500/dia)  │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### Plano de Ação

#### Fase 1: SQLite FTS5 — Busca Textual Avançada (1-2h)

Substituir o `LIKE "%termo%"` atual por Full-Text Search nativo do SQLite, melhorando o Cmd+K já existente.

```python
# Criação da tabela virtual FTS5
CREATE VIRTUAL TABLE products_fts USING fts5(
    product_name, ncm_code, supplier, description,
    content='purchase_item', content_rowid='id'
);

# Busca com ranking automático
SELECT * FROM products_fts WHERE products_fts MATCH 'saco boxe'
ORDER BY rank;
```

**Arquivos:**
```
backend/app/modules/search/fts_service.py        [NEW]
backend/app/modules/search/router.py             [MODIFY] — Adicionar rota FTS
```

#### Fase 2: Agente NLQ com Gemini Flash (3-4h)

O coração do sistema: recebe pergunta em português → gera SQL → executa → retorna dados reais.

```python
# Fluxo interno do Agente NLQ
def ask_agent(question: str, db: Session):
    # 1. Monta o prompt com o schema do banco
    prompt = f"""
    Você é um assistente SQL para um ERP de importação.
    Schema das tabelas: {get_db_schema()}
    Pergunta do usuário: {question}
    Gere APENAS o SQL SELECT necessário. Sem explicação.
    """

    # 2. Gemini Flash gera o SQL (grátis)
    sql = gemini_flash.generate(prompt)

    # 3. Executa no banco local (seguro: só SELECT permitido)
    results = db.execute(text(sql)).fetchall()

    # 4. Gemini interpreta os resultados
    interpretation = gemini_flash.generate(
        f"Dados: {results}. Explique de forma clara em português."
    )

    return {"sql": sql, "data": results, "answer": interpretation}
```

**Segurança:** O sistema só permite queries `SELECT`. Qualquer `INSERT/UPDATE/DELETE` é bloqueado antes de executar.

**Custo:** R$ 0. Gemini Flash Free = 15 req/min, 1.500 req/dia. Suficiente para um time inteiro usando o ERP.

**Arquivos:**
```
backend/app/modules/assistant/service.py         [NEW] — Lógica do NLQ
backend/app/modules/assistant/router.py          [NEW] — POST /api/v1/assistant/ask
backend/app/modules/assistant/prompts.py         [NEW] — Templates de prompt
backend/app/modules/assistant/safety.py          [NEW] — Validador SQL (só SELECT)
```

#### Fase 3: Chatbox UI no Frontend (2-3h)

Painel lateral (drawer) acionado por botão flutuante no canto inferior direito.

```
┌──────────────────────────────────────┐
│ 🧠 Assistente Pareto            ─ × │
├──────────────────────────────────────┤
│                                      │
│ 👤 Vendas do saco de boxe com        │
│    margem de 17%                     │
│                                      │
│ 🤖 Encontrei 14 vendas:             │
│ ┌──────────────────────────────────┐ │
│ │ Data       │ Qtd │ Margem       │ │
│ │ 03/03/2025 │  2  │ 17.2%        │ │
│ │ 05/03/2025 │  1  │ 16.9%        │ │
│ │ 12/03/2025 │  3  │ 17.1%        │ │
│ │ ...        │     │              │ │
│ └──────────────────────────────────┘ │
│                                      │
│ A maioria ocorreu em março/2025      │
│ quando o dólar estava a R$ 5,12.     │
│                                      │
│ 👤 Agora filtra só acima de 3 un.   │
│                                      │
│ 🤖 Filtrado: 2 vendas restantes...  │
│                                      │
├──────────────────────────────────────┤
│ 💬 Digite sua pergunta...        ➤  │
└──────────────────────────────────────┘
```

**Features:**
- Histórico de conversa (memória da sessão)
- Perguntas de acompanhamento (*"agora filtra só março"*)
- Tabelas inline nos resultados
- Indicador de "pensando..." durante a geração

**Arquivos:**
```
frontend/src/components/AssistantChatbox.tsx      [NEW] — Componente principal
frontend/src/components/ui/chat-message.tsx       [NEW] — Bolha de mensagem
frontend/src/components/ui/chat-table.tsx         [NEW] — Tabela inline
frontend/src/app/layout.tsx                       [MODIFY] — Botão flutuante
```

### Stack Técnico (100% Gratuito)

| Componente | Tecnologia | Custo | RAM Extra |
|------------|-----------|-------|-----------|
| Busca rápida | SQLite FTS5 | R$ 0 | 0 MB |
| IA (NLQ) | Gemini Flash Free Tier | R$ 0 | 0 MB |
| Chatbox UI | React + Drawer | R$ 0 | 0 MB |
| Deploy | Vercel + Neon (free) | R$ 0 | 0 MB |

### Comparação: Antes vs Depois

| | Busca Atual (Cmd+K) | + FTS5 | + Chatbox NLQ |
|---|---|---|---|
| *"saco boxe"* | ✅ Acha por LIKE | ✅ Acha com ranking | ✅ Acha e explica |
| *"equipamento de luta"* | ❌ Não acha | ❌ Não acha | ✅ Entende contexto |
| *"margem 17%"* | ❌ Não filtra | ❌ Não filtra | ✅ Filtra e lista vendas |
| *"compare janeiro e fevereiro"* | ❌ | ❌ | ✅ Gera tabela comparativa |

---

## 3. Relatórios PDF Automáticos + Webhooks 📄🔔

### Visão
Gerar relatórios profissionais de operação em PDF e notificar stakeholders automaticamente quando fases mudam.

### Problema que Resolve
- Despachante pede "manda o resumo da operação" → hoje é manual
- Fornecedor quer "commercial invoice" → hoje faz no Excel
- Equipe quer saber quando container chegou → hoje verifica manualmente

### Plano de Ação

#### Fase 1: Gerador de PDF (3-4h)

**Templates de relatório:**

| Template | Conteúdo | Destinatário |
|----------|----------|-------------|
| Resumo de Operação | FOB, CIF, impostos, timeline, items | Interno |
| Proforma Invoice (PI) | Items, quantidades, preços, payment terms | Fornecedor |
| Packing List | Cartons, dimensões, pesos, CBM | Transportadora |
| Custo Unitário | Waterfall de custos por item | Gerência |

**Tecnologia:** `weasyprint` ou `reportlab`

```python
# POST /api/v1/operations/{id}/reports/summary
# Response: PDF binary
```

**Arquivos:**
```
backend/app/modules/reports/service.py           [NEW]
backend/app/modules/reports/router.py            [NEW]
backend/app/modules/reports/templates/            [NEW] — HTML/CSS templates
  operation_summary.html
  proforma_invoice.html
  packing_list.html
  unit_cost.html
```

#### Fase 2: Sistema de Webhooks/Notificações (3-4h)

**Eventos monitorados:**
```python
EVENTS = {
    "operation.phase_changed": "Operação mudou de fase",
    "operation.cost_recalculated": "Custos recalculados",
    "order.status_changed": "Status do pedido alterado",
    "sync.completed": "Sincronização ERP concluída",
    "forecast.stockout_alert": "Alerta de stockout",
}
```

**Canais de notificação:**
| Canal | Implementação | Prioridade |
|-------|--------------|------------|
| In-App | Badge + Toast | Alta |
| Email | SMTP / Resend API | Média |
| WhatsApp | Evolution API / Z-API | Baixa |
| Webhook genérico | POST para URL configurável | Média |

**Arquivos:**
```
backend/app/modules/notifications/service.py     [NEW]
backend/app/modules/notifications/router.py      [NEW]
backend/app/modules/notifications/models.py      [NEW]
frontend/src/components/ui/notification-bell.tsx  [NEW]
frontend/src/hooks/useNotifications.ts            [NEW]
```

#### Fase 3: Agendamento e Automação (2h)
- Relatório semanal automático por email
- Alerta de câmbio quando USD/BRL varia > 2% no dia
- Resumo diário de vendas no dashboard

### Stack Técnico

| Componente | Tecnologia | Justificativa |
|------------|-----------|---------------|
| PDF | WeasyPrint | HTML→PDF, fácil de estilizar |
| Email | Resend | API moderna, grátis até 3000/mês |
| Scheduler | APScheduler | Já tentamos integrar |
| WebSocket | FastAPI WebSocket | Notificações em tempo real |

### Decisões do Usuário
- Quais relatórios são mais urgentes?
- Quer notificação por email ou in-app primeiro?
- Tem domínio para configurar email? (para SPF/DKIM)

---

## Resumo de Impacto

| Item | Esforço | Impacto Negócio | Diferenciação |
|------|---------|-----------------|---------------|
| Forecasting | 🔴 Alto (8-10h) | 🔴 Transformador | ⭐⭐⭐⭐⭐ |
| Assistente NLQ + Chatbox | 🟡 Médio (6-8h) | � Transformador | ⭐⭐⭐⭐⭐ |
| PDF + Webhooks | 🟡 Médio (6-8h) | 🟡 Alto | ⭐⭐⭐ |

> **Recomendação:** O **Assistente NLQ** é o maior diferencial imediato — custo zero, zero RAM, funciona no Vercel Free e transforma o ERP num sistema que "responde perguntas" em vez de só mostrar tabelas. O **Forecasting** é o killer feature de longo prazo. Os **PDFs** são o mais prático no dia-a-dia.

---

## Visão de Longo Prazo

```mermaid
graph LR
    A[Pareto ERP Atual] --> B[Fase 1: Infraestrutura]
    B --> C[Fase 2: UX Premium]
    C --> D[Fase 3: Inteligência]
    D --> E[Pareto AI-Powered ERP]
    
    B --- B1[Limpeza + Alembic + Testes]
    C --- C1[Toasts + Skeletons + Cmd+K + Waterfall]
    D --- D1[Forecast + Assistente NLQ + PDFs]
```

O Pareto tem potencial para ser muito mais que um ERP — pode ser uma **plataforma de decisão inteligente** para importadores. Cada fase constrói sobre a anterior, e o resultado final é um produto que nenhum concorrente oferece nesse nível de integração.
