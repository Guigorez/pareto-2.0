# Sugestões de Insights para Detalhes do Produto

Com foco em Varejo e Ecommerce de Performance, aqui estão 3 melhorias/insights de alto impacto:

## 1. DRE Unitário (Unit Economics)
O varejista muitas vezes olha para o *Markup* mas esquece da *Margem de Contribuição*.
- **O que é**: Um gráfico de cascata (Waterfall) partindo do Preço de Venda -> Impostos -> Taxas de Mktplays/Cartão -> Custo do Produto -> Margem Final.
- **Insight**: "O produto vende muito, mas deixa dinheiro na mesa?"
- **Ação**: Se margem baixa, sugerir aumento de preço ou renegociação com fornecedor.

## 2. Termômetro de Saúde de Estoque (Cobertura Visual)
Números isolados ("45 dias") são difíceis de interpretar rapidamente.
- **O que é**: Um medidor (Gauge Chart) com zonas coloridas:
    - **Vermelho (< 30 dias)**: Risco de Ruptura. 
    - **Verde (30-90 dias)**: Saudável.
    - **Amarelo (> 90 dias)**: Excesso/Dinheiro Parado.
- **Insight**: Gestão visual imediata do fluxo de caixa investido em estoque.

## 3. Status do Ciclo de Vida (Tendência)
Identificar em qual fase o produto está.
- **O que é**: Análise da inclinação da curva de tendência (Slope) dos últimos 30 dias.
    - **Aceleração 🚀**: Vendas crescendo > 10% na quinzena.
    - **Estável ⚓**: Variação < 5%.
    - **Declínio 📉**: Queda > 10% (Risco de obsolescência).
- **Insight**: Ajuda a decidir se deve comprar mais (Aceleração) ou fazer promoção (Declínio).

## Implementação Técnica
- **DRE**: Usar as configurações globais de impostos/taxas já existentes no `AnalyticsService`.
- **Termômetro**: Componente visual simples usando SVG ou Recharts.
- **Ciclo de Vida**: Cálculo simples da derivada da tendência de vendas já existente.
