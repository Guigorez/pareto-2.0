# Visual Vercel - Design System Guidelines

Este documento serve como o "Single Source of Truth" (Fonte Única de Verdade) para o padrão visual Vercel-inspired adotado no sistema Pareto. Qualquer nova tela, aba ou componente deve seguir estritamente estas regras de cores, tipografia, bordas e comportamento.

## 1. Filosofia de Design
O design é **Clean, Elegante e Direto ao Ponto**. Ele foi pensado para se assemelhar a um terminal do futuro ou um painel de alta performance tecnológica:
- Redução máxima de ruído visual.
- Alto contraste apenas onde a atenção do usuário é exigida.
- Espaçamento generoso (breathing room).
- Sensação de "profundidade" sutil utilizando glows e bordas transparentes.

---

## 2. Paleta de Cores e Fundo (Backgrounds)

O sistema baseia-se em camadas de escuridão absoluta para criar contraste sem ofuscar a visão.

- **Background da Página (Canvas):** `bg-[#000000]` (Preto absoluto).
- **Background de Painéis (Cards/Sections):** `bg-[#0a0a0a]` (Um cinza quase imperceptível para destacar do fundo).
- **Background Secundário (Tabelas, Headers internos):** `bg-[#050505]` ou `#000` puro.
- **Hover States de fundo:** `hover:bg-white/[0.02]` ou `hover:bg-white/5`.

---

## 3. Tipografia e Hierarquia de Texto

A escolha da fonte deve separar "texto de leitura" de "dados técnicos/financeiros".

* **Fonte Padrão (Leitura e Títulos):** `font-sans` (Preferencialmente *Inter*, *Geist Sans* ou *Roboto*).
* **Fonte Técnica (Números de Contas, IDs, Logs):** `font-mono` (Preferencialmente *Geist Mono*, *Fira Code* ou *JetBrains*).
  * Exemplo de uso: `<div className="font-mono tracking-[0.2em]">•••• 1234</div>`

### Cores de Texto (Opacidade sobre branco puro)
- **Primary (Títulos, Valores Principais):** `text-[#ededed]` (Branco levemente suavizado, nunca `#ffffff` puro para não "sangrar" na tela).
- **Secondary (Subtítulos, Nomes de Colunas):** `text-white/80` ou `text-white/60`.
- **Muted/Tertiary (Descrições, Labels pequenos):** `text-white/50`, `text-white/40`.
- **Micro-labels:** `text-white/30` com `uppercase tracking-widest text-[10px]`.

---

## 4. Bordas e Divisores

As bordas são o esqueleto do design Vercel. Elas desenham a tela usando transparência em vez de cores sólidas.

- **Bordas de Cards e Painéis:** `border border-white/[0.08]`.
- **Hover de Bordas (Interatividade):** `hover:border-white/20 transition-all`.
- **Divisores (Linhas internas de separação):** `border-t border-white/5` ou `border-b border-white/[0.08]`.
- **Arredondamento:**
  - Painéis Principais e grandes seções: `rounded-2xl`
  - Cards internos ou Gráficos: `rounded-xl`
  - Botões, Badges, Inputs: `rounded-lg` ou `rounded-md`.

---

## 5. Cores Semânticas (Status e Ativos)

Ao invés de verde/vermelho padrão do navegador, usamos tons ajustados para não conflitar com o fundo preto.

- **Verde (Entradas, Dinheiro a Receber, Sucesso):** `text-[#4ade80]` (Tailwind green-400).
- **Laranja/Amarelo (Alerta, Estoque, Capital Mobilizado):** `text-[#f5a623]` (Amarelo alaranjado).
- **Azul (Investimentos, Ações de Sistema, Informativo):** `text-[#0070f3]` (O Azul clássico da Vercel).
- **Vermelho (Despesas críticas, Alertas):** `text-red-400` ou `#f43f5e` (Rose).

---

## 6. Efeitos, Sombras e Iluminação (Glows)

No lugar de "Drop Shadows" clássicas, o dark mode premium utiliza iluminação ambiente difusa (Glows).

- **Glow Principal (Atrás de números grandes):** 
  Um círculo branco, gigante e com muito blur que fica por trás do container.
  ```tsx
  <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />
  ```
- **Glow Semântico (Dentro de Cartões Bancários):**
  Usar a cor da marca (ex: Laranja do Itaú) com extrema suavidade no canto do cartão.
  ```tsx
  <div className="absolute top-0 right-0 w-40 h-40 rounded-full blur-[70px] opacity-20 pointer-events-none" style={{ backgroundColor: brandColor }} />
  ```
- **Drop Shadows Estruturais:** `shadow-xl` ou `shadow-2xl` combinados com fundos pretos para garantir que painéis flutuem sobre o canvas `#000000`.

---

## 7. Estrutura de Componentes Chave

### 7.1 "The Vercel Navbar" (Cabeçalho da Página)
Barra fixa no topo (`sticky top-0`), com fundo levemente translúcido (`backdrop-blur-md bg-black/90`). Exibe o pão-de-forma (Breadcrumbs) e ações rápidas no lado direito.

### 7.2 Tabelas (Logs e Extratos)
- Header da tabela: Fundo diferenciado (`bg-[#050505]`), borda inferior e texto Muted (`text-white/40`).
- Linhas: `hover:bg-white/[0.02] transition-colors group`.
- Valores numéricos em tabelas: **Sempre usar a classe `tabular-nums`** para que as larguras dos números fiquem alinhadas perfeitamente.

### 7.3 Gráficos (Recharts)
- Grid Cartesiano: Sem linhas verticais. Linhas horizontais com `stroke="rgba(255,255,255,0.05)"`.
- Eixos (X/Y): Sem linha de eixo (`axisLine={false}`) e sem marcação (`tickLine={false}`). Texto do tick em rgba(255,255,255,0.4).
- Tooltips Customizados: Fundo `#000`, borda `1px solid rgba(255,255,255,0.1)`, cantos arredondados (`borderRadius: '8px'`).

---

## 8. Comportamento e Animação

A interface não deve pular na tela; ela deve "surgir" de forma fluida.

- **Entrada da página:** No `div` principal que envolve a página, adicionar `<div className="animate-in fade-in duration-700">`.
- **Transições Hover:** Qualquer elemento interativo (botão, cartão, linha da tabela) DEVE ter a propriedade `transition-colors` ou `transition-all`. As mudanças não podem ser secas.

---

### Resumo para Copiar & Colar (Cheat Sheet de Classes)

**Painel Base:** 
`border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl`

**Cabeçalho Interno do Painel:**
`px-8 py-6 border-b border-white/[0.08] bg-[#000]`

**Botão Secundário Vercel:**
`border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-sm`

**Label Pequena (Micro-label):**
`text-white/40 text-[10px] uppercase tracking-wider`
