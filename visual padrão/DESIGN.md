# Pareto 2.0 — Design System

> Padrão visual oficial do Pareto 2.0. Toda nova página ou módulo **deve** seguir este documento.
> Referência de implementação: `PurchasesExplorer.tsx` (módulo Compras).

---

## 1. Filosofia

| Princípio | Descrição |
|---|---|
| **Density-First** | Máximo de informação útil por pixel. Evitar whitespace excessivo. |
| **Edge-to-Edge** | Conteúdo ocupa 100% da largura disponível. Sem `container`, sem `max-width`. |
| **Flat Integration** | Módulos não são "cards flutuantes". Eles **são** a página — sem bordas externas, sem sombras de container, sem rounded corners no nível raiz. |
| **Achromatic Minimalism** | Paleta baseada em Slate. Cor é usada apenas para semântica (status, alertas, destaque de valor). |
| **Table as Protagonist** | A tabela operacional é o elemento central. Tudo ao redor é apoio contextual. |

---

## 2. Paleta de Cores

### 2.1 Fundação (uso primário)

| Token | Valor | Uso |
|---|---|---|
| `bg-white` | `#ffffff` | Fundo principal de página e linhas de tabela |
| `bg-slate-50` | `#f8fafc` | Fundo de headers, linhas expandidas, hover states |
| `bg-slate-50/30` | `rgba(248,250,252,0.3)` | Fundo de sidebar e barras de título |
| `border-slate-100` | `#f1f5f9` | Todas as divisões horizontais e verticais |
| `border-slate-200` | `#e2e8f0` | Bordas de inputs, badges, e kbd |

### 2.2 Tipografia de cor

| Token | Valor | Uso |
|---|---|---|
| `text-slate-900` | `#0f172a` | Títulos, valores primários, nomes de operação |
| `text-slate-700` | `#334155` | Valores secundários, texto de detalhamento |
| `text-slate-600` | `#475569` | Labels de status, texto de corpo |
| `text-slate-500` | `#64748b` | Labels de breakdown, texto auxiliar |
| `text-slate-400` | `#94a3b8` | Section headers (UPPERCASE), placeholders, metadados |
| `text-slate-300` | `#cbd5e1` | IDs numéricos, empty states, elementos terciários |

### 2.3 Cores Semânticas (uso restrito — apenas para status e indicadores)

| Cor | Tailwind | Uso Permitido |
|---|---|---|
| 🟢 Emerald | `bg-emerald-400` / `bg-emerald-500` | Status "Entregue", indicador de sistema ativo |
| 🟡 Amber | `bg-amber-400` | Status "Negociação" |
| 🟠 Orange | `bg-orange-400` / `bg-orange-500` | Status "Fabricação" / "Estufagem" |
| 🔵 Sky/Blue | `bg-sky-400` / `bg-blue-400` | Status "Embarcado" / "Transporte" |
| 🔴 Red/Rose | `bg-red-400` / `bg-rose-500` / `text-rose-600` | Status "Aduana", valores negativos, urgência |

> **⛔ PROIBIDO:** Usar cores semânticas em fundos, containers ou elementos decorativos.
> Cor só aparece em **dots** (`w-1.5 h-1.5 rounded-full`), **valores numéricos** de destaque, e **barras de progresso**.

---

## 3. Tipografia

### 3.1 Escala de Tamanhos

| Tamanho | Classe | Uso |
|---|---|---|
| **8px** | `text-[8px]` | Legendas de gráfico (FOB / TAX / LOG) |
| **9px** | `text-[9px]` | Section headers UPPERCASE, labels de KPI |
| **10px** | `text-[10px]` | Status labels, sidebar headers, badges de contagem |
| **11px** | `text-[11px]` | Labels de breakdown, valores de detalhe, IDs, fornecedor |
| **12px** | `text-[12px]` | Texto de input, eventos de timeline |
| **13px** | `text-[13px]` | Nomes de operação, valores monetários na tabela |
| **14px** | `text-[14px]` | Título principal da seção (único por módulo) |
| **15-16px** | `text-[15px]` / `text-[16px]` | Valores de KPI strip |
| **20px** | `text-[20px]` | Números hero em cards de resumo expandido |

### 3.2 Font Families

| Família | Classe | Uso |
|---|---|---|
| **System (Inter/Geist)** | *(default)* | Todo texto de interface: títulos, labels, descrições |
| **Monospace** | `font-mono` | Todos os números, valores monetários, IDs, datas, câmbio |

### 3.3 Font Weights

| Weight | Classe | Uso |
|---|---|---|
| `400` (Regular) | *(default)* | Descrições, texto de apoio |
| `500` (Medium) | `font-medium` | Labels de breakdown, nomes de fornecedor |
| `600` (Semibold) | `font-semibold` | Nomes de operação, títulos de linha |
| `700` (Bold) | `font-bold` | Section headers, KPI values, títulos, badges |

### 3.4 Letter Spacing

| Valor | Classe | Uso |
|---|---|---|
| `0.15em` | `tracking-[0.15em]` | Section headers e labels de KPI (UPPERCASE) |
| `0.2em` | `tracking-[0.2em]` | Sidebar section headers (UPPERCASE) |
| `tight` | `tracking-tight` | Título principal do módulo |
| `wide` | `tracking-wide` | Labels de status |
| `widest` | `tracking-widest` | Empty states, loading states |

---

## 4. Layout & Grid

### 4.1 Container da Página (`page.tsx`)

```tsx
// ✅ CORRETO
<div className="w-full bg-white">
    <ModuleExplorer />
</div>

// ❌ ERRADO — cria efeito "página dentro de página"
<div className="container mx-auto py-6">
<div className="max-w-7xl mx-auto px-4">
<div className="rounded-xl border shadow-sm">
```

**Regras:**
- `w-full` — sempre 100%
- `bg-white` — fundo branco contínuo
- Sem `padding`, sem `margin`, sem `max-width`
- O componente filho controla seu próprio padding interno (`px-8`)

### 4.2 Container Raiz do Módulo

```tsx
<div className="w-full bg-white pt-11">
```

- `pt-11` compensa a altura do `SecondaryHeader` fixo (44px = `h-11`)
- **Sem** `rounded-xl`, `border`, `shadow-sm`, ou `overflow-hidden`

### 4.3 Grid Principal (Table + Sidebar)

```
┌──────────────────────────────────────────────────────┬────────────┐
│  col-span-10 (Tabela Operacional)                    │ col-span-2 │
│                                                      │ (Sidebar)  │
│  Protagonista — dados, linhas expandíveis            │ Contexto   │
└──────────────────────────────────────────────────────┴────────────┘
```

```tsx
<div className="grid grid-cols-12">
    <div className="col-span-12 lg:col-span-10 border-r border-slate-100">
        {/* Tabela */}
    </div>
    <div className="col-span-12 lg:col-span-2 hidden lg:block bg-slate-50/30">
        {/* Sidebar contextual */}
    </div>
</div>
```

**Regras:**
- Em telas `< lg`, sidebar desaparece (`hidden lg:block`)
- Tabela ocupa 100% em mobile (`col-span-12`)
- Divisor vertical: `border-r border-slate-100`

### 4.4 Padding Padrão

| Zona | Padding |
|---|---|
| **Linhas de tabela** | `px-8 py-4` |
| **Headers de tabela** | `px-8 py-3` |
| **Barra de título** | `px-8 py-3` |
| **KPI cells** | `px-8 py-4` |
| **Sidebar sections** | `p-6` |
| **Área expandida** | `px-10 py-8` |

---

## 5. Componentes

### 5.1 Barra de Título (Module Header)

```
┌─ ● ─── Operações de Importação ─── [2 REGISTROS] ──────── [🔍 Filtrar...  /] ─┐
└────────────────────────────────────────────────────────────────────────────────┘
```

```tsx
<div className="flex items-center justify-between px-8 py-3 border-b border-slate-100 bg-slate-50/30">
```

**Composição:**
- **Status dot**: `w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]`
- **Título**: `text-[14px] font-bold tracking-tight text-slate-900`
- **Badge de contagem**: `text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-100`
- **Search input**: `h-9 pl-3 pr-10 text-[12px] rounded-lg border border-slate-200 outline-none w-[320px]`
- **Kbd hint dentro do input**: `text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-400`

### 5.2 KPI Strip

```
┌─ TOTAL LANDED ─┬─ IMPOSTOS DI ──┬─ CÂMBIO MÉDIO ─┬─ CONTAINERS ──┬─ UNIDADES ──┐
│  R$ 1.200.000  │  R$ 180.000    │  R$ 5.2340     │  12           │  45.000     │
└────────────────┴────────────────┴────────────────┴───────────────┴─────────────┘
```

```tsx
<div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-slate-100 border-b border-slate-100">
    <div className="px-8 py-4 bg-white border-r border-slate-100 last:border-r-0">
        <div className="text-[9px] font-bold uppercase tracking-[0.15em] mb-1 text-slate-400">
            {label}
        </div>
        <div className="text-[16px] font-mono font-bold text-slate-900">
            {value}
        </div>
    </div>
</div>
```

**Regras:**
- Responsivo: `grid-cols-2` em mobile → `md:grid-cols-5`
- `gap-px bg-slate-100` cria divisores de 1px entre as células
- Valor primário (primeiro KPI): `text-slate-900`
- Valores secundários: `text-slate-600`
- Label: sempre `text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400`

### 5.3 Tabela de Dados (Table Header)

```tsx
<div className="hidden md:grid grid-cols-12 px-8 py-3 text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400 bg-slate-50/50 border-b border-slate-100">
```

**Regras:**
- Hidden em mobile (`hidden md:grid`)
- Grid de 12 colunas interna
- Fundo: `bg-slate-50/50`
- Texto: `text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400`

### 5.4 Linha de Tabela (Table Row)

```tsx
<div className={`grid grid-cols-1 md:grid-cols-12 items-center px-8 py-4 cursor-pointer transition-all gap-2 md:gap-0 ${isExpanded ? 'bg-slate-50' : 'hover:bg-slate-50/50'}`}>
```

**Composição de dados na linha:**
- **ID numérico**: `text-[11px] font-mono text-slate-300`
- **Nome**: `text-[13px] font-semibold leading-tight text-slate-900`
- **Descrição (subtitle)**: `text-[11px] text-slate-400 mt-0.5 line-clamp-1`
- **Status**: dot `w-1.5 h-1.5 rounded-full` + `text-[10px] font-bold text-slate-600 tracking-wide`
- **Valor monetário**: `text-[13px] font-mono font-bold text-slate-900`
- **Valor secundário (câmbio)**: `text-[11px] font-mono text-slate-500`
- **Texto auxiliar (fornecedor)**: `text-[11px] truncate text-slate-600 font-medium`
- **Data**: `text-[10px] font-mono text-slate-400`

**Divisor entre linhas**: `divide-y divide-slate-50`

**Estados:**
- Default: `bg-white` (implícito)
- Hover: `hover:bg-slate-50/50`
- Expanded: `bg-slate-50`

### 5.5 Área Expandida (Inline Detail)

```tsx
<div className="px-10 py-8 grid grid-cols-1 md:grid-cols-3 gap-10 bg-white border-y border-slate-100 shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]">
```

**Regras:**
- Grid `md:grid-cols-3` para breakdown em colunas
- Sombra interna sutil: `shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]`
- Bordas top/bottom: `border-y border-slate-100`
- Padding maior que a tabela: `px-10 py-8`

**Section header dentro da expansão:**
```tsx
<h4 className="text-[10px] font-bold uppercase tracking-[0.15em] mb-4 text-slate-400">
```

**Linha de breakdown:**
```tsx
<div className="flex justify-between items-center">
    <span className="text-[11px] text-slate-500">{label}</span>
    <span className="text-[11px] font-mono font-medium text-slate-700">{value}</span>
</div>
```

**Linha de total (divider + bold):**
```tsx
<div className="flex justify-between pt-3 mt-1 border-t border-slate-100">
    <span className="text-[11px] font-bold text-slate-900">Total</span>
    <span className="text-[13px] font-mono font-bold text-slate-900">{value}</span>
</div>
```

**Mini-card dentro da expansão:**
```tsx
<div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
    <div className="text-[9px] font-bold uppercase text-slate-400 mb-1">{label}</div>
    <div className="text-[20px] font-bold font-mono text-slate-900">{value}</div>
</div>
```

### 5.6 Botão de Ação Principal

```tsx
<button className="w-full h-10 text-[11px] font-bold uppercase tracking-widest rounded-lg transition-all bg-slate-900 text-white hover:bg-black flex items-center justify-center shadow-sm active:scale-[0.98]">
    Abrir Detalhes →
</button>
```

**Regras:**
- Fundo: `bg-slate-900` → hover: `bg-black`
- Texto: `text-white text-[11px] font-bold uppercase tracking-widest`
- Shape: `rounded-lg` (8px)
- Altura fixa: `h-10`
- Micro-animação: `active:scale-[0.98]`
- Shadow: `shadow-sm`

### 5.7 Sidebar Contextual

**Container**: `col-span-2 hidden lg:block bg-slate-50/30`

**Section:**
```tsx
<div className="p-6 border-b border-slate-100">
    <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] mb-5 text-slate-400">
        {sectionTitle}
    </h3>
</div>
```

**Progress bar:**
```tsx
<div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
    <div className="h-full rounded-full bg-{color}" style={{ width: `${pct}%` }} />
</div>
```

**Stacked bar (composição de custo):**
```tsx
<div className="flex h-2 rounded-full overflow-hidden bg-slate-100 shadow-inner">
    <div className="h-full" style={{ width: '60%', background: '#94a3b8' }} />
    <div className="h-full" style={{ width: '25%', background: '#fb7185' }} />
    <div className="h-full" style={{ width: '15%', background: '#60a5fa' }} />
</div>
```

### 5.8 Timeline

```tsx
<div className="flex items-start gap-4">
    <div className="flex flex-col items-center mt-1">
        <div className="w-2 h-2 rounded-full ring-4 bg-rose-500 ring-rose-50" />
        <div className="w-px h-8 bg-slate-100 mt-1" />  {/* conector vertical */}
    </div>
    <div>
        <div className="text-[11px] font-mono font-bold text-rose-600">{date}</div>
        <div className="text-[12px] font-medium text-slate-700 mt-0.5 leading-snug">{event}</div>
    </div>
</div>
```

**Variante urgente**: `bg-rose-500 ring-rose-50` + `text-rose-600`
**Variante normal**: `bg-slate-300 ring-slate-50` + `text-slate-400`

---

## 6. SecondaryHeader (Navegação de Abas)

O header secundário é fixo abaixo do header principal. **Não pertence ao módulo** — é global.

```tsx
<div className="fixed top-14 right-0 z-20 h-11 border-b border-slate-100 bg-white/80 backdrop-blur-md px-6 transition-all duration-300">
```

### Tab Button

```tsx
<button className="relative h-11 px-3 text-sm font-medium transition-colors hover:text-slate-900 whitespace-nowrap">
    {label}
    {active && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 animate-in fade-in slide-in-from-bottom-1 duration-200" />
    )}
</button>
```

**Estados:**
- Ativo: `text-slate-900` + underline `h-0.5 bg-slate-900`
- Inativo: `text-slate-500`
- Hover: `hover:text-slate-900`

---

## 7. Estados Especiais

### 7.1 Loading

```tsx
<div className="flex h-64 items-center justify-center bg-white">
    <div className="text-[11px] font-mono text-slate-400 animate-pulse uppercase tracking-widest">
        Carregando dados operacionais...
    </div>
</div>
```

### 7.2 Empty State

```tsx
<div className="p-12 text-center">
    <div className="text-[11px] font-mono text-slate-300 uppercase tracking-widest">
        Nenhuma operação encontrada para este filtro.
    </div>
</div>
```

### 7.3 Status Dots

| Tamanho | Classe | Uso |
|---|---|---|
| Micro | `w-1.5 h-1.5 rounded-full` | Inline em linhas de tabela, legends de composição |
| Small | `w-2 h-2 rounded-full` | Status dots em sidebar, timeline, header |
| Com glow | `shadow-[0_0_8px_rgba(R,G,B,0.4)]` | Indicador de sistema ativo (apenas 1 por módulo) |
| Com ring | `ring-4 ring-{color}-50` | Timeline dots |

---

## 8. Formatação de Números

Todos os valores numéricos usam `font-mono`.

```tsx
// BRL completo
new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value)
// → R$ 1.200.000

// USD completo
new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
// → $45,000

// Compacto (para sidebar / espaços reduzidos)
if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(1)}M`
if (v >= 1_000) return `R$ ${(v / 1_000).toFixed(0)}K`
// → R$ 1.2M, R$ 180K

// Câmbio (4 casas decimais no KPI, 2 na tabela)
value.toFixed(4) // KPI strip
value.toFixed(2) // inline na tabela

// Quantidade
value.toLocaleString('pt-BR')
// → 45.000

// Data (curta, sem ano)
new Date(date).toLocaleDateString('pt-BR').slice(0, 5)
// → 10/05
```

---

## 9. Responsividade

| Breakpoint | Comportamento |
|---|---|
| `< md` (mobile) | KPI strip: `grid-cols-2`. Table header: hidden. Linhas: stack vertical. |
| `md` | KPI strip: `grid-cols-5`. Table header: visible. Linhas: grid 12-col. |
| `< lg` | Sidebar: hidden. Tabela: `col-span-12`. |
| `lg+` | Sidebar: visible (`col-span-2`). Tabela: `col-span-10`. |

---

## 10. Anti-Patterns (O que NÃO fazer)

| ❌ Proibido | ✅ Correto |
|---|---|
| `container mx-auto` | `w-full` |
| `max-w-7xl` / `max-w-6xl` | Sem max-width |
| `rounded-xl border shadow` no root | `bg-white w-full` sem decoração |
| `py-6 px-8` no `page.tsx` | Padding zero no page, `px-8` no componente |
| Cores vibrantes em fundos | Cores apenas em dots e valores semânticos |
| `text-base` / `text-lg` para labels | `text-[9px]` a `text-[14px]` — escala precisa |
| Font sans para números | `font-mono` para todos os valores numéricos |
| Cards com `rounded-lg border shadow` para agrupar seções | Divisores `border-b border-slate-100` entre seções flat |
| Bottom bars / footers redundantes | Sem barras de rodapé — informação vai no KPI strip ou sidebar |
| Botões coloridos (blue, green) | `bg-slate-900 hover:bg-black text-white` |

---

## 11. Checklist para Novas Páginas

Antes de submeter uma nova página, confirme:

- [ ] **Page wrapper** é `w-full bg-white` sem padding
- [ ] **Componente raiz** tem `pt-11` para compensar o SecondaryHeader
- [ ] **Nenhuma borda**, rounded, ou shadow no container raiz
- [ ] **KPI strip** presente com métricas do domínio
- [ ] **Tabela** usa grid 12-col com `px-8 py-4` nas linhas
- [ ] **Todos os números** usam `font-mono`
- [ ] **Section headers** são `text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400`
- [ ] **Cores** usadas apenas para status dots e valores semânticos
- [ ] **Sidebar** (se aplicável) em `col-span-2` com `bg-slate-50/30`
- [ ] **Empty state** e **loading** seguem o padrão monospace uppercase
- [ ] **Nenhuma bottom bar** presente
- [ ] **Responsivo**: sidebar esconde em `< lg`, KPI ajusta em `< md`
