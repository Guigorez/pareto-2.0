# Pareto — matriz de implantação mobile

Este documento registra o contrato de responsividade usado na adaptação do frontend. A aplicação continua sendo um único frontend React/Next: o mesmo componente muda composição, densidade e prioridade com breakpoints e estado de viewport. Não há uma árvore paralela “desktop vs. mobile”.

## Contrato global

- viewport de referência: 320, 375/390 e 430 px; validar também tablet e desktop;
- conteúdo usa `min-h-dvh`, `overflow-x-clip` no shell e `env(safe-area-inset-*)` para áreas com notch e barra de gesto;
- ações primárias e controles interativos têm alvo mínimo de 44 px no mobile;
- tabelas densas preservam todos os dados em uma região horizontal rolável ou ganham representação em cards;
- folhas, diálogos e menus ocupam a largura útil do dispositivo, com rolagem interna e rodapé acionável;
- estados de loading, vazio, erro e dados longos precisam manter hierarquia e não causar overflow horizontal.

## Matriz por rota

| Grupo / rotas | Composição mobile | Overflow e densidade | Estado atual |
| --- | --- | --- | --- |
| Shell (`/home`, header, sidebar, notificações) | header compacto + navegação inferior/Sheet | somente o conteúdo rola; área segura no topo/rodapé | Implementado; falta QA autenticado |
| Tarefas (`/tarefas`, histórico, calendário, Meu Dia) | lista por padrão; filtros em Sheet; calendário inicia no dia | semana horizontal rolável; linhas com alvo de toque | Implementado; falta QA autenticado |
| Vendas (`/vendas`, `/vendas/marketplace`, `/vendas/lisalog`) | KPIs em 2 colunas; ações quebram em linhas; cards substituem tabelas quando necessário | tabelas com `min-width` e scroll explícito | Implementado; falta QA autenticado |
| Metas/Luneta (`/vendas/luneta`, `/:period`, overview, weekly) | resumo/KPIs antes do detalhe; painel de inteligência abaixo da tabela | tabela de metas rolável; painel deixa de ser sticky no mobile | Implementado; falta QA autenticado |
| Assistência (`/vendas/assistencia`) | Kanban horizontal, uma coluna visível por vez; criação/edição em Sheet/Dialog | quadro rola no eixo X e cada coluna rola no eixo Y | Implementado; falta QA autenticado |
| Compras (`/compras`, catálogo, fábricas, impostos, planejamento) | filtros e ações empilhados; cards e formulários em uma coluna | tabelas extensas rolam horizontalmente | Base responsiva implementada; auditoria detalhada pendente |
| Pesquisa de importação (`/compras/pesquisa-importacao`) | produtos/resultados empilhados; premissas em Sheet; campos de embalagem 2×2 | resultados em cards; formulário com rolagem interna | Implementado; falta QA autenticado |
| Financeiro (`/financeiro`, lançamentos, marketplaces) | KPIs 2×2 e gráficos compactos; ações primárias sempre visíveis | tabelas com scroll horizontal e cabeçalho preservado | Implementado; falta QA autenticado |
| Marketing (`/marketing`) | calendário mensal reduzido; KPI 2×2; filtros em linha quebrável | popover de datas com um mês no mobile | Implementado; falta QA autenticado |
| Administração (`/configuracoes`) | navegação de seções em lista/scroll; formulários em uma coluna | diálogos e Sheets com footer seguro | Implementado; falta QA autenticado |
| Autenticação, onboarding e widgets | largura fluida e ações empilhadas | sem largura fixa; mensagens com quebra de linha | Revisar quando houver sessão de teste |

## Checklist de aceite por viewport

1. 320 px: nenhum scroll horizontal no shell; títulos e ações continuam legíveis.
2. 390 px: ações primárias alcançáveis com uma mão; teclado não cobre o campo ativo.
3. 430 px: cards não ficam excessivamente largos nem criam colunas vazias.
4. Tablet/desktop: a densidade original e o layout de múltiplas colunas são preservados.
5. Todos os grupos: validar loading, vazio, erro, lista longa, modal aberto e retorno do teclado.

## Próxima etapa

A validação visual autenticada deve ser executada em uma sessão com dados reais (ou fixtures). O ambiente local sem sessão Clerk permite compilar e testar fluxos públicos, mas não comprova a composição final das rotas protegidas.
