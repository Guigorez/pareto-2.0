# Referência visual do frontend — 05/09/2026

A implementação de `/vendas` e as imagens fornecidas pelo usuário são a referência principal. Tarefas é a referência complementar para filtros, Kanban e formulários. Esta revisão atualiza as medidas históricas de DESIGN_SYSTEM.md; não altera regras de negócio.

## Medidas e componentes

Medidas em pixels CSS com escala padrão; zoom do navegador, fontes e personalizações podem alterar o tamanho aparente das capturas.

| Elemento | Padrão |
| --- | --- |
| Ação no cabeçalho | 44 px, texto 12 px, ícone 14 px, borda de 1 px, raio `rounded-lg` |
| Campo/filtro de Tarefas | 40 px desktop, mínimo de 44 px mobile |
| Grupo segmentado de Tarefas | 40 px externos no desktop, incluindo borda e padding; botão interno de 30 px |
| Título da página | 24 px, bold, tracking-tight, font-display |
| Valor do KPI | 24 px desktop / 18 px mobile, bold, tabular-nums |
| Cabeçalho do KPI | padding 10 px vertical e 16 px horizontal no desktop |
| Corpo do KPI | padding 16 px desktop / 12 px mobile |
| Texto auxiliar do KPI | 11 px, muted-foreground, espaçamento superior de 6 px |
| Grid dos KPIs | 2 colunas mobile e 4 desktop; gaps de 8 / 14 px |
| Cabeçalho de tabela | padding 16 x 24 px desktop; 12 x 16 px mobile |
| Barra de filtros da tabela | padding 16 px |
| Rodapé da tabela | padding 12 x 24 px desktop; 12 x 16 px mobile |
| Formulário lateral de Tarefas | mesmo recuo de 24 px no cabeçalho, corpo e rodapé; 16 px mobile |

## Responsabilidade dos wrappers

`MainLayoutWrapper` organiza o frame e `ModuleLayout` fornece o wrapper comum de Vendas, Financeiro, Operações, Compras, Marketing, Configurações e Tarefas. Os recuos externos existentes foram preservados. Não adicionar padding lateral independente a uma rota sem medir sua composição com esses wrappers.

Dentro dos cards, medir separadamente a distância entre a borda e o conteúdo. Cabeçalho, corpo e rodapé precisam de recuos explícitos; componentes como `SheetHeader` já têm padding próprio. Quando seu pai fornece o recuo, usar `p-0` no filho para não somar duas margens internas.

## Implementação desta revisão

- `Button`: variantes `action` (44 px) e `field` (40 px), mantendo os tamanhos compactos existentes.
- `PageHeader`: ações textuais e selects seguem a altura de Vendas. Botões de ícone e `xs` mantêm sua densidade.
- `SelectTrigger`: tamanho calculado por classe simples, permitindo que `className` sobrescreva a altura sem disputar especificidade com `data-[size]`.
- `KpiCard` e `KpiGrid`: usados também por Vendas, removendo a duplicação de estrutura. Badges preservam as cores emerald/rose e os valores continuam em foreground.
- `DataTableShell`: cabeçalho, filtros e rodapé seguem os recuos da tabela de produtos de Vendas.
- Tarefas: título, ações, filtros e segmentos alinhados; padding duplicado do cabeçalho do editor removido; campos uniformes; rolagem restrita ao corpo com rodapé visível; colunas de formulário se empilham em telas pequenas.

## Alcance e continuidade

As mudanças compartilhadas alcançam os consumidores de `PageHeader`, `SelectTrigger`, `KpiCard` e `DataTableShell`, incluindo Financeiro, Lançamentos, Conciliação e Inventário. A revisão específica de página nesta etapa cobre Vendas e Tarefas. Cards, toolbars e modais construídos manualmente nos demais módulos ainda precisam de comparação individual; não devem ser considerados integralmente auditados por esta revisão.

Para refinar outra página: comparar primeiro seus recuos com Vendas, reaproveitar os componentes acima e só então ajustar as estruturas específicas. Cores de status mantêm seu significado; crescimento de despesa, por exemplo, não deve ser pintado de verde apenas por ter sinal positivo.
