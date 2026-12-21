# Plano Direto · Pareto Aurora & Pareto Nala

## Regras do jogo (decisões firmadas)
1. **Visual intocado:** manter 100% da estética aprovada do Aurora (banners claro/escuro, ilustrações, paleta, tipografia e gráficos), somando **animações e fluidez** para tirar o aspecto duro.
2. **Backend único em Rust (`backend-rust/`):** Python morreu — nada de manter paridade legada. O que ainda faltar no servidor (ex.: conclusão do Romaneio ou ajustes de recorrência) nasce limpo direto no Rust.
3. **Sem carregar salada:** liberdade total para simplificar, limpar ou refazer fluxos atuais. Toda a parte antiga de **Trabalho / Tarefas / Kanban / Meu Dia / Calendário** será **refeita do zero** já pensando no Aurora e na colaboração estilo Slack.
4. **Duas marcas irmãs:** **Pareto Aurora** (app desktop) e **Pareto Nala** (web), usando os SVGs de [prototipos/pareto-desktop/marca/](../../prototipos/pareto-desktop/marca/README.md).

---

## O plano em 5 etapas simples

### Etapa 1 · Base viva, Marca e Movimento
- Aplicar o rebrand **Pareto Aurora** (desktop) e **Pareto Nala** (web) e criar a **tela de Login + seletor de empresa** (limpando tudo ao trocar de empresa).
- Vestir o **shell de abas divididas** do desktop com a pele do Aurora e instalar a **camada de animações** (transição suave claro↔escuro dos banners, abas e painéis fluidos, feedback imediato).
- Ligar permissões reais (só aparece o que o usuário pode ver/fazer) e criar o componente único da **Mesa de Planilhas** (recolhe banner/chat na conferência, devolve tudo ao fechar).

### Etapa 2 · Comercial, Metas e S&OP (o coração do dia a dia)
- **Vendas:** dashboard com o visual do Aurora, filtros cruzados consistentes e exportação Excel/PNG real.
- **Metas (Luneta):** manter o gráfico estrela, devolvendo URL por mês/semana e simulação de margem direto na célula.
- **S&OP:** juntar demanda, cobertura e reposição em um fluxo só, com a opção de dividir a tela (Vendas × Estoque) para quem opera a grade.
- **Marketing / Ads:** simplificar as telas em um hub limpo com a **Mesa de Planilhas** para Shopee, Mercado Livre e TikTok Ads.

### Etapa 3 · Operações, Importações e Financeiro (limpos e sem bugs velhos)
- **Operações:** Inventário + Ficha do SKU com variantes, LisaLog (etiquetas com auditoria clara), Correios (postagem, etiquetas e rastreio real), Romaneio (concluído no Rust com upload múltiplo e evidências) e Assistência.
- **Importações:** Operações + Planejamento (aprovação e documentos editáveis/Proforma), Catálogo com Tributos juntos em abas, Fábricas/Moldes e Pesquisa por PDF.
- **Financeiro:** Caixa + Tesouraria unificados, Lançamentos (ações em lote, Boleto/Pix e recorrência corrigida no Rust), Conciliação de Marketplaces separando envio de confirmação, e DRE organizada em 4 abas (DRE · Balanço por Produto · Patrimônio/SWIFT · Fechamento).

### Etapa 4 · Novo Trabalho & Colaboração estilo Slack (feito do zero)
- Jogar fora o módulo antigo de tarefas/kanban/meu dia/calendário e construir o **novo Trabalho do Aurora** já nativamente integrado a:
  - **Canais por setor**, threads, DMs, menções e **documentos compartilhados**.
  - **Tarefas leves** nascendo direto de uma mensagem, de um atraso de contêiner ou de uma divergência financeira — com **Meu Dia** e **Calendário** reais e limpos.
  - **Reunião no gráfico** (compartilhar um recorte congelado vs ao vivo) e **trabalhar junto na mesma aba**.

### Etapa 5 · Superpoderes do Aurora (automações e inteligência)
- **Voltar no tempo** nos gráficos (arrastar para qualquer data e ver o que mudou).
- **Ensaio da operação** (arrastar um atraso de navio e ver o impacto em estoque, campanha e caixa).
- **Caixa de decisões** (agrupar vários alertas da mesma causa em 1 caso acionável) + **Automações em ensaio** (testa no histórico antes de ativar).
- **Pergunte ao número** (clicar em qualquer valor e ver a conta reproduzível) + **Plantão Aurora ↔ Nala** (continuar uma decisão do desktop no navegador/celular).
