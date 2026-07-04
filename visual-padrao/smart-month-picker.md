# Padrão Visual: Smart Month Picker

Este documento descreve as especificações visuais do componente **Smart Month Picker**, a variação do seletor da Pareto criada exclusivamente para seleção de "Competências" (apenas meses, ignorando dias específicos).

Ele se baseia no mesmo ecossistema visual do `SmartDatePicker` e `SmartSingleDatePicker`, mantendo o botão de engatilho padrão e as heranças do Tailwind para Tema Escuro/Claro, mas implementa um grid customizado de botões.

---

## 1. Estrutura e Botão de Disparo (Trigger)

O Trigger (botão) é rigorosamente o mesmo dos outros componentes da família `Smart*`, para que fiquem alinhados lado a lado sem destoar:

- **Envoltório do Botão:**
  - Fundo/Contraste: `bg-slate-100 dark:bg-white/[0.04]`
  - Borda e Curvatura: `border-slate-200 dark:border-white/[0.08]` com `rounded-md` e `p-0.5`.
- **Botão Interno:**
  - Tipografia: `font-mono`, maiúsculas (`uppercase`), tamanho `text-[10px]` com espaçamento de caracteres (`tracking-wider`).
  - Cores: Texto em `text-slate-900 dark:text-[#ededed]`, background em `bg-white dark:bg-[#0a0a0a]`.
  - Ícone de calendário à esquerda (12px, opacidade reduzida).

A string exibida reflete a formatação "MMM yyyy" (ex: `jul 2026`).

---

## 2. Popover (O Container Flutuante)

O container que abriga o seletor mantém a identidade visual premium:

- **Espaçamento e Bordas:** Utiliza `p-4` internamente e bordas muito arredondadas (`rounded-2xl`).
- **Elevação e Sombra:** Destacado acima dos outros elementos com `shadow-2xl`.
- **Fundo:** Adaptação responsiva via `bg-white dark:bg-[#050505]`.
- **Tamanho Fixo:** O container interno do grid possui largura definida de `w-[220px]`, criando um quadrado visual bem proporcional.

---

## 3. Estrutura Interna (Year Header e Month Grid)

O seletor abandona a dependência primária do grid do `react-day-picker` e implementa uma grade nativa com Tailwind CSS:

### 3.1 Cabeçalho do Ano (Year Selector)
- Fica no topo do Popover, entre dois botões de navegação (`ChevronLeft` e `ChevronRight`).
- **Navegação (Setas):** Ícones com tamanho reduzido (`w-3.5 h-3.5`), cores padrão `text-slate-400 dark:text-white/30`, que ganham força no hover (`text-slate-900 dark:text-white`).
- **Ano em Destaque:** Exibido centralizado com `text-[12px]`, peso `font-semibold` e leve espaçamento (`tracking-wide`).

### 3.2 Grade de Meses (Month Grid)
Uma malha css-grid simples de 3 colunas e 4 linhas (`grid grid-cols-3 gap-2`).

- **Os Botões dos Meses:**
  - Altura de `h-9` e `rounded-md` para harmonizar com o tamanho natural de um hit-target.
  - Tipografia: Texto sempre minúsculo (`lowercase`), em `text-[12px]` e peso `font-medium`.
- **Estado Normal:** 
  - Texto em `text-slate-700 dark:text-white/80`.
  - Efeito Hover: fundo sutil `hover:bg-slate-100 dark:hover:bg-white/10` e brilho de texto `hover:text-slate-900 dark:hover:text-white`.
- **Estado Selecionado (Active):**
  - Forte destaque por inversão: fundo preto no Claro (`bg-slate-900 text-white`) e fundo branco no Escuro (`dark:bg-white dark:text-black`).
  - Ganha o peso `font-semibold`.

---

## 4. Onde Usar
Este componente substitui `input type="month"` (usado majoritariamente em competências financeiras, apurações contábeis e filtros granulares por meses em gráficos/DREs). Ele centraliza o formato de dados em um padrão universal e injeta a elegância da biblioteca em painéis administrativos.
