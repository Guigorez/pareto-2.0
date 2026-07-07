# Padrão Visual: Smart Date Picker

Este documento descreve as especificações visuais do componente **Smart Date Picker**, que se tornou o padrão oficial do design system da Pareto para seleção de datas e intervalos. 

Ele suporta nativamente Tema Claro e Tema Escuro via classes do Tailwind (`dark:`).

O código fonte está localizado em: `src/components/ui/smart-calendar.tsx`

---

## 1. Trigger (Botão Acionador)
O botão que abre o calendário segue o formato "Pill-Group Aba Única", otimizado para economizar espaço horizontal em tabelas (como no painel de Sales).

### Tema Escuro
- **Container Externo**: Fundo translúcido `bg-white/[0.04]`, borda `border-white/[0.08]`, padding de `0.5`, `rounded-md`. Sombra pesada `shadow-lg`.
- **Botão Interno**: Fundo `bg-[#0a0a0a]`, texto branco `text-[#ededed]`.
- **Interação**: Hover adiciona transições sutis.

### Tema Claro
- **Container Externo**: Fundo `bg-slate-100`, borda `border-slate-200`, sombra leve `shadow-sm`.
- **Botão Interno**: Fundo `bg-white`, texto `text-slate-900`.

### Tipografia e Ícones
- **Fonte**: `font-mono text-[10px] uppercase tracking-wider font-semibold`.
- **Ícone**: `CalendarIcon` (Lucide) no tamanho `w-3 h-3`.
- O texto da data se adapta (ex: `02/07 - 16/07`).

---

## 2. Popover (Container do Calendário)
O container flutuante usa cantos bem arredondados (`rounded-2xl`) para uma aparência "premium" e se ancora pela direita (`align="end"`).

- **Tema Escuro**: `bg-[#050505]`, borda `border-white/[0.08]`, `shadow-2xl`.
- **Tema Claro**: `bg-white`, borda `border-slate-200`, `shadow-2xl`.

Ele é dividido em duas colunas usando `flex items-stretch`: Sidebar na esquerda e Calendários na direita.

---

## 3. Sidebar (Presets de Data)
Uma lista vertical de atalhos rápidos ("Hoje", "Ontem", "Última semana", "Mês atual", "Último mês", "Últimos 3 meses", "Ano atual").

- **Largura Fixa**: `w-[130px]`.
- **Tema Escuro**: Fundo `bg-[#000]`, borda divisória `border-white/[0.08]`.
  - Item inativo: `text-white/50`, hover `bg-white/5 text-[#ededed]`.
  - Item ativo: `bg-white/10 text-white`.
- **Tema Claro**: Fundo `bg-slate-50`, borda divisória `border-slate-200`.
  - Item inativo: `text-slate-500`, hover `bg-slate-100 text-slate-900`.
  - Item ativo: `bg-slate-200 text-slate-900`.
- **Item**: Altura `h-[28px]`, texto `text-[12px] font-medium`, `rounded-md`.
- Quando um item está ativo, exibe um ícone `ChevronRight` (w-3 h-3) na extremidade direita.

---

## 4. Cabeçalho do Mês (Month Caption)
Customizado para ter navegação não só de mês a mês, mas de ano a ano.
- **Altura**: `h-[28px]` (Alinhado com a altura dos itens da sidebar).
- **Tipografia do Mês**: `text-[12px] font-semibold lowercase tracking-wide` (ex: "junho 2026").
- **Ícones**:
  - `ChevronLeft` / `ChevronRight` (Voltar/Avançar Mês)
  - `ChevronsLeft` / `ChevronsRight` (Voltar/Avançar Ano)

---

## 5. Calendário (Grid de Dias)
O Date Picker exibe dois meses simultaneamente (`numberOfMonths={2}`). A malha inteira foi reduzida em 30% em relação ao padrão anterior para ser mais compacta e visualmente densa.

### Semanas (Weekdays)
- **Tamanho**: `w-8` para cada dia.
- **Tipografia**: `text-[10px] lowercase text-center`.
- **Cores**: `text-white/35` (Escuro) / `text-slate-400 font-medium` (Claro).

### Dias (Days)
- **Célula**: `w-8 h-8 text-[12px] p-0`. 
- O botão do dia tem arredondamento `rounded-md`.
- **Dia comum (Inativo)**: 
  - Escuro: `text-white/80`, hover `bg-white/10 text-white`.
  - Claro: `text-slate-700`, hover `bg-slate-100 text-slate-900`.
- **Dias Fora do Mês**: 
  - Escuro: `text-white/20`.
  - Claro: `text-slate-300`.
- **Dia de Hoje**:
  - Ganha `font-bold`.

### Visual do Range (Seleção)
A seleção adota um estilo ininterrupto de "Trilha / Rastro" que conecta os dois blocos das pontas.

- **Range Start & Range End (Pontas)**:
  - As pontas marcam o início e o fim e usam alto contraste.
  - Escuro: Fundo `bg-white`, Texto `text-black`. Arredondamento normal `rounded-md`. Font `semibold`.
  - Claro: Fundo `bg-slate-900`, Texto `text-white`.
  
- **Range Middle (Rastro/Trilha)**:
  - Fundo ininterrupto inserido nativamente via CSS puro (para evitar limitações do Tailwind v4).
  - Escuro: Cor de fundo `#1c1c1c`.
  - Claro: Cor de fundo `#f1f5f9` (equivalente ao slate-100).
  - Texto escuro: `text-white/85`. Texto claro: `text-slate-700`.
  - **Lógica de Borda**: As bordas do rastro arredondam (`4px`) na esquerda (quando for o primeiro dia da semana - Domingo) e na direita (quando for o último dia da semana - Sábado) usando os pseudo-seletores `:first-child` e `:last-child`. Isso garante que as "pontas vivas" quadradas não quebrem o visual quando o range passa de uma semana para a outra.
