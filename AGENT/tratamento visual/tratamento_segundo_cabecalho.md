# Tratamento Visual e Refinamento de Interface (Pareto 2.0)

Este documento registra as melhorias visuais e simplificações de UI realizadas para consolidar a estética "Premium" do sistema.

## 🎨 Modernização do Seletor de Período (DateRangeFilter)

O componente de filtro de datas foi completamente reformulado para abandonar o visual antigo e adotar os padrões de design atuais.

- **Paleta de Cores**: Substituição do fundo bege (`#f1efea`) por um branco limpo com suporte a Dark Mode (Slate 800).
- **Geometria**: Atualização de `rounded-md` para `rounded-lg` para maior suavidade.
- **Feedback Visual**: Implementação de `shadow-sm` e estados ativos com `shadow-inner` e texto em azul institucional (`#276ba1`).
- **Coesão**: Unificação visual entre os intervalos predefinidos (Hoje, Ontem, Mês) e o seletor de calendário customizado.

## 🧹 Limpeza de Cabeçalhos (SecondaryHeader)

Para reduzir o ruído cognitivo em páginas onde o foco deve ser puramente analítico ou de visualização de dados, simplificamos o cabeçalho secundário.

- **Remoção de Botões**: Ocultamos os botões de ação ("Perguntar à IA", "Filtrar", "Ordenar", etc.) nas seguintes rotas:
    - `Home` (`/` e `/home`)
    - `Metas` (`/sales/goals`)
    - **Reembolsos** (`/sales/refunds`) - *Adicionado recentemente*

Essa abordagem mantém a interface focada no conteúdo principal e garante que a barra estrutural permaneça consistente sem distrações desnecessárias.

---
*Atualizado em: 12/02/2026*
