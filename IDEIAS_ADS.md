# Ideias para Evolução da Central de Ads e Marketing (Pareto 2.0)

Este documento guarda os insights de melhorias para a parte de marketing, dividida entre uma visão estratégica (C-Level) e a visão operacional (Central de Ads).

## PARTE 1: Novo Dashboard Principal de Marketing (Visão Estratégica)
A atual Central de Ads se tornaria uma sub-página deste novo Dashboard. O objetivo desta página principal é responder se a estratégia de aquisição está sendo saudável e lucrativa no âmbito global.

### 1. Evolução Macro (A Saúde do Dinheiro)
- Gráficos de evolução temporal (linhas) cruzando: Gasto Total vs Faturamento de Ads vs Faturamento Global.
- Acompanhamento da linha de tendência do TACOS global.
- Gráfico de distribuição do orçamento por canal (ex: Mercado Livre vs Shopee) mostrando onde há maior alocação de verba.

### 2. Análise Orgânico vs Pago (Gráfico de Canibalização)
- Visualização (barras empilhadas) que mostre a proporção diária/semanal de pedidos com Ads vs pedidos Orgânicos.
- Fundamental para identificar se o aumento de faturamento é genuíno ou se o tráfego pago está apenas "canibalizando" as vendas orgânicas da loja.

### 3. Matriz de Portfolio (Investimento vs Lucratividade)
- Gráfico de dispersão (Scatter Plot) avaliando os produtos em dois eixos: Gasto em Marketing (X) vs Margem de Contribuição (Y).
- Visualmente classifica os produtos em: Oportunidades (lucro alto, ads baixo), Sugadores de Caixa (gasto alto, lucro zero/negativo) e Vacas Leiteiras (gasto alto, lucro alto).

### 4. Calendário de Promoções e Ações
- Timeline visual mostrando datas sazonais, ativação de Cupons e Ofertas Relâmpago.
- Cruzar essas datas com picos no gráfico de vendas para atribuir o sucesso ao fator correto (Ads vs Promoção).

---

## PARTE 2: Melhorias na Central de Ads (Visão Operacional)
Melhorias focadas na página que o analista usa diariamente (`AdsWeeklyPlanner`).

### 1. Automação de Integrações (API Direta)
- **Problema Atual:** O sistema depende de upload manual de arquivos CSV para ingerir dados da Shopee.
- **Ideia:** Integrar diretamente com a API da Shopee Ads e do Mercado Livre (Product Ads). O backend pode buscar os gastos e vendas via cron-job de madrugada, deixando a tabela pronta logo cedo.

### 2. Guilhermina "Auto-Pilot" (Automação de Orçamento)
- **Problema Atual:** A IA foca em gerar insights que o usuário deve aplicar manualmente na tabela.
- **Ideia:** Botão "Aplicar Sugestões". Se a Guilhermina detectar TACOS verde (ex: < 3%) e bom volume, ela sugere aumento de X%. O operador aprova e o sistema atualiza o banco de dados e a planilha automaticamente.

### 3. Alertas de "Safety Profile" em Tempo Real
- **Problema Atual:** Margens de segurança são calculadas no backend (`AdsSafetyService`), mas a tabela aceita qualquer input.
- **Ideia:** Sinalizar visualmente as células da tabela (usando cores do Design System) caso o analista digite um orçamento que exceda o safety profile do produto, prevenindo prejuízos imediatos.
