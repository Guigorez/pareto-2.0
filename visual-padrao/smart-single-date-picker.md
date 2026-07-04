# Padrão Visual: Smart Single Date Picker

Este documento descreve as especificações visuais do componente **Smart Single Date Picker**, uma variação minimalista do seletor padrão da Pareto, focada em interações simples onde o usuário precisa escolher apenas uma única data.

Ele herda toda a identidade visual e o suporte nativo aos Temas Escuro e Claro do `SmartDatePicker` completo, mas remove a complexidade de ranges e presets laterais.

---

## 1. Estrutura e Botão de Disparo (Trigger)

O Trigger (botão principal) compartilha as mesmas propriedades de sombra, margens e arredondamento do componente principal, mantendo a consistência do design system:

- **Envoltório do Botão:** 
  - Possui um pequeno fundo de contraste e borda: `bg-slate-100 dark:bg-white/[0.04]`
  - Borda: `border-slate-200 dark:border-white/[0.08]`
  - Curvatura: `rounded-md` com leve padding interno (`p-0.5`).
- **Botão Interno:**
  - Background base: `bg-white dark:bg-[#0a0a0a]`
  - Tipografia: Fonte monoespaçada (`font-mono`), maiúscula (`uppercase`), tamanho reduzido (`text-[10px]`) com espaçamento estendido (`tracking-wider`) e peso semi-bold.
  - Cor do texto: `text-slate-900 dark:text-[#ededed]`
  - Ícone: Calendário à esquerda, dimensionado em `12px` (`w-3 h-3`) com opacidade reduzida (`text-slate-500 dark:opacity-60`).

---

## 2. Popover (O Container Flutuante)

O balão que se abre preserva o formato arredondado "Premium", mas sem dividir colunas internas:

- **Bordas:** Curvatura acentuada `rounded-2xl`.
- **Cores de Fundo:** `bg-white` (Claro) e `bg-[#050505]` (Escuro profundo).
- **Sombras:** Efeito de elevação dramático `shadow-2xl`.
- **Layout:** Contém apenas o espaçamento para englobar um único grid de calendário (`p-0` no popover, seguido de `pt-3 px-4 pb-4` na caixa do calendário). Sem a sidebar lateral.

---

## 3. Calendário (Grid Principal)

O grid do calendário é renderizado utilizando o `react-day-picker` com `mode="single"` e `numberOfMonths={1}`.

### 3.1 Cabeçalho (Month Caption)
- **Navegação (Setas):** Botões de voltar e avançar meses e anos à esquerda, agrupados (`ChevronLeft`, `ChevronsLeft`).
- **Título do Mês/Ano:** Exibido à direita em fonte minúscula (`lowercase`), tamanho 12px, com texto em `text-slate-900 dark:text-[#ededed]`.

### 3.2 Dias da Semana (Weekdays)
- Exibição abreviada (dom, seg, ter...).
- Tamanho: `text-[10px]`, minúsculo (`lowercase`).
- Cor: `text-slate-400 dark:text-white/35`.

### 3.3 Dias (Days)
Cada dia ocupa um quadrado padronizado de `32x32px` (`w-8 h-8`).

- **Estado Normal:** 
  - Fonte com tamanho de 12px (`text-[12px]`).
  - Cores: `text-slate-700 dark:text-white/80`.
  - Hover: Leve sombreamento no fundo (`hover:bg-slate-100 dark:hover:bg-white/10`) e texto focado (`hover:text-slate-900 dark:hover:text-white`).
- **Estado Selecionado (Selected):** 
  - Fundo em forte contraste: `bg-slate-900 dark:bg-white`.
  - Texto inverso: `text-white dark:text-black`.
  - Peso: `font-semibold`.
  - Borda: `rounded-md` (ao invés de conectar como no range, este estado é individual e final).
- **Dia Atual (Today):** Texto em negrito (`font-bold`) e mais destacado (`text-slate-900 dark:text-white`).
- **Fora do Mês (Outside):** Dias de meses vizinhos são silenciados (`text-slate-300 dark:text-white/20`).

---

## 4. Diferenças Cruciais vs. Smart Date Picker

Enquanto o `SmartDatePicker` lida com seleções complexas em tabelas e relatórios (como "Últimos 3 meses" com rastro azul marcando duas pontas e o meio), o **Smart Single Date Picker** existe unicamente para inputs definitivos:

- Retorna um tipo primitivo direto de data (`Date`) ao invés de um objeto `{from, to}`.
- Não há classes CSS complexas para mesclar as células adjacentes (sem o pseudo-seletor `:first-child` e `:last-child` manipulando border-radius no rastro).
- É significativamente menor na tela. Ideal para formulários em modais ou painéis apertados.
