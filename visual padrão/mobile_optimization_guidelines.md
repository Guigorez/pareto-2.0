# Guia de Otimização Extrema para Mobile 📱

Este documento registra todas as técnicas e ajustes estruturais aplicados para transformar a visualização da página de Performance de Vendas em uma experiência mobile "impecável" e de alta densidade.

> [!CAUTION]
> **REGRA DE OURO MÁXIMA: "NÃO MEXA NO DESKTOP"**
> Nenhuma destas alterações pode impactar telas maiores. Para garantir isso, **absolutamente todos** os ajustes CSS descritos abaixo utilizaram a arquitetura mobile-first do TailwindCSS. As classes base foram modificadas para telas pequenas, enquanto as classes antigas do desktop foram preservadas e "blindadas" usando os prefixos `md:` ou `lg:` (ex: o padding base mudou para `p-2`, mas foi adicionado `md:p-6` para manter o desktop idêntico).

---

## 1. Cards de KPI (Indicadores Principais)
O objetivo foi espremer os cards para que o usuário visse o máximo de dados sem precisar fazer *scroll* horizontal agressivo.

* **Largura e Dimensões:** Substituição de larguras relativas (`w-full`) por larguras mínimas extremamente reduzidas (`min-w-[70px]`, `min-w-[85px]`).
* **Paddings Cirúrgicos:** Redução drástica das bordas internas de `p-4` para `p-1.5` ou `p-2`. Apenas o espaço essencial para o número não tocar na borda.
* **Micro-Tipografia:** 
  * Títulos (ex: FATURAMENTO) caíram para `text-[8px]` com `leading-none` (removendo espaço invisível abaixo da letra).
  * Valores (ex: R$ 10.854) foram reduzidos para `text-base` ou `text-lg` mantendo o *font-weight* para leitura.
  * Unidades de medida (UN, %, barras) caíram para `text-[9px]`.

## 2. Cabeçalho de Tabelas (Otimização de Linha Única)
Antes, o título da tabela e os botões de filtros (ex: HOJE, ONTEM) quebravam em duas linhas ocupando o dobro do espaço vertical.

* **Forçar Mesma Linha:** Troca de `flex-wrap` ou `flex-col` por `flex-row` e `flex-nowrap`.
* **Proibir Quebra de Texto:** Adição da regra `whitespace-nowrap` no título e nos botões para obrigá-los a dividir a mesma linha.
* **Redução de Botões:** Paddings internos dos botões foram espremidos (ex: `px-1.5 py-1`) e fontes caíram para `text-[7px]` ou `text-[8px]`.

## 3. Tabelas de Alta Densidade (Top Produtos)
O objetivo era remover completamente a rolagem horizontal indesejada e manter os números alinhados.

* **Espaçamento de Células:** Paddings de `td` e `th` caíram de `px-4 py-3.5` para `px-0.5 py-2`.
* **Truncamento Inteligente:** Textos longos imprevisíveis (como Nome do Produto) receberam um `max-w-[70px]` ou `max-w-[90px]` acompanhado de `truncate`. Se o nome for grande, ele recebe "..." ao invés de empurrar a tabela inteira para a direita.
* **Alinhamento de Fontes:** Todas as fontes da tabela foram padronizadas para `text-[9px]`.

## 4. Rankings e Gráficos (Quebrando Padrões Mobile)
Normalmente no mobile, blocos lado a lado são empilhados (Stacked). Nós forçamos o formato de Desktop no Mobile.

* **Grids Lado a Lado (Side-by-side):** Em vez de empilhar o Gráfico em cima dos Rankings, o grid foi forçado para `grid-cols-5`. 
  * O gráfico assumiu 3 colunas (60% da tela).
  * Os rankings assumiram 2 colunas (40% da tela).
* **Achatamento Vertical:** A altura do gráfico (`ResponsiveContainer`) caiu de `150px` para `120px` (`h-[120px]`).

## 5. Detalhamento Expandido (O "Milagre" do Espaço)
O detalhamento interno de um produto dividiu uma lista enorme de custos (Ledger) e uma Imagem na mesma linha do celular.

* **Flex Horizontal:** O painel interno trocou o `flex-col` obrigatório do celular por um `flex-row`.
* **Tipografia Microscópica:** Para fazer textos e métricas caberem em apenas 33% da tela do celular (parte da imagem), as fontes de rótulos caíram para surreais `text-[5px]` e `text-[6px]`.
* **Micro-Barras de Progresso:** Altura de barras de preenchimento visual caíram para `h-0.5` (2 pixels).

## 6. Gaps Globais do Layout
O espaço estrutural "morto" entre o cabeçalho principal da página ("Painel Comercial") e o conteúdo foi eliminado.

* Redução do padding superior geral da página, ajustando diretamente no Wrapper do layout principal (ex: `pt-[104px]` virou `pt-[72px] md:pt-[104px]`).
