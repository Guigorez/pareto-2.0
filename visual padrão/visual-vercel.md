# Visual Vercel - Design System Guidelines

Este documento serve como o "Single Source of Truth" (Fonte Única de Verdade) para o padrão visual Vercel-inspired adotado no sistema Pareto. Qualquer nova tela, aba ou componente deve seguir estritamente estas regras de cores, tipografia, bordas, gráficos e paginação.

---

## 1. Filosofia de Design
O design é **Clean, Elegante, Direto e Monocromático**. Ele foi pensado para se assemelhar a um painel de alta performance e engenharia moderna:
- **Redução Máxima de Ruído Visual:** Sem badges excessivos, ícones desnecessários ou cores chamativas sem propósito.
- **Achromatic Minimalism:** Foco em contrastes de preto, branco e escala progressiva de cinzas/grafite (Zinc/Slate). Cores vivas apenas para semântica crítica.
- **Espaçamento e Tipografia Proporcionais:** Sem textos encavalados ou sobreposições desordenadas.
- **Transparência e Bordas Finas:** Estrutura delimitada por bordas sutis (`border border-border/80`), cantos arredondados consistentes (`rounded-md`, `rounded-lg`, `rounded-xl`) e fundos translúcidos ou sólidos limpos.

---

## 2. Paleta de Cores e Fundo (Backgrounds)

O sistema suporta Dark e Light mode com tokens semânticos:

- **Canvas da Página:** `bg-background` (Light: `#ffffff` / Dark: `#000000` ou `#09090b`).
- **Cards e Painéis:** `bg-card` (Light: `#ffffff` / Dark: `#18181b` ou `#0a0a0a`) com `border border-border`.
- **Headers Internos de Cards:** `bg-[#fbfbfb] dark:bg-[#18181b]` com `border-b border-border`.
- **Popovers / Menus / Dropdowns:** `bg-popover text-popover-foreground border border-border shadow-lg`.
- **Hover States:** `hover:bg-muted/40 transition-colors`.

---

## 3. Tipografia e Hierarquia

* **Texto Comum / Títulos / Labels:** `font-sans` (Inter, Geist Sans).
* **Valores Numéricos / Moedas / IDs / Métricas:** Sempre `font-mono tabular-nums`.

### Escala de Textos no Dashboard
- **Valores de KPI Hero:** `text-2xl font-bold font-mono tracking-tight text-foreground`.
- **Valores Centrais de Gráficos (Donut):** `text-base font-bold tracking-tight text-foreground font-sans`.
- **Títulos de Seção / Cards:** `text-sm font-semibold text-foreground tracking-tight`.
- **Labels e Descrições de Apoio:** `text-xs text-muted-foreground font-medium`.
- **Micro-labels / Subtítulos:** `text-[10px]` ou `text-[11px] text-muted-foreground`.

---

## 4. Cards de Métricas (KPI Cards)

Os cartões de métricas devem ser extremamente limpos, objetivos e sem poluição visual.

```tsx
<div className="p-6 border border-border rounded-xl bg-card shadow-2xs">
    <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Ticket Médio</span>
        <ShoppingBag className="w-4 h-4 text-muted-foreground/70" />
    </div>
    <div className="mt-3">
        <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
            R$ 485,20
        </span>
        <p className="text-[11px] text-muted-foreground mt-1">
            Média por pedido aprovado
        </p>
    </div>
</div>
```

> **Regra de Limpeza:** Não adicionar badges de porcentagem de crescimento (`+2.5%`) nos KPIs a menos que haja um filtro comparativo direto e explícito selecionado pelo usuário.

---

## 5. Gráficos (Recharts Standards)

### 5.1 Gráficos de Linha / Área (Tendências e Desempenho)
- **Grid Cartesiano:** Sem linhas verticais. Linhas horizontais com `strokeDasharray="3 3"` e cor transparente sutil (`stroke="hsl(var(--border))"`).
- **Eixos (X/Y):** Sem linhas de eixos (`axisLine={false}`) e sem marcas de tick (`tickLine={false}`).
- **Curvas:** `strokeWidth={2}` com gradientes suaves na área inferior.

### 5.2 Distribuição de Canais / Pipeline (Multi-Segment Progress + Breakdown)
Para consolidar faturamento e volume de pedidos no mesmo card **sem poluir com botões de alternância (Fat. / Ped.)**:

1. **Barra Superior Multi-Segmento (Stacked Bar):**
   Uma única barra horizontal arredondada (`h-2.5 bg-muted/40 rounded-full overflow-hidden flex mb-6`), onde cada segmento representa a participação (% do faturamento) de cada canal em tons monocromáticos.
   ```tsx
   <div className="w-full h-2.5 bg-muted/40 rounded-full overflow-hidden flex mb-6">
       {channels.map((c) => (
           <div 
               key={c.name}
               className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
               style={{ width: `${c.share}%`, backgroundColor: c.color }}
           />
       ))}
   </div>
   ```

2. **Lista de Detalhamento Consolidada:**
   Cada linha traz o indicador circular de cor, nome do canal, métricas combinadas de pedidos + faturamento, mini-barra de progresso e porcentagem de participação:
   ```tsx
   <div className="space-y-4">
       {channels.map((item) => (
           <div key={item.name} className="flex items-center justify-between gap-4">
               {/* Esquerda: Dot, Nome e Subtítulo (pedidos · faturamento) */}
               <div className="flex items-center gap-3 min-w-0">
                   <span 
                       className="w-2.5 h-2.5 rounded-full shrink-0" 
                       style={{ backgroundColor: item.color }} 
                   />
                   <div className="min-w-0">
                       <p className="text-xs font-semibold text-foreground truncate">
                           {item.name}
                       </p>
                       <p className="text-[11px] text-muted-foreground font-normal mt-0.5">
                           {item.orders} {item.orders === 1 ? 'pedido' : 'pedidos'} · {formatCurrency(item.revenue)}
                       </p>
                   </div>
               </div>

               {/* Direita: Mini barra e Porcentagem */}
               <div className="flex items-center gap-3 shrink-0">
                   <div className="w-14 sm:w-16 h-1.5 bg-muted/60 rounded-full overflow-hidden">
                       <div 
                           className="h-full rounded-full transition-all duration-500"
                           style={{ 
                               width: `${Math.max(item.share, 4)}%`, 
                               backgroundColor: item.color 
                           }}
                       />
                   </div>
                   <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums w-8 text-right">
                       {item.share.toFixed(0)}%
                   </span>
               </div>
           </div>
       ))}
   </div>
   ```

### 5.3 Ranking de Barras Horizontais (Localização)
- Nomes completos de estados e cidades (sem abreviações confusas).
- Barra de progresso fina (`h-1 bg-muted/60 rounded-full`) com preenchimento sólido `bg-foreground`.
- Porcentagem de participação em destaque alinhada à direita (`font-mono font-bold text-xs`).

---

## 6. Grid Dinâmico & Controle de Visibilidade de Gráficos

O usuário deve ter controle individual sobre quais gráficos deseja visualizar na tela:

```tsx
const [visibleCharts, setVisibleCharts] = useState({
    trend: true,
    channels: true,
    location: true,
})

const hasSideCards = visibleCharts.channels || visibleCharts.location
```

- **Grid Adaptativo:** Quando os cards laterais são ocultados, a tabela de dados expande automaticamente de `lg:col-span-8` para `lg:col-span-12` (largura total).
- **Menu Dropdown de Visibilidade:**
```tsx
<DropdownMenu>
    <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 text-xs">
            <Eye className="w-3.5 h-3.5 text-muted-foreground" />
            Visualização de Gráficos
            <ChevronDown className="w-3 h-3 opacity-60 ml-1" />
        </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56 p-1 bg-card border border-border">
        <DropdownMenuCheckboxItem
            checked={visibleCharts.trend}
            onCheckedChange={(v) => setVisibleCharts(prev => ({ ...prev, trend: v }))}
        >
            Desempenho de Vendas
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
            checked={visibleCharts.channels}
            onCheckedChange={(v) => setVisibleCharts(prev => ({ ...prev, channels: v }))}
        >
            Canais
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
            checked={visibleCharts.location}
            onCheckedChange={(v) => setVisibleCharts(prev => ({ ...prev, location: v }))}
        >
            Localização
        </DropdownMenuCheckboxItem>
    </DropdownMenuContent>
</DropdownMenu>
```

---

## 7. Tabelas Operacionais & Paginação Padrão Vercel

### 7.1 Alinhamento 1:1 em Linhas Expansíveis
Quando uma linha de tabela se expande para exibir detalhes (ex: `ProductChannelBreakdown`), as colunas da linha filha **devem coincidir exatamente 1:1** com as colunas do cabeçalho da tabela pai (mesma quantidade de `<td>`, mesmos alinhamentos `text-left` / `text-right` e mesmo `colSpan`).

### 7.2 Rodapé de Paginação Padrão Vercel
O rodapé de paginação segue rigorosamente o design clean com caixas transparentes e compactas:

```tsx
{/* Pagination Footer */}
<div className="border-t border-border px-6 py-3 flex items-center justify-between flex-wrap gap-4 text-xs text-muted-foreground">
    {/* Seletor de Linhas por Página */}
    <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Rows per page</span>
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="h-[26px] px-2 bg-transparent border border-border rounded-md text-xs text-foreground flex items-center gap-1.5 hover:bg-muted/40 transition-colors cursor-pointer"
                >
                    <span>{pageSize}</span>
                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[65px] p-1 bg-popover border border-border rounded-md shadow-md">
                {[10, 20, 50, 100].map((size) => (
                    <DropdownMenuItem
                        key={size}
                        onClick={() => {
                            setPageSize(size)
                            setCurrentPage(1)
                        }}
                        className={cn(
                            "text-xs px-2.5 py-1 rounded cursor-pointer justify-center",
                            pageSize === size ? "bg-muted text-foreground font-semibold" : "text-muted-foreground"
                        )}
                    >
                        {size}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    </div>

    {/* Contador e Navegação de Páginas */}
    <div className="flex items-center gap-4">
        <span className="text-xs text-muted-foreground tabular-nums">
            {totalCount === 0 ? '0 of 0' : `${startIndex + 1} - ${endIndex} of ${totalCount}`}
        </span>
        <div className="flex items-center gap-1.5">
            {/* Botão Anterior */}
            <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                className="w-[26px] h-[26px] rounded-md border border-border bg-transparent hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
            >
                <ChevronLeft className="w-3 h-3" />
            </button>

            {/* Botões Numéricos */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(page => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1)
                .map((page, idx, arr) => {
                    const prevPage = arr[idx - 1]
                    const showEllipsis = prevPage && page - prevPage > 1

                    return (
                        <Fragment key={page}>
                            {showEllipsis && <span className="px-1 text-xs text-muted-foreground">...</span>}
                            <button
                                type="button"
                                onClick={() => setCurrentPage(page)}
                                className={cn(
                                    "w-[26px] h-[26px] text-xs rounded-md flex items-center justify-center transition-colors cursor-pointer",
                                    currentPage === page 
                                        ? "border border-border bg-transparent text-foreground font-bold" 
                                        : "text-muted-foreground hover:text-foreground font-normal"
                                )}
                            >
                                {page}
                            </button>
                        </Fragment>
                    )
                })}

            {/* Botão Próximo */}
            <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                className="w-[26px] h-[26px] rounded-md border border-border bg-transparent hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
            >
                <ChevronRight className="w-3 h-3" />
            </button>
        </div>
    </div>
</div>
```

---

## 8. Resumo de Anti-Patterns (O que NÃO fazer)

| ❌ Evitar | ✅ Padrão Correto |
|---|---|
| Donut com cortes brancos (`paddingAngle > 0`) | Donut contínuo e sólido (`paddingAngle={0}`, `stroke="none"`) |
| Tooltip com texto do centro vazando por baixo | Tooltip com `z-50`, fundo opaco `bg-popover` e centro com `z-0` |
| Badges de crescimento decorativos nos KPIs | KPIs limpos focados no valor real e subtítulo explicativo |
| Botões de paginação pesados com fundo cinza | Botões compactos (`26x26px`) com fundo transparente e borda fina |
| Página inativa com caixa ou borda | Página inativa em texto simples; apenas página ativa tem borda |
| Linhas filhas com mais colunas que a tabela | Alinhamento rigoroso 1:1 de colunas entre pai e filho |

