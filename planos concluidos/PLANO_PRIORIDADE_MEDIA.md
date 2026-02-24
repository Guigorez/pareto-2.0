# 🟡 Plano de Prioridade Média — UX & Features de Produtividade

> **Objetivo:** Transformar o Pareto ERP de uma ferramenta funcional em uma experiência premium e fluída.  
> **Estimativa total:** ~8-12 horas de trabalho  
> **Risco de não fazer:** Usuários percebem o sistema como "planilha glorificada" ao invés de uma plataforma profissional.

---

## 1. Sistema de Feedback Visual (Toasts + Skeletons + Loading States) 🎨

### Problema Atual
- Ações como salvar, deletar e sincronizar não dão feedback visual claro
- Telas ficam em "Loading..." genérico, sem indicação de progresso
- Usuário não tem certeza se clicou no botão ou se a ação funcionou
- Transições bruscas entre estados (vazio → carregado)

### Plano de Ação

#### Fase 1: Toast Notification System (1-2h)
```
Componente: <ToastProvider> + useToast() hook
Biblioteca: sonner (1.7KB, melhor DX do ecossistema React)
```

| Tipo | Quando usar | Exemplo |
|------|-------------|---------|
| ✅ Success | Ação concluída | "Operação IMP-2024-X89 salva" |
| ❌ Error | Falha na API | "Erro ao conectar com o servidor" |
| ⚠️ Warning | Atenção | "Câmbio desatualizado (> 24h)" |
| ℹ️ Info | Informativo | "Sincronização iniciada..." |
| ⏳ Promise | Ação async | Loading → "Recalculado!" |

**Arquivos a criar/modificar:**
```
frontend/src/components/ui/toaster.tsx       [NEW]
frontend/src/hooks/useToast.ts               [NEW]
frontend/src/app/layout.tsx                  [MODIFY] — Adicionar <Toaster />
frontend/src/lib/api.ts                      [MODIFY] — Interceptor global de erros
```

#### Fase 2: Skeleton Loading Components (2h)
```
Substituir "Loading..." por skeletons animados específicos para cada view
```

| Módulo | Skeleton |
|--------|----------|
| Dashboard Cards | Retângulos pulsantes com formato de card |
| Tabelas | Linhas com colunas fantasma |
| Kanban Board | Colunas com cards vazios |
| Gráficos | Área retangular com shimmer |
| Formulários | Inputs com label fantasma |

**Componente base:**
```tsx
// Skeleton genérico com variantes
<Skeleton variant="card" />
<Skeleton variant="table" rows={5} cols={4} />
<Skeleton variant="chart" />
```

**Arquivos a criar:**
```
frontend/src/components/ui/skeleton-card.tsx    [NEW]
frontend/src/components/ui/skeleton-table.tsx   [NEW]
frontend/src/components/ui/skeleton-chart.tsx   [NEW]
```

#### Fase 3: Micro-Animações e Transições (1h)
```
Framer Motion para transições entre estados
```

| Elemento | Animação |
|----------|----------|
| Cards de operação | Fade-in sequencial (stagger) |
| Modais | Scale + fade (spring) |
| Sidebar | Slide lateral suave |
| Status badges | Color transition |
| Botões | Press feedback (scale 0.97) |

### Resultado Esperado
- **Antes:** Tela branca → conteúdo aparece de repente → sem feedback de ação
- **Depois:** Skeleton shimmer → conteúdo fade-in suave → toast confirma ação

---

## 2. Waterfall Chart Interativo para Custos de Importação 📊

### Problema Atual
O motor de cálculo CIF é poderoso (freight → insurance → customs → II → IPI → PIS → COFINS → ICMS → final cost), mas a visualização é uma tabela densa. O usuário não consegue **ver** onde o custo está sendo impactado.

### Plano de Ação

#### Fase 1: Componente Waterfall Chart (2-3h)

```
Biblioteca: Recharts (já está no projeto)
Tipo: Waterfall/Cascade chart customizado
```

**Estrutura visual:**
```
FOB     ████████████████████████████          $10.00
Frete   ████████████████████████████▓▓▓        +$2.50
Seguro  ████████████████████████████▓▓▓░       +$0.40
CIF     ██████████████████████████████████     $12.90
II      ██████████████████████████████████▓▓   +$1.29  (10%)
IPI     ████████████████████████████████████▓  +$0.71  (5%)
PIS     ████████████████████████████████████░  +$0.30
COFINS  █████████████████████████████████████░ +$1.19
ICMS    ██████████████████████████████████████ +$3.30
        ──────────────────────────────────────
CUSTO   ██████████████████████████████████████ $19.69
```

**Features interativas:**
- Hover em cada barra mostra breakdown detalhado
- Click compara com operação anterior
- Toggle entre visão USD e BRL
- Percentual de contribuição de cada componente

**Arquivos:**
```
frontend/src/components/modules/purchases/CostWaterfallChart.tsx  [NEW]
frontend/src/components/modules/purchases/CostBreakdownTooltip.tsx [NEW]
```

#### Fase 2: Comparison Mode (1h)
- Comparar custo de 2 operações side-by-side
- Destacar onde houve variação significativa (>5%)
- Útil para negociar com fornecedores

#### Fase 3: Export (30min)
- Botão "Exportar como PNG" do gráfico
- Útil para apresentações e reports internos

### Decisões do Usuário
- Quer o waterfall na página principal da operação ou numa aba "Análise"?
- Quer incluir custos de venda (DIFAL, Shopee, etc.) no waterfall ou só importação?

---

## 3. Command Palette — Busca Global (Cmd+K) 🔍

### Problema Atual
Para encontrar uma operação, produto ou contato, o usuário precisa:
1. Navegar até o módulo correto no sidebar
2. Esperar a lista carregar
3. Filtrar/buscar manualmente
4. Repetir para cada módulo

### Plano de Ação

#### Fase 1: Componente Command Palette (2-3h)

```
Biblioteca: cmdk (padrão do ecossistema shadcn/ui)
Atalho: Cmd+K (Mac) / Ctrl+K (Windows)
```

**Categorias de busca:**
```
┌─────────────────────────────────────────────┐
│  🔍  Buscar operações, produtos, contatos...│
├─────────────────────────────────────────────┤
│  📦 Operações                               │
│    IMP-2024-X89 — Container 20' Dry         │
│    IMP-2024-A12 — Container 40' HC          │
│                                             │
│  🏷️ Produtos                                │
│    Coleira LED Pet — NCM 4201.00.90         │
│    Comedouro Inox — NCM 7323.93.00          │
│                                             │
│  ⚡ Ações Rápidas                            │
│    → Nova Operação                          │
│    → Sincronizar ERP                        │
│    → Recalcular Custos                      │
│    → Exportar Relatório                     │
│                                             │
│  📊 Navegação                               │
│    → Dashboard                              │
│    → Financeiro                             │
│    → Kanban                                 │
└─────────────────────────────────────────────┘
```

**Arquivos:**
```
frontend/src/components/ui/command-palette.tsx     [NEW]
frontend/src/hooks/useCommandPalette.ts            [NEW]
frontend/src/app/layout.tsx                        [MODIFY] — Global listener
backend/app/modules/search/router.py               [NEW] — Endpoint de busca
backend/app/modules/search/service.py              [NEW] — Lógica de busca
```

#### Fase 2: Backend Search Endpoint (1h)

```python
# GET /api/v1/search?q=IMP-2024&limit=10
{
  "results": [
    {"type": "operation", "id": 1, "title": "IMP-2024-X89", "url": "/purchases/1"},
    {"type": "product", "id": 42, "title": "Coleira LED Pet", "url": "/purchases/1/items/42"},
    {"type": "action", "id": "new-operation", "title": "Nova Operação", "url": "/purchases/new"}
  ]
}
```

**Busca em:**
- `purchase_import_operation.name`
- `purchase_item.product_name`
- `purchase_item.ncm_code`
- `purchase_order.name`
- Ações estáticas (nova operação, sync, etc.)
- Rotas de navegação

#### Fase 3: Busca por Atalhos e Histórico (30min)
- Histórico das últimas 5 buscas
- Atalhos frequentes baseados em uso
- Keyboard navigation (↑↓ para navegar, Enter para selecionar)

### Impacto na UX
```
Antes: 4-5 cliques para encontrar qualquer coisa
Depois: Ctrl+K → digitar → Enter (3 ações, <2 segundos)
```

---

## Resumo de Impacto

| Item | Esforço | Impacto UX | Complexidade |
|------|---------|------------|--------------|
| Toasts + Skeletons | 🟡 4-5h | 🔴 Transformador | Baixa |
| Waterfall Chart | 🟡 3-4h | 🟡 Diferencial | Média |
| Command Palette | 🟡 3-4h | 🔴 Transformador | Média |

> **Recomendação:** Começar pelos **Toasts + Skeletons** (impacto global em toda a plataforma), depois **Command Palette** (muda completamente a forma de usar o ERP), e por último **Waterfall Chart** (visual poderoso mas restrito ao módulo de compras).
