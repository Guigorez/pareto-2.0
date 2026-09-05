> Atualização de 05/09/2026: para medidas de controles, KPIs, tabelas e recuos, consultar [a referência atual do frontend](docs/FRONTEND_VISUAL_BASELINE.md), extraída de Vendas. Os exemplos históricos abaixo não substituem essas medidas.

# Diretrizes de Design & Sistema Visual — Pareto 2.0

> **Documento Oficial de Padronização Visual do Sistema**  
> Este documento consolida a linguagem visual definitiva do Pareto 2.0, baseada na arquitetura e refinamento da página de Vendas (`/vendas`). **Todas as novas páginas, módulos e componentes do sistema devem seguir rigorosamente estes padrões.**

---

## 1. Filosofia de Design & Atmosfera

O Pareto 2.0 adota uma filosofia **Minimalista de Alta Densidade e Alta Precisão (High-Density Engineering SaaS)**, inspirada na precisão gráfica de plataformas modernas como Vercel, Linear e Stripe:

1. **Clareza Cirúrgica:** O design elimina qualquer elemento meramente decorativo. Cada pixel tem propósito analítico.
2. **Micro-Contrastes e Bordas Estruturais:** Em vez de sombras pesadas ou bordas fortes, utilizamos a técnica de *shadow-as-border* com sutis contrastes de fundo (`bg-muted/20`, `border-border`, `shadow-2xs`).
3. **Tipografia Técnica com Números Tabulares:** Uso consistente de fontes geométricas para leitura rápida e `font-mono tabular-nums` para alinhamento perfeito de valores monetários e métricas.
4. **Contexto Dinâmico Inteligente:** O sistema nunca exibe dados redundantes ou estáticos óbvios (ex: $1 = 1$). Todo subtexto se adapta ao período e modo de visualização ativo.

---

## 2. Tipografia

### Fontes e Papéis
- **Display & Headings:** `Geist Sans` (ou `font-display`) com letter-spacing ligeiramente negativo (`tracking-tight`) e pesos `600` (semibold) e `700` (bold).
- **Body & Labels:** `Geist Sans` regular (`400`) e medium (`500`) com tamanhos entre `11px` (`text-[11px]`) e `14px` (`text-sm`).
- **Métricas, Códigos e Datas:** `Geist Mono` (`font-mono tabular-nums`) com kerning numérico fixo para garantir que números fiquem perfeitamente empilhados e alinhados.

### Tabela de Escalas Tipográficas

| Papel | Tamanho / Classe Tailwind | Peso | Tracking | Uso |
| :--- | :--- | :--- | :--- | :--- |
| **KPI Metric** | `text-2xl` (24px) | `700` (Bold) | `tracking-tight` | Números centrais dos cards de KPI |
| **Page Title** | `text-lg` (18px) | `600` (Semibold) | `tracking-tight` | Título da página no Top Bar |
| **Card Header** | `text-sm` (14px) | `600` (Semibold) | `tracking-tight` | Títulos dos cards e seções |
| **Item Title** | `text-xs` (12px) | `600` (Semibold) | `normal` | Nome de canais, cidades, produtos |
| **KPI Subtitle** | `text-[11px]` (11px) | `400` / `500` | `font-mono` | Subtítulo comparativo/contextual do KPI |
| **Item Subtitle**| `text-[11px]` (11px) | `400` (Normal) | `normal` | Linha de apoio (pedidos · faturamento) |
| **Table Head** | `text-[11px]` (11px) | `600` (Semibold) | `tracking-wider uppercase` | Cabeçalhos de tabelas |
| **Micro Badge** | `text-[10px]` (10px) | `500` / `700` | `font-mono` | Badges de variação percentual (%) e tags |

---

## 3. Cores & Tokens Semânticos

### Neutros e Superfícies
- **Fundo Principal (`bg-background`):** `#ffffff` (Dark: `#09090b`)
- **Superfície do Card (`bg-card`):** `#ffffff` (Dark: `#121215`)
- **Sub-Header / Superfície Sutil (`bg-muted/20` ou `bg-muted/30`):** Cria a separação suave de cabeçalho dentro dos cards.
- **Bordas (`border-border`):** `#e4e4e7` (Dark: `#27272a`) com espessura de `1px`.
- **Texto Principal (`text-foreground`):** `#18181b` (Dark: `#fafafa`)
- **Texto Secundário (`text-muted-foreground`):** `#71717a` (Dark: `#a1a1aa`)

### Cores de Status & Badges
- **Crescimento Positivo:** `#10b981` (Emerald)  
  - Badge: `bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20`
  - Símbolo: `↗ +XX.X%`
- **Queda Negativa:** `#ef4444` (Rose/Red)  
  - Badge: `bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20`
  - Símbolo: `↘ -XX.X%`
- **Estabilidade / Sem Variação:**  
  - Badge: `bg-muted/40 text-muted-foreground border-border`
  - Símbolo: `0.0%`
- **Indicador Ao Vivo (Live Status):**  
  - Ponto pulsante: `w-2 h-2 rounded-full bg-emerald-500 animate-pulse` com aura `animate-ping`.

### Paleta Monocromática para Gráficos & Segmentos
Para barras de distribuição e curvas comparativas:
```ts
const chartPalette = [
  '#18181b', // Zinc 900
  '#3f3f46', // Zinc 700
  '#52525b', // Zinc 600
  '#71717a', // Zinc 500
  '#a1a1aa', // Zinc 400
  '#d4d4d8', // Zinc 300
]
```

---

## 4. Top Bar & Seletor de Período

Todas as páginas com contexto analítico devem incluir o **Top Action Bar** padronizado:

```tsx
<div className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border/40 py-3">
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    {/* Lado Esquerdo: Título, Subtítulo e Live Indicator */}
    <div>
      <div className="flex items-center gap-2">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">Vendas</h1>
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Tempo Real
        </span>
      </div>
      <p className="text-xs text-muted-foreground mt-0.5">Visão consolidada de performance e pedidos</p>
    </div>

    {/* Lado Direito: Ações e Seletor de Datas */}
    <div className="flex items-center gap-2">
      {/* Botões de Ação Secundária (Exportar, Visualização, etc.) */}
      {/* Seletor de Data Inteligente */}
    </div>
  </div>
</div>
```

### Regras do Seletor de Datas:
1. **Atalhos Rápidos Padrão (Sem scroll, exatamente 5 itens):**
   - `Hoje`
   - `Ontem`
   - `Semana atual`
   - `Mês atual`
   - `Ano atual`
2. **Motor NLP no Campo de Busca:** Reconhecimento em linguagem natural (`semana passada`, `ano passado`, `15 dias`, `45d`, `julho`, `1º trimestre`, etc.).
3. **Calendário Duplo:** Exibição com `numberOfMonths={2}` para seleção de períodos personalizados.
4. **Modo Comparativo:** Toggle switch integrado para alternar comparação YoY (`vs. ano anterior`), PoP (`vs. período anterior`) ou MoM (`vs. mês anterior`).

---

## 5. Anatomia dos Cards de KPI

Os cards de KPI devem ser organizados em **Grid de 4 colunas** (`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`).

### Estrutura Padrão:
```tsx
<div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
  {/* 1. Micro-Header com título e badge de variação */}
  <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
    <span className="text-xs font-medium text-muted-foreground">{titulo}</span>
    <GrowthBadge growth={growthData} comparisonLabel={comparisonLabel} />
  </div>

  {/* 2. Conteúdo Principal e Subtítulo Inteligente */}
  <div className="p-4 flex-1 flex flex-col justify-between">
    <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
      {valorPrincipal} <span className="text-sm font-normal text-muted-foreground">{unidade}</span>
    </div>
    
    <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
      {subtituloDinamico}
    </p>
  </div>
</div>
```

### Regra do Subtítulo Dinâmico nos KPIs:
- **Card 1 (Faturamento Total):**
  - Se *Este Ano* $\rightarrow$ `Faturamento do ano passado: R$ x.xxx.xxx,xx`
  - Se *Este Mês* $\rightarrow$ `Faturamento do mês anterior: R$ xxx.xxx,xx`
  - Se *Esta Semana* $\rightarrow$ `Faturamento da semana anterior: R$ xxx.xxx,xx`
  - Se *Hoje* $\rightarrow$ `Faturamento do mês: R$ xxx.xxx,xx`
  - Se *Modo Comparativo Ativo* $\rightarrow$ `vs. R$ xxx.xxx,xx (vs. ano anterior)`
- **Card 2 (Pedidos Consolidados):**
  - Se *Hoje/Ontem* $\rightarrow$ `Média do mês: 51 ped./dia`
  - Se *Ano Passado* $\rightarrow$ `Média: 5 ped./dia`
  - Se *Este Ano* $\rightarrow$ `Média: 19 ped./dia`
  - Se *Modo Comparativo Ativo* $\rightarrow$ `vs. 1.200 ped. (vs. período anterior)`

---

## 6. Cards de Distribuição & Pipeline (Canais & Localização)

Cards de distribuição lateral (`lg:col-span-4`) compartilham a mesma identidade visual:

### 1. Barra Multi-Segmentada no Topo:
- Altura fina (`h-2.5`), cantos arredondados (`rounded-full`), fundo sutil `bg-muted/40`.
- Segmentos coloridos com largura proporcional (`width: ${share}%`).

### 2. Legenda 100% Alinhada com a Barra (Ex: Estados):
- Cada coluna de sigla e percentual possui a **mesma largura exata** do segmento correspondente (`style={{ width: `${st.share}%` }}`), garantindo alinhamento centralizado sob a barra:
```tsx
<div className="w-full flex">
  {stateSegments.map((st) => (
    <div 
      key={st.uf} 
      className="flex items-center justify-center gap-1 text-center overflow-hidden px-0.5" 
      style={{ width: `${st.share}%` }}
    >
      <span className="font-bold text-[11px] text-foreground font-mono truncate">{st.uf}</span>
      {st.share >= 8 && (
        <span className="text-[10px] text-muted-foreground font-mono shrink-0">{st.share.toFixed(0)}%</span>
      )}
    </div>
  ))}
</div>
```

### 3. Lista de Itens (Rankings):
- **Dot colorido:** `w-2.5 h-2.5 rounded-full` com a cor do canal ou estado.
- **Nome do Item:** `text-xs font-semibold text-foreground truncate`.
- **Subtítulo Rico:** `text-[11px] text-muted-foreground` (`X pedidos · R$ XX.XXX,XX`).
- **Direita:** Mini barra de progresso (`w-14 sm:w-16 h-1.5 bg-muted/60 rounded-full`) + percentual mono (`tabular-nums w-8 text-right`).

---

## 7. Tabelas & Listagens Analíticas

Para tabelas (ex: Top Produtos, Inventário, Pedidos, Clientes):

1. **Container:** `border border-border rounded-lg bg-card overflow-hidden shadow-2xs`.
2. **Cabeçalho:** `bg-muted/20 border-b border-border py-3 px-4 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider`.
3. **Linhas:** `border-b border-border/50 hover:bg-muted/10 transition-colors py-3 px-4`.
4. **Alinhamento Numérico:**
   - Textos e nomes à esquerda.
   - Categorias e status centralizados.
   - Quantidades, preços, faturamento e margens **sempre alinhados à direita com `font-mono tabular-nums`**.
5. **Busca e Ações:** Input de busca com ícone de lupa, debounce e contador de registros encontrados.

---

## 8. Checklist de Qualidade para Novas Telas

Antes de lançar uma nova tela ou refatorar uma existente no Pareto 2.0, valide:

- [ ] A página utiliza a fonte **Geist Sans** para títulos e **Geist Mono** para valores numéricos/datas?
- [ ] Os cards de KPI possuem o micro-header com fundo `bg-muted/20` e borda inferior `border-b border-border`?
- [ ] As variações percentuais utilizam o componente `GrowthBadge` com as cores semânticas corretas?
- [ ] O seletor de data inclui os 5 atalhos padrão e motor de NLP?
- [ ] Todos os valores monetários usam `formatCurrency` ou `formatCurrencyWithCents`?
- [ ] As barras de progresso e distribuições usam a paleta monocromática oficial?
- [ ] O layout é 100% responsivo em Mobile, Tablet e Desktop?
