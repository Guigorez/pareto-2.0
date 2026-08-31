# Pareto — implementação mobile do frontend

**Status:** implementação responsiva concluída; aceite visual autenticado pendente  
**Data do handoff:** 31 de agosto de 2026  
**Aplicação:** frontend Next.js/React existente + backend compartilhado

## 1. Contexto da iniciativa

O trabalho começou com a necessidade de transportar para telas pequenas o padrão visual já consolidado no frontend do Pareto, usando a página de Vendas como principal referência de hierarquia, densidade e redundância de informação.

O desafio não era apenas “fazer caber”. A adaptação precisava decidir:

- quais informações aparecem primeiro;
- quais controles permanecem sempre visíveis;
- quando uma tabela deve continuar sendo tabela;
- quando a mesma informação precisa de uma representação em cards;
- como manter harmonia entre títulos, KPIs, gráficos, filtros e ações;
- como preservar o desktop sem criar duas implementações divergentes.

Também foi considerado um possível aplicativo nativo no horizonte de aproximadamente seis meses.

## 2. Decisão arquitetural

Foi mantido **um único frontend web responsivo** e **um único backend**.

Não foi criada uma pasta ou aplicação web separada para “mobile”. O mesmo componente React muda composição, densidade e prioridade por breakpoints e, em poucos casos, pelo estado inicial do viewport.

Essa decisão continua válida mesmo com um aplicativo nativo futuro:

1. o frontend web responsivo continuará atendendo navegador, tablet, links compartilhados e uso administrativo;
2. a experiência web mobile servirá para validar a arquitetura de informação antes do aplicativo;
3. o futuro aplicativo poderá ser outro cliente — preferencialmente React Native/Expo — consumindo o mesmo backend;
4. regras de negócio e autorização devem permanecer no backend, não duplicadas entre clientes;
5. tipos de API, tokens visuais e nomenclatura podem ser compartilhados sem forçar o reaproveitamento integral dos componentes DOM.

### O que foi evitado

- duas árvores web independentes (`desktop/` e `mobile/`);
- duplicação de rotas, autorização e chamadas de API;
- detecção de dispositivo no servidor para escolher aplicações diferentes;
- redução indiscriminada de fonte e controles apenas para ganhar espaço;
- esconder informações importantes sem oferecer acesso alternativo.

## 3. Contrato responsivo adotado

### Viewports de referência

- 320 px: largura mínima de estresse;
- 375/390 px: celulares de referência;
- 430 px: celular grande;
- tablet: validação intermediária;
- desktop: preservação da densidade e composição existentes.

### Regras globais

- uso de `min-h-dvh` para considerar a barra dinâmica dos navegadores móveis;
- suporte a `viewport-fit=cover` e `env(safe-area-inset-*)`;
- shell protegido contra overflow horizontal acidental;
- zoom do navegador preservado por acessibilidade;
- inputs, selects e textareas com 16 px no mobile para evitar zoom automático do iOS;
- ações principais e controles de ícone com alvo de toque próximo ou igual a 44 px;
- foco visível por teclado;
- redução de movimento respeitando `prefers-reduced-motion`;
- diálogos e Sheets com altura útil, rolagem interna e fechamento alcançável;
- tabelas densas com scroll horizontal explícito ou representação alternativa em cards;
- KPIs normalmente em grade 2×2 no mobile;
- ações empilhadas ou quebráveis, sem sacrificar a ação primária.

## 4. Implementação realizada

### 4.1 Fundação global

Arquivos principais:

- `frontend/src/app/layout.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/components/layout/MainLayoutWrapper.tsx`
- `frontend/src/components/ui/button.tsx`
- `frontend/src/components/ui/input.tsx`
- `frontend/src/components/ui/select.tsx`
- `frontend/src/components/ui/sheet.tsx`
- `frontend/src/components/ui/dialog.tsx`

Alterações:

- viewport e cores de tema configurados no layout;
- remoção de bloqueio de zoom;
- `dvh` aplicado ao body e ao shell;
- safe areas para notch e barra de gesto;
- utilitários globais para scroll horizontal mobile e visibilidade de conteúdo;
- comportamento de foco e redução de movimento;
- variante `touch` adicionada ao componente de botão;
- inputs e selects com altura/densidade mais coerentes;
- Sheets e diálogos adaptados à largura e altura úteis do dispositivo;
- botão de fechar com alvo de toque e rótulo acessível.

### 4.2 Shell e navegação

Arquivos principais:

- `frontend/src/components/layout/Header.tsx`
- `frontend/src/components/layout/Sidebar.tsx`
- `frontend/src/components/layout/MobileSidebar.tsx`
- `frontend/src/components/layout/NotificationMenu.tsx`
- `frontend/src/config/navigation.ts`

Alterações:

- árvore canônica de navegação criada em `navigation.ts`;
- desktop e mobile passaram a derivar rotas da mesma fonte;
- permissões e filtro beta deixaram de depender de listas duplicadas nos dois menus;
- header compacto e compatível com safe area;
- navegação mobile reorganizada por domínio;
- área rolável e controles maiores no menu mobile;
- menu de notificações limitado à largura útil da tela;
- desktop preservado com sidebar e densidade originais.

### 4.3 Página de Vendas — referência do padrão

Arquivos principais:

- `frontend/src/app/vendas/page.tsx`
- `frontend/src/components/modules/sales/SalesKpiGrid.tsx`
- `frontend/src/components/modules/sales/SalesProductsTable.tsx`
- `frontend/src/components/modules/sales/ProductChannelBreakdown.tsx`

Alterações:

- filtros de período e ações passaram a quebrar de forma previsível;
- calendário usa um mês no celular;
- KPIs usam grade 2×2 no mobile;
- tabela completa permanece no desktop;
- produtos ganham cards no mobile;
- detalhamento por canal possui modo `table` e modo `cards`;
- estados de loading, erro e vazio existem nas duas representações;
- dados relevantes não foram removidos: foram reordenados e agrupados.

Esse padrão passou a orientar as outras áreas: resumo primeiro, detalhe progressivo e ação principal alcançável.

### 4.4 Tarefas e gestão do trabalho

Arquivos principais da adaptação:

- `frontend/src/features/work-management/work-management-workspace.tsx`
- `frontend/src/features/work-management/calendar-workspace.tsx`
- `frontend/src/features/work-management/my-day-workspace.tsx`
- `frontend/src/features/work-management/work-list.tsx`
- `frontend/src/features/work-management/work-item-card.tsx`
- `frontend/src/features/work-management/work-item-editor.tsx`
- `frontend/src/features/work-management/activity-feed.tsx`
- `frontend/src/features/work-management/widget-workspace.tsx`
- `frontend/src/app/tarefas/historico/page.tsx`

Alterações:

- lista é a visualização inicial em celulares;
- filtros densos foram movidos para Sheet no mobile;
- escopo, prioridade, etiquetas, responsável e concluídos continuam disponíveis;
- calendário inicia no modo dia em telas pequenas;
- semana continua disponível com scroll horizontal controlado;
- Meu Dia recebeu cabeçalho, captura rápida e cards responsivos;
- listas e cards ganharam espaçamento de toque e truncamento de títulos;
- editor de tarefa reorganiza cabeçalho, corpo e rodapé no celular;
- histórico e feed de atividade foram compactados;
- widget usa `dvh`, safe area e controles de foco/captura compatíveis com toque.

Observação: alguns arquivos de Tarefas também contêm mudanças paralelas de autoridade, supervisão e aprovação. Essas mudanças foram preservadas, mas não fazem parte do escopo mobile documentado aqui.

### 4.5 Vendas adicionais

Rotas trabalhadas:

- `/vendas/marketplace`
- `/vendas/inventario`
- `/vendas/inventario/[sku]`
- `/vendas/lisalog`
- `/vendas/viabilidade-margem`
- `/vendas/luneta`
- `/vendas/luneta/[period]`
- `/vendas/luneta/[period]/weekly`
- `/vendas/luneta/[period]/overview`
- `/vendas/planejamento`
- `/vendas/assistencia`

Resultados:

- Marketplace: cards, gráfico compacto e tabela horizontal;
- Inventário: KPIs 2×2, toolbar refluindo e tabela com largura mínima explícita;
- LisaLog: cabeçalho, tabs, KPIs e upload adaptados;
- Viabilidade: fundação de altura, padding e safe area;
- Luneta: ações em grade no celular, KPIs 2×2, painéis empilhados e painel de inteligência sem `sticky` no mobile;
- metas mensal/semanal/resumo: títulos, controles, tabelas e botões ajustados;
- S&OP: barra superior responsiva, tabs horizontais e estados de carregamento compactos;
- Nala: drawer fluido, KPIs 2×2, tabs roláveis e ações com alvo de toque;
- Assistência: Kanban horizontal, uma coluna útil por vez, altura baseada em `dvh`, Sheets responsivos e formulário de criação refluindo para uma coluna.

Arquivos de maior impacto:

- `frontend/src/app/vendas/luneta/page.tsx`
- `frontend/src/components/modules/sales/goals/LunetaSidePanel.tsx`
- `frontend/src/components/modules/sales/sop/SOPExplorer.tsx`
- `frontend/src/components/modules/purchases/NalaPlanningCopilot.tsx`
- `frontend/src/app/vendas/assistencia/page.tsx`

### 4.6 Compras e importação

Rotas trabalhadas:

- `/compras`
- `/compras/catalogo`
- `/compras/fabricas`
- `/compras/impostos`
- `/compras/pesquisa-importacao`
- `/compras/planejamento`

Arquivos principais:

- `frontend/src/components/modules/purchases/PurchasesExplorer.tsx`
- `frontend/src/components/modules/purchases/CatalogExplorer.tsx`
- `frontend/src/components/modules/purchases/FactoriesExplorer.tsx`
- `frontend/src/components/modules/purchases/ProductDrawer.tsx`
- `frontend/src/app/compras/pesquisa-importacao/page.tsx`

Resultados:

- wrappers usam `dvh`, padding progressivo e safe area;
- KPIs e ações de Compras refluem para telas estreitas;
- tabelas mantêm todos os dados com scroll horizontal explícito;
- drawer de produto deixou de ter largura fixa de 440 px no celular;
- estados de loading foram reduzidos no mobile;
- Pesquisa de Importação empilha produtos e resultados;
- premissas permanecem em Sheet com rolagem interna;
- campos de embalagem usam 2×2 no celular e quatro colunas em telas maiores;
- botões, inputs e selects críticos receberam alvos de toque maiores.

### 4.7 Financeiro

Rotas trabalhadas:

- `/financeiro`
- `/financeiro/lancamentos`
- `/financeiro/marketplaces`

Resultados:

- KPIs em 2×2;
- ações do cabeçalho refluindo;
- gráficos com altura reduzida no celular;
- tabelas com largura mínima e scroll horizontal;
- wrappers e subpáginas usando `dvh` e safe area;
- Sheets existentes já fluidos foram preservados.

### 4.8 Marketing

Rota trabalhada: `/marketing`.

Resultados:

- seletor de período e ações responsivos;
- calendário mostra um mês no celular;
- KPIs em 2×2;
- cabeçalho interno `sticky` respeita o header global;
- estados de loading ocupam menos altura em telas pequenas.

### 4.9 Configurações, autenticação e home

Arquivos principais:

- `frontend/src/app/configuracoes/page.tsx`
- `frontend/src/components/modules/config/DataModelsSettings.tsx`
- `frontend/src/app/home/page.tsx`
- `frontend/src/app/(auth)/layout.tsx`
- `frontend/src/app/(auth)/login/page.tsx`

Resultados:

- navegação de configurações e formulários refluem;
- explorador visual usa altura baseada em `dvh` no mobile;
- Home recebeu espaçamentos, cards e tipografia responsivos;
- login e layout de autenticação usam a altura útil do aparelho;
- telas públicas e widget consideram safe area inferior.

## 5. Arquivos e mudanças concorrentes

O repositório estava e continua com um worktree compartilhado e não limpo. Existem mudanças de backend, autoridade, permissões e aprovação de tarefas que pertencem a outra frente de trabalho.

Exemplos que **não devem ser descartados, resetados ou atribuídos automaticamente à iniciativa mobile**:

- `backend/app/core/*`;
- `backend/app/modules/organization/*`;
- `backend/app/modules/tasks/*`;
- migrações `20260831120000_add_team_authority_level.py` e `20260831150000_add_task_approval_workflow.py`;
- testes de autorização e controle de acesso;
- `frontend/src/config/permissions.ts`;
- `frontend/src/generated/api-schema.d.ts`;
- hooks de organização/RBAC;
- estruturas de supervisão e aprovação em Tarefas;
- documentação de authority/SRE já existente no worktree.

A implantação mobile foi feita preservando essas alterações. Não usar `git reset --hard`, `git checkout --` ou outro reset amplo para separar o trabalho.

## 6. Validações executadas

### Aprovadas

- `npm run typecheck`: aprovado após a última rodada de alterações;
- ESLint direcionado aos arquivos alterados: 0 erros; apenas warnings preexistentes;
- `npx playwright test tests/sales-date-ranges.spec.ts`: 3 de 3 testes aprovados;
- `git diff --check`: aprovado; apenas avisos de normalização LF/CRLF;
- auditoria estática de `min-h-screen`, `100vh`, larguras fixas e tabelas extensas executada.

### Lint completo

`npm run lint` atualmente retorna:

- **7 erros**;
- **531 warnings**.

Erros atuais:

1. `SOPCashFlowCockpit.tsx`: reatribuição de `runningBalance` após render;
2. `SOPTable.tsx`: reatribuição de `runningStock` após render;
3. `CashLiquidityRadarView.tsx`: variável que pode ser `const`;
4. `CashLiquidityRadarView.tsx`: reatribuição de `runningBalance`;
5. `CockpitWeeklyCashFlow.tsx`: reatribuição de `runningBalance`;
6. e 7. `VisaoGeralSandboxHost.tsx`: aspas não escapadas no JSX.

Esses erros já estavam nas superfícies S&OP/sandbox e não foram introduzidos pela adaptação responsiva. Mesmo assim, devem ser resolvidos antes de exigir lint verde como gate de produção.

### Build

Uma execução de `npm run build` não concluiu porque o Next tentou buscar Geist/Geist Mono no Google Fonts em um ambiente sem acesso de rede. O TypeScript não indicou erro de compilação da implementação mobile.

O layout também carrega famílias adicionais por `fonts.googleapis.com`. Para builds herméticos, a recomendação é migrar fontes essenciais para arquivos locais usando `next/font/local`.

### QA visual no navegador

Foi iniciado o frontend local e configurado um viewport de 390×844. As rotas protegidas redirecionaram para o login Clerk e não havia sessão autenticada disponível. Por isso, não foi possível concluir capturas e inspeção visual com dados reais.

Esse é o único bloqueio para o aceite visual final das páginas protegidas.

## 7. Estado por grupo de rota

| Grupo | Implementação | Validação técnica | QA autenticado |
| --- | --- | --- | --- |
| Shell e navegação | Concluída | Aprovada | Pendente |
| Home | Concluída | Aprovada | Pendente |
| Tarefas e widget | Concluída | Aprovada | Pendente |
| Vendas principal | Concluída | Aprovada | Pendente |
| Marketplace, Inventário e LisaLog | Concluída | Aprovada | Pendente |
| Luneta e metas | Concluída | Aprovada | Pendente |
| S&OP e Nala | Concluída no escopo responsivo | Typecheck aprovado; lint legado pendente | Pendente |
| Assistência | Concluída | Aprovada | Pendente |
| Compras e Importação | Base responsiva concluída | Aprovada | Pendente |
| Financeiro | Concluída | Aprovada | Pendente |
| Marketing | Concluída | Aprovada | Pendente |
| Configurações e autenticação | Concluída | Aprovada | Pendente |

A matriz detalhada permanece em `docs/PARETO_MOBILE_ROUTE_MATRIX.md`.

## 8. Critérios para aceite visual final

Executar com usuário Clerk que possua acesso às rotas e com dados representativos.

Para cada grupo de rota, validar:

1. 320, 390 e 430 px;
2. tablet em retrato e paisagem;
3. desktop para regressão;
4. loading, vazio, erro e lista longa;
5. nomes, SKUs, valores e etiquetas excepcionalmente longos;
6. Sheet ou diálogo aberto;
7. abertura e retorno do teclado virtual;
8. orientação paisagem;
9. safe area em iOS;
10. navegação por teclado e zoom em 200%;
11. ausência de scroll horizontal no shell;
12. scroll horizontal apenas nas regiões densas que o declaram;
13. ação primária visível ou facilmente alcançável;
14. fechamento de modal/drawer sem depender de gesto preciso.

## 9. Próximos passos recomendados

### Prioridade 1 — concluir o aceite

- disponibilizar sessão Clerk ou estado de autenticação de teste;
- fornecer fixtures com dados realistas;
- executar a matriz de viewports;
- registrar screenshots de referência;
- corrigir apenas os desvios encontrados, evitando nova reestruturação ampla.

### Prioridade 2 — automatizar regressão visual

- criar testes Playwright autenticados por storage state;
- capturar `/home`, `/tarefas`, `/vendas`, `/compras`, `/financeiro`, `/marketing` e `/configuracoes`;
- adicionar casos dedicados para Luneta, Assistência e Pesquisa de Importação;
- comparar 320/390/430, tablet e desktop;
- adicionar dataset de estresse para textos e números longos.

### Prioridade 3 — estabilizar o pipeline

- corrigir os sete erros atuais do ESLint;
- reduzir warnings por lotes, começando por hooks e imports mortos;
- hospedar fontes localmente;
- executar `npm run build` em CI sem dependência de rede externa;
- manter `typecheck`, lint, build e Playwright como gates separados.

### Prioridade 4 — consolidar componentes responsivos

Depois do QA, e apenas onde houver repetição comprovada, considerar:

- `ResponsivePageHeader` para título, descrição e ações;
- `ResponsiveDataView` para alternar tabela/cards;
- `MobileFilterSheet` para filtros recorrentes;
- `KpiGrid` com densidades padronizadas;
- tokens de altura de toque, spacing e safe area em um único ponto.

Não extrair componentes somente por semelhança visual; preservar APIs simples e composição React.

### Prioridade 5 — preparação para aplicativo nativo

Nos próximos meses:

- mapear os cinco fluxos móveis mais frequentes antes de iniciar o app;
- validar analytics de uso da web mobile;
- escolher React Native/Expo se a equipe quiser maximizar compartilhamento de TypeScript;
- compartilhar contratos de API, autenticação, tipos e tokens, não componentes web baseados em DOM;
- preservar deep links entre web e app;
- manter um único backend e regras de autorização centralizadas;
- planejar cache, modo offline e notificações somente para fluxos que comprovadamente precisam deles.

## 10. Comandos de retomada

No diretório `frontend`:

```bash
npm run typecheck
npm run lint
npm run build
npx playwright test tests/sales-date-ranges.spec.ts
```

No diretório raiz:

```bash
git diff --check
git status --short
```

Antes de alterar ou separar commits, revisar o worktree inteiro para não misturar a iniciativa mobile com as mudanças paralelas de autoridade.

## 11. Definição de concluído

### Concluído agora

- decisão de arquitetura;
- fundação responsiva global;
- navegação única desktop/mobile;
- adaptação das rotas e componentes prioritários;
- tratamento das superfícies densas restantes;
- validações de tipo, lint direcionado e testes existentes;
- documentação da matriz e deste handoff.

### Pendente para produção

- QA visual autenticado;
- correções pontuais descobertas nesse QA;
- lint completo verde;
- build confirmado em ambiente com fontes acessíveis ou auto-hospedadas;
- teste em pelo menos um iPhone e um Android reais.

## 12. Resumo para a próxima task

O frontend web mobile não deve ser refeito nem separado em outra aplicação. A próxima task deve começar pelo QA autenticado, usando esta documentação e `docs/PARETO_MOBILE_ROUTE_MATRIX.md` como checklist. Se o QA encontrar problemas, as correções devem permanecer nos componentes responsivos atuais. Uma aplicação nativa futura será outro cliente do mesmo backend, não uma justificativa para duplicar o frontend web hoje.
