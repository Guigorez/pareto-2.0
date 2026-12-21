# Comercial, planejamento e Marketing no Pareto

Leitura estática do checkout em 13/12/2026. Ativo indica ligação encontrada no código. API registrada, disponibilidade no ambiente, acesso de um usuário e execução em produção são questões distintas. Nenhuma conta, base ou planilha real foi consultada.

**Aurora** classifica somente o protótipo local. Espelhado significa que há gesto correspondente na maquete. Parcial indica diferenças de escopo ou resultado. Ausente indica que não localizei equivalente. Infra identifica contratos, permissões e processamento. Incerto marca ligação que requer confirmação. Ajustes são propostas de cobertura.

| ID | Área | Fluxo atual | Evidência no Pareto | Aurora | Ajuste mínimo |
|---|---|---|---|---|---|
| COM-001 | Acesso | Dashboard Comercial por PAGE_SALES_DASHBOARD | `frontend/src/config/navigation.ts:107` | Infra | Aplicar permissão à entrada |
| COM-002 | Acesso | Metas por PAGE_SALES_GOALS | `frontend/src/config/navigation.ts:117` | Infra | Separar leitura e edição |
| COM-003 | Acesso | Margem por PAGE_SALES_QUICK_GOAL | `frontend/src/config/navigation.ts:127` | Infra | Respeitar acesso próprio |
| COM-004 | Acesso | S&OP tem entrada e PAGE_SALES_SOP próprios | `frontend/src/config/navigation.ts:139` | Infra | Preservar rota independente |
| COM-005 | Acesso | Central de ADS por PAGE_MARKETING_DASHBOARD | `frontend/src/config/navigation.ts:149` | Infra | Separar importação da consulta |
| COM-006 | Vendas | Buscar produto ou SKU em toda a página | `frontend/src/app/vendas/page.tsx:401` | Parcial | Propagar busca além da tabela |
| COM-007 | Vendas | Combinar canais e remover filtros individuais | `frontend/src/app/vendas/page.tsx:421` | Parcial | Manter seleção múltipla ao trocar datas |
| COM-008 | Vendas | Escolher período predefinido | `frontend/src/features/sales-dashboard/components/DateFilterPopover.tsx:255` | Parcial | Ampliar datas de demonstração |
| COM-009 | Vendas | Montar intervalos principal e comparativo | `frontend/src/features/sales-dashboard/components/DateFilterPopover.tsx:340` | Ausente | Adicionar dois calendários |
| COM-010 | Vendas | Comparar ao período anterior | `frontend/src/features/sales-dashboard/components/DateFilterPopover.tsx:303` | Parcial | Explicitar base |
| COM-011 | Vendas | Comparar ao mesmo período do ano anterior | `frontend/src/features/sales-dashboard/components/DateFilterPopover.tsx:315` | Ausente | Adicionar opção anual |
| COM-012 | Vendas | Ocultar gráficos e restaurar todos no menu móvel | `frontend/src/app/vendas/page.tsx:383` | Espelhado | Manter restauração |
| COM-013 | Vendas | Escolher painéis no desktop | `frontend/src/app/vendas/page.tsx:447` | Espelhado | Preservar seleção |
| COM-014 | Vendas | Consultar indicadores do recorte | `frontend/src/app/vendas/page.tsx:478`, `backend/app/modules/sales/router.py:155` | Espelhado | Vincular respostas do dashboard |
| COM-015 | Vendas | Inspecionar evolução de vendas | `frontend/src/app/vendas/page.tsx:495` | Espelhado | Identificar séries ilustrativas |
| COM-016 | Vendas | Alternar distribuição por canais e localização | `frontend/src/app/vendas/page.tsx:505` | Espelhado | Preservar recorte |
| COM-017 | Vendas | Ordenar produtos por indicadores | `frontend/src/components/modules/sales/SalesProductsTable.tsx:180`, `backend/app/modules/sales/router.py:317` | Espelhado | Preservar ordem na exportação |
| COM-018 | Vendas | Expandir SKU para examinar canais | `frontend/src/components/modules/sales/SalesProductsTable.tsx:276`, `backend/app/modules/sales/router.py:355` | Parcial | Exibir quebra na própria linha |
| COM-019 | Vendas | Exportar painel Excel | `frontend/src/app/vendas/page.tsx:388`, `frontend/src/features/sales-dashboard/exports.ts:35` | Parcial | Gerar livro completo |
| COM-020 | Vendas | Capturar painel PNG | `frontend/src/app/vendas/page.tsx:389`, `frontend/src/features/sales-dashboard/exports.ts:218` | Ausente | Adicionar captura |
| COM-021 | Vendas | Consultar registros de vendas via API | `backend/app/modules/sales/router.py:78` | Infra | Preservar filtros do contrato |
| COM-022 | Vendas | Consultar tendências por produto | `backend/app/modules/sales/router.py:388` | Infra | Ligar série ao detalhe |
| COM-023 | Vendas | Consultar elasticidade comercial | `backend/app/modules/sales/router.py:412` | Infra | Distinguir estimativas por modelo |
| COM-024 | Vendas | Consultar perfil agregado de compradores | `backend/app/modules/sales/router.py:431` | Infra | Expor apenas agregados autorizados |
| COM-025 | Vendas | Cruzar gênero, produto e marketplace | `backend/app/modules/sales/router.py:464` | Infra | Preservar dimensões |
| COM-026 | Vendas | Agregar categorias por mês | `backend/app/modules/sales/router.py:498` | Infra | Adicionar recorte mensal |
| COM-027 | Vendas | Consultar DIFAL por estado | `backend/app/modules/sales/router.py:530` | Infra | Separar tributo de participação geográfica |
| COM-028 | Vendas | Obter retrospectiva mensal no Python, rota retirada no Rust | `backend/app/modules/sales/router.py:552`, `backend-rust/src/main.rs:2569` | Infra | Confirmar o backend e a necessidade antes de expor |
| COM-029 | Vendas | Comparar períodos pela API | `backend/app/modules/sales/router.py:838` | Infra | Reutilizar contrato |
| COM-030 | Sincronização | Legado de sincronização em lote por anos | `backend/app/modules/sales/router.py:268` | Infra | Migrar chamadas para intervalo |
| COM-031 | Sincronização | Legado de sincronização anual | `backend/app/modules/sales/router.py:305` | Infra | Usar datas explícitas |
| COM-032 | Sincronização | Reprocessar intervalo com sales.sync | `backend/app/modules/sales/sync_router.py:51` | Infra | Mostrar escopo antes de disparar |
| COM-033 | Sincronização | Reconciliar vendas recentes com sales.sync | `backend/app/modules/sales/sync_router.py:145` | Infra | Exibir janela |
| COM-034 | Sincronização | Listar trabalhos e consultar um por ID | `backend/app/modules/sales/sync_router.py:236` | Infra | Mostrar andamento |
| COM-035 | Sincronização | Consultar estado e próxima sincronização | `backend/app/modules/sales/sync_router.py:262` | Infra | Exibir última atualização |
| COM-036 | Sincronização | Cron de vendas ERP por empresa | `backend/app/modules/cron/router.py:44` | Infra | Manter trava e histórico |
| COM-037 | Sincronização | Cron combinado de vendas e inventário | `backend/app/modules/cron/router.py:97` | Infra | Exibir resultado por etapa |
| COM-038 | Sincronização | Consultar execuções recentes do cron | `backend/app/modules/cron/router.py:159` | Infra | Preservar diagnóstico |
| COM-039 | Luneta | Abrir histórico com volume, meta e realizado e trocar ciclo | `frontend/src/app/vendas/luneta/page.tsx:671`, `backend/app/modules/sales/router.py:576` | Parcial | Incluir totais no seletor |
| COM-040 | Luneta | Obter períodos semanais do mês | `backend/app/modules/sales/router.py:585` | Infra | Usar calendário do servidor |
| COM-041 | Luneta | Carregar contexto mensal | `backend/app/modules/sales/router.py:600` | Infra | Vincular estoque e vendas |
| COM-042 | Luneta | Acompanhar receita contra meta | `frontend/src/app/vendas/luneta/page.tsx:797`, `backend/app/modules/sales/router.py:614` | Espelhado | Preservar base temporal |
| COM-043 | Luneta | Acompanhar volume realizado | `frontend/src/app/vendas/luneta/page.tsx:818` | Espelhado | Preservar unidades |
| COM-044 | Luneta | Conferir margem média real | `frontend/src/app/vendas/luneta/page.tsx:839` | Parcial | Identificar cálculo realizado |
| COM-045 | Luneta | Ver curva de desempenho | `frontend/src/app/vendas/luneta/page.tsx:907`, `backend/app/modules/sales/router.py:628` | Espelhado | Conectar série por período |
| COM-046 | Luneta | Iniciar mês vazio por importação ou inclusão | `frontend/src/app/vendas/luneta/page.tsx:871` | Ausente | Criar estado vazio |
| COM-047 | Luneta | Abrir inclusão de produto | `frontend/src/app/vendas/luneta/page.tsx:937` | Espelhado | Filtrar SKUs já incluídos |
| COM-048 | Luneta | Confirmar remoção de produto | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:373` | Parcial | Diferenciar remoção de exclusão do ciclo |
| COM-049 | Luneta | Escolher família de origem no diálogo S&OP | `frontend/src/components/modules/sales/goals/ImportSOPDialog.tsx:46` | Ausente | Listar abas autorizadas |
| COM-050 | Luneta | Incorporar metas positivas do mês por SKU | `frontend/src/components/modules/sales/goals/ImportSOPDialog.tsx:67`, `frontend/src/app/vendas/luneta/page.tsx:428` | Ausente | Mostrar inclusões e atualizações |
| COM-051 | Luneta | Buscar e limpar filtro de produtos | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:662` | Espelhado | Preservar busca por SKU |
| COM-052 | Luneta | Ordenar por produto, estoque, volume ou progresso | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:720` | Ausente | Habilitar cabeçalhos |
| COM-053 | Luneta | Conferir vendas de 30 dias e cobertura | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:315` | Parcial | Mostrar janela de cálculo |
| COM-054 | Luneta | Expandir canais na meta | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:287` | Ausente | Abrir matriz por marketplace |
| COM-055 | Luneta | Adicionar e remover tags de produto | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:243` | Ausente | Incluir seletor |
| COM-056 | Luneta | Criar tag com cor e seleção de SKUs | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:445` | Ausente | Adicionar diálogo coletivo |
| COM-057 | Luneta | Alternar entrada por preço ou margem no plano | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:689` | Parcial | Oferecer troca dentro da grade |
| COM-058 | Luneta | Ajustar redução tolerada da margem sugerida por estratégia e estoque | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:907` | Ausente | Exibir piso e origem |
| COM-059 | Luneta | Simular margem por semana e canal | `frontend/src/components/modules/sales/goals/LunetaTable.tsx:926` | Parcial | Devolver resultado à célula correta |
| COM-060 | Luneta | Comparar marketplaces dentro do simulador de metas | `frontend/src/components/modules/sales/goals/GoalMarginSimulator.tsx:582` | Parcial | Preservar semana ao comparar |
| COM-061 | Luneta | Salvar alterações como meta ativa com sales.goals_manage | `frontend/src/app/vendas/luneta/page.tsx:777`, `backend/app/modules/sales/router.py:689` | Parcial | Persistir e tratar falha |
| COM-062 | Luneta | Exclusão mensal tem diálogo e API, abertura pendente de confirmação | `frontend/src/app/vendas/luneta/page.tsx:947`, `backend/app/modules/sales/router.py:739` | Incerto | Localizar disparador antes de replicar |
| COM-063 | Luneta | Ler atividades mensais | `backend/app/modules/sales/router.py:766` | Infra | Exibir histórico do ciclo |
| COM-064 | Luneta | Registrar atividade com sales.goals_activity | `backend/app/modules/sales/router.py:799` | Infra | Respeitar permissão específica |
| COM-065 | Luneta | Consultar prévia S&OP pela API de metas | `backend/app/modules/sales/router.py:891` | Infra | Distinguir da leitura direta da matriz |
| COM-066 | Luneta por rota | Definir quantidade mensal por SKU com contexto de estoque | `frontend/src/app/vendas/luneta/[period]/LunetaPeriodClient.tsx:273` | Espelhado | Manter dados de referência |
| COM-067 | Luneta por rota | Paginar seleção mensal | `frontend/src/app/vendas/luneta/[period]/LunetaPeriodClient.tsx:341` | Ausente | Oferecer navegação em listas longas |
| COM-068 | Luneta por rota | Avançar com produtos selecionados | `frontend/src/app/vendas/luneta/[period]/LunetaPeriodClient.tsx:358` | Espelhado | Validar seleção |
| COM-069 | Luneta por rota | Voltar ao mês quando faltam metas | `frontend/src/app/vendas/luneta/[period]/weekly/LunetaWeeklyClient.tsx:361` | Parcial | Oferecer recuperação |
| COM-070 | Luneta por rota | Abrir simulador semanal apenas em célula desbloqueada | `frontend/src/app/vendas/luneta/[period]/weekly/LunetaWeeklyClient.tsx:457` | Parcial | Reproduzir bloqueios |
| COM-071 | Luneta por rota | Salvar planejamento semanal | `frontend/src/app/vendas/luneta/[period]/weekly/LunetaWeeklyClient.tsx:488` | Parcial | Persistir etapa intermediária |
| COM-072 | Luneta por rota | Revisar receita, volume e ticket projetados | `frontend/src/app/vendas/luneta/[period]/overview/LunetaOverviewClient.tsx:218` | Espelhado | Manter ponderação por volume |
| COM-073 | Luneta por rota | Conferir faturamento projetado por SKU | `frontend/src/app/vendas/luneta/[period]/overview/LunetaOverviewClient.tsx:261` | Espelhado | Preservar totais |
| COM-074 | Luneta por rota | Voltar às semanas para corrigir | `frontend/src/app/vendas/luneta/[period]/overview/LunetaOverviewClient.tsx:200` | Espelhado | Conservar edição |
| COM-075 | Luneta por rota | Confirmar revisão | `frontend/src/app/vendas/luneta/[period]/overview/LunetaOverviewClient.tsx:207` | Parcial | Aguardar retorno do servidor |
| COM-076 | Margem rápida | Buscar SKU ou produto | `frontend/src/app/vendas/viabilidade-margem/page.tsx:232` | Espelhado | Ligar catálogo |
| COM-077 | Margem rápida | Carregar crédito fiscal do produto e permitir ajuste | `frontend/src/app/vendas/viabilidade-margem/page.tsx:74` | Parcial | Exibir origem e sobreposição |
| COM-078 | Margem rápida | Obter peso faturável do perfil | `frontend/src/app/vendas/viabilidade-margem/page.tsx:107` | Infra | Preservar regras de peso |
| COM-079 | Margem rápida | Simular preço, quantidade e CMV | `frontend/src/app/vendas/viabilidade-margem/page.tsx:53` | Espelhado | Validar unidades |
| COM-080 | Margem rápida | Alterar investimento em Ads e demais custos | `frontend/src/app/vendas/viabilidade-margem/page.tsx:58` | Espelhado | Separar totais de valores unitários |
| COM-081 | Margem rápida | Calcular preço por margem desejada | `frontend/src/app/vendas/viabilidade-margem/page.tsx:134` | Espelhado | Validar casos inviáveis |
| COM-082 | Margem rápida | Selecionar marketplace | `frontend/src/app/vendas/viabilidade-margem/page.tsx:585` | Espelhado | Usar configurações da empresa |
| COM-083 | Margem rápida | Comparar canais | `frontend/src/app/vendas/viabilidade-margem/page.tsx:569` | Espelhado | Conferir bases comuns |
| COM-084 | Margem rápida | Abrir cotação de frete Correios | `frontend/src/app/vendas/viabilidade-margem/page.tsx:756` | Ausente | Integrar calculadora |
| COM-085 | Margem rápida | Restaurar frete padrão do canal | `frontend/src/app/vendas/viabilidade-margem/page.tsx:455` | Ausente | Adicionar ação de restauração |
| COM-086 | S&OP · matriz | Alternar caixa, visão geral e matriz | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:418` | Parcial | Restituir as três subabas |
| COM-087 | S&OP · matriz | Criar família de produtos | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:109`, `backend/app/modules/sales/sop_router.py:65` | Ausente | Adicionar criação de aba |
| COM-088 | S&OP · matriz | Renomear família | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:127`, `backend/app/modules/sales/sop_router.py:104` | Ausente | Editar aba |
| COM-089 | S&OP · matriz | Excluir família | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:137`, `backend/app/modules/sales/sop_router.py:157` | Ausente | Informar impacto |
| COM-090 | S&OP · matriz | Recalcular limites ao estender período | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:149` | Parcial | Conservar mês inicial da família |
| COM-091 | S&OP · matriz | Acrescentar mês | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:164` | Ausente | Estender horizonte |
| COM-092 | S&OP · matriz | Retirar mês final, sem disparador identificado | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:222` | Incerto | Explicitar efeito sobre metas |
| COM-093 | S&OP · matriz | Buscar produtos disponíveis no diálogo de inclusão | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:493`, `backend/app/modules/sales/sop_router.py:445` | Ausente | Consultar catálogo elegível |
| COM-094 | S&OP · matriz | Vincular material à família com sales.sop_manage | `backend/app/modules/sales/sop_router.py:206` | Infra | Atualizar matriz |
| COM-095 | S&OP · matriz | Retirar material da família | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:175`, `backend/app/modules/sales/sop_router.py:265` | Ausente | Separar vínculo do cadastro |
| COM-096 | S&OP · matriz | Arrastar e reordenar produtos | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:186`, `backend/app/modules/sales/sop_router.py:314` | Ausente | Persistir ordem |
| COM-097 | S&OP · matriz | Mover produto entre famílias | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:208`, `backend/app/modules/sales/sop_router.py:360` | Ausente | Escolher destino |
| COM-098 | S&OP · matriz | Buscar material na família | `frontend/src/components/modules/sales/sop/SOPTabBar.tsx:120` | Parcial | Preservar filtro por aba |
| COM-099 | S&OP · matriz | Dividir tela entre vendas e estoque em proporções ajustáveis | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1543` | Ausente | Sincronizar linhas |
| COM-100 | S&OP · matriz | Editar meta mensal em unidades | `frontend/src/components/modules/sales/sop/SOPTable.tsx:564` | Parcial | Vincular célula à família |
| COM-101 | S&OP · matriz | Editar preço unitário mensal | `frontend/src/components/modules/sales/sop/SOPTable.tsx:594` | Parcial | Permitir preço por período |
| COM-102 | S&OP · matriz | Replicar preço para meses futuros | `frontend/src/components/modules/sales/sop/SOPTable.tsx:656` | Ausente | Mostrar horizonte afetado |
| COM-103 | S&OP · matriz | Sinalizar ruptura por estoque projetado | `frontend/src/components/modules/sales/sop/SOPTable.tsx:132` | Espelhado | Conferir critérios |
| COM-104 | S&OP · matriz | Destacar linhas e colunas por cor | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1562` | Ausente | Incluir limpeza de destaques |
| COM-105 | S&OP · matriz | Pré-visualizar cenário percentual | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1552` | Espelhado | Separar simulação e aplicação |
| COM-106 | S&OP · matriz | Aplicar ajuste percentual em lote por mês | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:323`, `backend/app/modules/sales/sop_router.py:769` | Ausente | Confirmar escopo |
| COM-107 | S&OP · matriz | Salvar metas da matriz | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:306`, `backend/app/modules/sales/sop_router.py:690` | Parcial | Distinguir rascunho e gravação |
| COM-108 | S&OP · matriz | Converter cubagem da aba em equivalentes 40HC | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1975` | Parcial | Indicar capacidade e família |
| COM-109 | S&OP · matriz | Conferir cubagem mensal consolidada da empresa | `frontend/src/components/modules/sales/sop/SOPTable.tsx:2020`, `backend/app/modules/sales/sop_router.py:651` | Ausente | Agregar famílias |
| COM-110 | S&OP · matriz | Enviar compras planejadas do ano para Compras com sales.sop_export | `frontend/src/components/modules/sales/sop/SOPExplorer.tsx:363`, `backend/app/modules/sales/sop_router.py:842` | Ausente | Explicitar ano e retorno |
| COM-111 | S&OP · caixa e visão geral | Abrir cronograma de caixa de demonstração | `frontend/src/components/modules/sales/sop/SOPCashFlowCockpit.tsx:13` | Ausente | Indicar fonte simulada |
| COM-112 | S&OP · caixa e visão geral | Buscar contêiner, código ou SKU | `frontend/src/components/modules/sales/sop/CashFlowNotionTable.tsx:747` | Ausente | Adicionar busca ao cronograma |
| COM-113 | S&OP · caixa e visão geral | Alternar semana e mês ou consolidado mensal | `frontend/src/components/modules/sales/sop/CashFlowNotionTable.tsx:759` | Ausente | Manter granularidade |
| COM-114 | S&OP · caixa e visão geral | Filtrar horizonte fixo de 2026 e 2027 | `frontend/src/components/modules/sales/sop/CashFlowNotionTable.tsx:771` | Ausente | Identificar recorte do exemplo |
| COM-115 | S&OP · caixa e visão geral | Expandir saídas de contêineres e despesas | `frontend/src/components/modules/sales/sop/CashFlowNotionTable.tsx:453` | Ausente | Exibir componentes |
| COM-116 | S&OP · caixa e visão geral | Simular aporte ou empréstimo semanal | `frontend/src/components/modules/sales/sop/CashFlowNotionTable.tsx:104` | Ausente | Permitir zerar lançamento |
| COM-117 | S&OP · caixa e visão geral | Deslocar pagamento uma semana | `frontend/src/components/modules/sales/sop/SOPCashFlowCockpit.tsx:57` | Ausente | Recalcular saldos seguintes |
| COM-118 | S&OP · caixa e visão geral | Sinalizar caixa negativo e reserva baixa no cenário | `frontend/src/components/modules/sales/sop/SOPCashFlowCockpit.tsx:49` | Ausente | Identificar parâmetros do exemplo |
| COM-119 | S&OP · caixa e visão geral | Restaurar cronograma e aportes | `frontend/src/components/modules/sales/sop/SOPCashFlowCockpit.tsx:88` | Ausente | Oferecer reinício local |
| COM-120 | S&OP · caixa e visão geral | Alternar DRE sintética e analítica | `frontend/src/components/modules/sales/sop/CockpitDREMatrixView.tsx:314` | Ausente | Repor modos financeiros |
| COM-121 | S&OP · caixa e visão geral | Expandir deduções da DRE | `frontend/src/components/modules/sales/sop/CockpitDREMatrixView.tsx:380` | Ausente | Mostrar composição |
| COM-122 | S&OP · caixa e visão geral | Pesquisar e controlar blocos de despesas e retiradas | `frontend/src/components/modules/sales/sop/CockpitDREMatrixView.tsx:225` | Ausente | Manter controles independentes |
| COM-123 | S&OP · suprimentos | Informar compra planejada em unidades | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1044` | Espelhado | Validar quantidade por mês |
| COM-124 | S&OP · suprimentos | Acrescentar palete conforme unidades do SKU | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1064` | Ausente | Usar conversão do cadastro |
| COM-125 | S&OP · suprimentos | Zerar compra planejada | `frontend/src/components/modules/sales/sop/SOPTable.tsx:1030` | Parcial | Mostrar efeito na cobertura |
| COM-126 | Sincronização | Cron de reconciliação de vendas recentes | `backend/app/modules/cron/router.py:122` | Infra | Registrar janela e resultado |
| COM-127 | Previsões | Calcular demanda consultiva | `backend/app/modules/forecasting/router.py:95` | Infra | Identificar horizonte e modelo |
| COM-128 | Previsões | Listar provedores habilitados no ambiente | `backend/app/modules/forecasting/router.py:427` | Infra | Evitar lista fixa |
| COM-129 | Previsões | Comparar provedores | `backend/app/modules/forecasting/router.py:149` | Infra | Mostrar métricas por execução |
| COM-130 | Previsões | Simular reposição recomendada | `backend/app/modules/forecasting/router.py:188` | Infra | Separar recomendação do pedido |
| COM-131 | Previsões | Recuperar histórico por SKU | `backend/app/modules/forecasting/router.py:296` | Infra | Exibir versão e data |
| COM-132 | Previsões | Revisar decisão com alçada humana procurement.orders_manage | `backend/app/modules/forecasting/router.py:337` | Infra | Registrar responsável |
| COM-133 | Previsões | Consolidar pedidos por fornecedor com complemento de carga | `backend/app/modules/forecasting/router.py:442` | Infra | Mostrar quantidades adicionais |
| COM-134 | Previsões | Condicional para gerar processo de importação e contêiner oficial | `backend/app/modules/forecasting/router.py:532`, `backend/app/modules/forecasting/router.py:549` | Infra | Validar chave de ambiente e procurement.operations_manage |
| COM-135 | Previsões | Executar varredura manual de saúde do estoque | `backend/app/modules/forecasting/router.py:695` | Infra | Respeitar alçada de Compras |
| COM-136 | Previsões | Consultar alertas da empresa | `backend/app/modules/forecasting/router.py:715` | Infra | Distinguir alertas persistidos de cores locais |
| COM-137 | Previsões | Registrar ciência do comprador | `backend/app/modules/forecasting/router.py:770` | Infra | Manter autoria |
| COM-138 | Previsões | Simular promoção e efeito sobre demanda | `backend/app/modules/forecasting/router.py:842` | Infra | Mostrar hipóteses de preço |
| COM-139 | Previsões | Consultar elasticidade-preço por SKU | `backend/app/modules/forecasting/router.py:1037` | Infra | Expor limites da estimativa |
| COM-140 | Previsões | Consultar acurácia realizada e desvio de modelos | `backend/app/modules/forecasting/router.py:1080` | Infra | Identificar janela observada |
| COM-141 | Previsões | Disparar auditoria de acurácia sob demanda | `backend/app/modules/forecasting/router.py:1126` | Infra | Exibir resultado |
| COM-142 | Previsões | Cron de saúde do estoque entre empresas | `backend/app/modules/cron/router.py:206` | Infra | Registrar falhas por empresa |
| COM-143 | Previsões | Cron de acurácia das previsões em modo sombra | `backend/app/modules/cron/router.py:225` | Infra | Preservar janela retrospectiva |
| COM-144 | Marketing · painel | Definir intervalo personalizado | `frontend/src/app/marketing/page.tsx:108` | Parcial | Sincronizar grade e indicadores |
| COM-145 | Marketing · painel | Ativar comparação de períodos | `frontend/src/app/marketing/page.tsx:157` | Parcial | Mostrar datas dos dois recortes |
| COM-146 | Marketing · painel | Ver participação da receita atribuída | `frontend/src/app/marketing/page.tsx:296` | Espelhado | Identificar denominador |
| COM-147 | Marketing · painel | Ver participação de pedidos Ads | `frontend/src/app/marketing/page.tsx:343` | Espelhado | Manter pedidos totais |
| COM-148 | Marketing · painel | Conferir investimento e variação | `frontend/src/app/marketing/page.tsx:390` | Espelhado | Mostrar base comparativa |
| COM-149 | Marketing · painel | Ler ACOS sobre receita atribuída | `frontend/src/app/marketing/page.tsx:423` | Espelhado | Preservar definição |
| COM-150 | Marketing · painel | Ler TACOS sobre faturamento da operação | `frontend/src/app/marketing/page.tsx:431` | Espelhado | Preservar fonte de vendas |
| COM-151 | Marketing · painel | Explorar funil de anúncios | `frontend/src/app/marketing/page.tsx:452` | Espelhado | Tratar erro e ausência de série |
| COM-152 | Marketing · painel | Consultar calendário comercial de marketplaces | `frontend/src/app/marketing/page.tsx:455` | Espelhado | Indicar fonte dos eventos |
| COM-153 | Marketing · painel | Acompanhar campanhas no período do topo | `frontend/src/app/marketing/page.tsx:486`, `frontend/src/components/modules/sales/AdsTableAstryx.tsx:316` | Espelhado | Preservar intervalo ao navegar |
| COM-154 | Marketing · campanhas | Ordenar campanhas por desempenho | `frontend/src/components/modules/sales/AdsTableAstryx.tsx:414` | Espelhado | Conferir colunas disponíveis |
| COM-155 | Marketing · campanhas | Abrir gerenciador de decisões | `frontend/src/components/modules/sales/AdsTableAstryx.tsx:343` | Ausente | Incluir diálogo de manutenção |
| COM-156 | Marketing · campanhas | Criar etiqueta de decisão | `frontend/src/components/modules/sales/ManageDecisionsModal.tsx:32` | Ausente | Escolher nome e variante |
| COM-157 | Marketing · campanhas | Editar etiqueta | `frontend/src/components/modules/sales/ManageDecisionsModal.tsx:32` | Ausente | Manter referências |
| COM-158 | Marketing · campanhas | Remover etiqueta | `frontend/src/components/modules/sales/ManageDecisionsModal.tsx:32` | Ausente | Definir efeito visual em campanhas existentes |
| COM-159 | Marketing · campanhas | Expandir produto na tabela | `frontend/src/components/modules/sales/AdsTableAstryx.tsx:561` | Parcial | Repor linhas por canal |
| COM-160 | Marketing · campanhas | Nomear campanha em diálogo | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1395` | Parcial | Tratar colisões |
| COM-161 | Marketing · campanhas | Criar grupo Ads com marketing.ads_groups_manage | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1420`, `backend/app/modules/sales/ads_router.py:394` | Parcial | Associar identificadores externos |
| COM-162 | Marketing · campanhas | Atualizar grupo existente | `backend/app/modules/sales/ads_router.py:413` | Infra | Preservar vínculos |
| COM-163 | Marketing · campanhas | Excluir grupo pela API, disparador específico incerto | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:291`, `backend/app/modules/sales/ads_router.py:434` | Incerto | Distinguir grupo e plano |
| COM-164 | Marketing · campanhas | Consultar itens do grupo | `backend/app/modules/sales/ads_router.py:454` | Infra | Expor composição |
| COM-165 | Marketing · campanhas | Vincular item ao grupo | `backend/app/modules/sales/ads_router.py:466` | Infra | Validar SKU |
| COM-166 | Marketing · campanhas | Alterar item vinculado | `backend/app/modules/sales/ads_router.py:486` | Infra | Refletir mudança na grade |
| COM-167 | Marketing · campanhas | Desvincular item | `backend/app/modules/sales/ads_router.py:507` | Infra | Manter demais itens |
| COM-168 | Marketing · campanhas | Acrescentar marketplace ao grupo | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:400` | Parcial | Reutilizar grupo existente |
| COM-169 | Marketing · campanhas | Criar plano com orçamento semanal | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:352`, `backend/app/modules/sales/ads_router.py:573` | Espelhado | Persistir com marketing.ads_spend_manage |
| COM-170 | Marketing · campanhas | Editar plano semanal | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:475` | Espelhado | Usar semana de referência |
| COM-171 | Marketing · campanhas | Excluir lançamento semanal individual | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:476`, `backend/app/modules/sales/ads_router.py:613` | Parcial | Explicitar canal e semana |
| COM-172 | Marketing · campanhas | Exclusão coletiva definida sem consumo claro na tabela | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:487`, `frontend/src/components/modules/sales/AdsTableAstryx.tsx:100` | Incerto | Mostrar seleção e falhas individuais |
| COM-173 | Marketing · campanhas | Salvamento coletivo de orçamentos definido, acionamento incerto | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:505` | Incerto | Confirmar ligação do controle |
| COM-174 | Marketing · campanhas | Editar lançamento diário por origem e SKU | `frontend/src/components/modules/sales/ProductRow.tsx:371`, `backend/app/modules/sales/ads_router.py:544` | Parcial | Manter autoria e granularidade |
| COM-175 | Marketing · campanhas | Conferir pedidos válidos e receita ajustada por cancelamentos do ERP | `frontend/src/components/modules/sales/ProductRow.tsx:385` | Parcial | Distinguir valores reportados e ajustados |
| COM-176 | Marketing · campanhas | Excluir gasto por identificador | `backend/app/modules/sales/ads_router.py:712` | Infra | Diferenciar remoção semanal |
| COM-177 | Marketing · campanhas | Consultar grade semanal | `backend/app/modules/sales/ads_router.py:663` | Infra | Preservar início da semana |
| COM-178 | Marketing · campanhas | Consultar grade por intervalo | `backend/app/modules/sales/ads_router.py:686` | Infra | Manter recortes parciais |
| COM-179 | Marketing · campanhas | Obter indicadores agregados de Ads | `backend/app/modules/sales/ads_router.py:748` | Infra | Conferir fonte usada pelo painel |
| COM-180 | Marketing · campanhas | Consolidar gasto por produto | `backend/app/modules/sales/ads_router.py:893` | Infra | Vincular agrupamento |
| COM-181 | Marketing · arquivos | Selecionar relatório Shopee e conferir prévia | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1463`, `frontend/src/components/modules/marketing/ShopeeAdsImportDialog.tsx:337`, `backend/app/modules/sales/ads_router.py:139` | Parcial | Ler arquivo e apresentar divergências |
| COM-182 | Marketing · arquivos | Resolver conflitos de origem na Shopee | `backend/app/modules/sales/ads_import_service.py:235` | Ausente | Exibir alternativas permitidas |
| COM-183 | Marketing · arquivos | Confirmar Shopee com token de prévia | `backend/app/modules/sales/ads_router.py:176`, `backend/app/modules/sales/ads_import_service.py:309` | Ausente | Exigir nova conferência se o estado mudou |
| COM-184 | Marketing · arquivos | Conferir arquivo TikTok | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1464`, `frontend/src/components/modules/marketing/TikTokAdsImportDialog.tsx:345`, `backend/app/modules/sales/ads_router.py:227` | Parcial | Mostrar diagnóstico por linha |
| COM-185 | Marketing · arquivos | Informar data de gasto TikTok | `frontend/src/components/modules/marketing/TikTokAdsImportDialog.tsx:185` | Ausente | Refazer prévia |
| COM-186 | Marketing · arquivos | Confirmar TikTok e consultar inserções e atualizações | `frontend/src/components/modules/marketing/TikTokAdsImportDialog.tsx:261`, `backend/app/modules/sales/ads_router.py:262` | Ausente | Mostrar resultado real |
| COM-187 | Marketing · arquivos | Conferir Product Ads do Mercado Livre | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1465`, `frontend/src/components/modules/marketing/MercadoLivreAdsImportDialog.tsx:388`, `backend/app/modules/sales/ads_router.py:300` | Parcial | Interpretar período e identificadores |
| COM-188 | Marketing · arquivos | Corrigir data do Mercado Livre | `frontend/src/components/modules/marketing/MercadoLivreAdsImportDialog.tsx:259` | Ausente | Recalcular prévia |
| COM-189 | Marketing · arquivos | Vincular código ML a grupo ou perfil de SKU | `frontend/src/components/modules/marketing/MercadoLivreAdsImportDialog.tsx:266` | Ausente | Revalidar prévia após vínculo |
| COM-190 | Marketing · arquivos | Confirmar importação Mercado Livre | `backend/app/modules/sales/ads_router.py:335` | Ausente | Mostrar totais gravados |
| COM-191 | Marketing · arquivos | Auditar prévias por empresa e provedor | `backend/app/modules/sales/ads_router.py:84` | Infra | Manter rastreabilidade |
| COM-192 | Marketing · arquivos | Baixar Excel de Ads | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1462`, `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1316` | Parcial | Preservar abas e fórmulas aplicáveis |
| COM-193 | Marketing · arquivos | Atender pedido de Excel por evento do cliente | `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1321` | Infra | Validar consumidor |
| COM-194 | Marketing · arquivos | Gerar Excel empresarial pelo serviço de consulta | `backend/app/modules/bot_query/services/marketing_excel.py:1123` | Infra | Conferir equivalência separadamente |
| COM-195 | Marketing · processamento | Consultar fotografias diárias | `backend/app/modules/sales/ads_router.py:762` | Infra | Indicar atualização |
| COM-196 | Marketing · processamento | Reprocessar intervalo com marketing.ads_reprocess | `backend/app/modules/sales/ads_router.py:791` | Infra | Exibir período afetado |
| COM-197 | Marketing · processamento | Consultar perfil de segurança | `backend/app/modules/sales/ads_router.py:821` | Infra | Distinguir leitura e reconstrução |
| COM-198 | Marketing · processamento | Reconstruir perfil sob demanda | `backend/app/modules/sales/ads_router.py:864` | Infra | Aplicar autorização do servidor |
| COM-199 | Marketing · processamento | Cron de reconstrução de segurança Ads | `backend/app/modules/cron/router.py:181` | Infra | Registrar janela processada |
| COM-200 | Marketing · processamento | Obter orientações operacionais por conjunto de SKUs | `backend/app/modules/sales/ads_router.py:907` | Infra | Separar sugestão e decisão |
| COM-201 | Marketing · processamento | Consultar orientação de SKU individual | `backend/app/modules/sales/ads_router.py:946` | Infra | Exibir contexto do cálculo |
| COM-202 | Marketing · campanhas | Filtrar por campanha, produto ou SKU | `frontend/src/components/modules/sales/AdsTableAstryx.tsx:304` | Espelhado | Preservar busca ao ordenar |
| COM-203 | Marketing · arquivos | Copiar IDs Shopee sem SKU vinculado | `frontend/src/components/modules/marketing/ShopeeAdsImportDialog.tsx:286` | Ausente | Incluir lista de pendências |
| COM-204 | Marketing · decisões | Recuperar etiquetas locais do navegador | `frontend/src/hooks/use-decision-tags.ts:21` | Parcial | Explicitar alcance local |
| COM-205 | Luneta · consulta | Consultar mês e indicadores por ferramenta MCP | `backend/app/modules/bot_query/mcp_tools/luneta_tools.py:46` | Infra | Preservar contexto autorizado |
| COM-206 | Luneta · consulta | Solicitar gravação de metas por ferramenta MCP | `backend/app/modules/bot_query/mcp_tools/luneta_tools.py:119` | Infra | Verificar autorização da escrita |
| COM-207 | Marketing · consulta | Solicitar Excel por ferramenta MCP | `backend/app/modules/bot_query/mcp_tools/marketing_tools.py:349` | Infra | Validar canal de entrega |

## Arquivos e transferências

- **Vendas.** O cliente monta Resumo Geral e, conforme os dados disponíveis, Canais, Top Produtos e Localização. O nome usa a data local de geração. A captura PNG é outra ação. Ver `frontend/src/features/sales-dashboard/exports.ts:35`, `frontend/src/features/sales-dashboard/exports.ts:76`, `frontend/src/features/sales-dashboard/exports.ts:116`, `frontend/src/features/sales-dashboard/exports.ts:167` e `frontend/src/features/sales-dashboard/exports.ts:242`. A maquete baixa somente as linhas ordenadas de produtos em CSV com separador ponto e vírgula em `prototipos/pareto-desktop/comercial/vendas.js:241`.
- **Luneta.** Importar S&OP consulta abas e a matriz de um mês. Mantém a lista atual, ignora metas não positivas, normaliza SKU, atualiza volume existente ou adiciona produto. A confirmação visual da importação antecede a gravação da meta. Ver `frontend/src/components/modules/sales/goals/ImportSOPDialog.tsx:59` e `frontend/src/app/vendas/luneta/page.tsx:428`.
- **Compras.** Exportar usa o ano inicial da aba. O serviço busca compras positivas da empresa no ano, sem filtrar pela família aberta, e cria pedidos e itens. Há retorno de erro quando faltam compras planejadas. Ver `backend/app/modules/sales/sop_service.py:557`, `backend/app/modules/sales/sop_service.py:641` e `backend/app/modules/sales/sop_service.py:680`. Antes de repetir, conferir o que já foi criado. Não há download nessa ação.
- **Ads.** O menu da tabela abre os três diálogos em `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1463`. O seletor aceita CSV e XLSX. O leitor trata codificação, separador e folhas OpenXML e rejeita XLS legado em `backend/app/modules/sales/ads_upload_service.py:30` e `backend/app/modules/sales/ads_upload_service.py:190`. O backend normaliza métricas, resolve catálogo e classifica linhas em `backend/app/modules/sales/ads_upload_service.py:365`, `backend/app/modules/sales/ads_upload_service.py:848` e `backend/app/modules/sales/ads_upload_service.py:970`. Prévia e confirmação exigem marketing.ads_import. A prévia já pode produzir auditoria.
- **Conciliação.** Shopee envia resolução, confirmação de origem distinta e token em `frontend/src/components/modules/marketing/ShopeeAdsImportDialog.tsx:249`. O serviço refaz o plano sob serialização e verifica alterações em `backend/app/modules/sales/ads_import_service.py:299`. TikTok interpreta data no nome em `backend/app/modules/sales/ads_upload_service.py:558`. Mercado Livre interpreta IDs e datas em `backend/app/modules/sales/ads_upload_service.py:685`. A vinculação de código pode alterar grupo ou perfil antes da gravação de gastos. A correção de data depende de o relatório não ser multidiário. Não extrapolar o token Shopee aos demais canais.
- **Saída Ads.** O livro do cliente contém Dados, Geral, Shopee, Mercado Livre, TikTok e consolidações Mês - Por Canal e Mês - Por Produto. Uma categoria vazia pode conter aviso. Ver `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:593`, `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:612`, `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:674`, `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1159` e `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1221`. Existe também gerador Python em `backend/app/modules/bot_query/services/marketing_excel.py:559`. A equivalência dos livros permanece pendente de teste com dados sintéticos.

## Evidências da maquete e lacunas

- **Comercial.** Em `prototipos/pareto-desktop/comercial/vendas.js:214`, período e canal podem redefinir um ao outro. Os traçados intradiários são ilustrativos conforme `prototipos/pareto-desktop/comercial/vendas.js:31`. O acompanhamento, as etapas mensal, semanal e de revisão e o salvamento local aparecem em `prototipos/pareto-desktop/comercial/metas.js:51`, `prototipos/pareto-desktop/comercial/metas.js:122`, `prototipos/pareto-desktop/comercial/metas.js:141`, `prototipos/pareto-desktop/comercial/metas.js:165` e `prototipos/pareto-desktop/comercial/metas.js:247`. A simulação troca base, canal e modo e permite voltar ao plano ou anúncio em `prototipos/pareto-desktop/comercial/margem.js:170`. Validar regras de comissão e frete separadamente.
- **Planejamento.** A maquete encadeia demanda, cobertura e reposição. Permite variar volume de −30% a +30%, editar saldo inicial e testar compras em `prototipos/pareto-desktop/sop/demanda.js:44`, `prototipos/pareto-desktop/sop/cobertura.js:96` e `prototipos/pareto-desktop/sop/reposicao.js:138`. Os SKUs do cenário não correspondem ao catálogo de importação em `prototipos/pareto-desktop/sop/plano.js:1`. A ocupação visual de 40HC não comprova estufagem nem execução do motor de previsão.
- **Marketing.** Dados de exemplo em `prototipos/pareto-desktop/marketing/base.js:33` alimentam indicadores, funil e ranking em `prototipos/pareto-desktop/marketing/painel.js:24`. Há agenda em `prototipos/pareto-desktop/marketing/calendario.js:58`, decisões e edição semanal em `prototipos/pareto-desktop/marketing/campanhas.js:145` e edição diária em `prototipos/pareto-desktop/marketing/planos.js:62`. A conferência usa amostras sem ler arquivos e mantém lançamentos. A saída é CSV de campanhas filtradas em `prototipos/pareto-desktop/marketing/arquivos.js:4` e `prototipos/pareto-desktop/marketing/arquivos.js:31`. A galeria de criativos em `prototipos/pareto-desktop/marketing/criativos.js:61` não comprova gestão de peças no Pareto atual.

## Riscos e limites de interpretação

1. **Acesso e rotas.** A navegação declara permissões de página em `frontend/src/config/navigation.ts:98`. As escritas verificam capacidades próprias. O desktop registra as telas e os clientes por período em `frontend/src/features/desktop/workspace-routes.tsx:13` e `frontend/src/features/desktop/workspace-routes.tsx:40`. A Luneta usa também URLs com período em consulta em `frontend/src/lib/routes.ts:31`. A existência das etapas por rota não garante um atalho na tela principal. O estado de exclusão mensal aparece em `frontend/src/app/vendas/luneta/page.tsx:164`, com confirmação em `frontend/src/app/vendas/luneta/page.tsx:947`. Não encontrei abertura explícita. Para remover mês, a propriedade chega a `frontend/src/components/modules/sales/sop/SOPTable.tsx:1224` sem acionamento identificado.
2. **Dados simulados no próprio Pareto.** Caixa inicializa SANDBOX_CONTAINERS e SANDBOX_WEEKS em `frontend/src/components/modules/sales/sop/SOPCashFlowCockpit.tsx:13`. Junho de 2026 é marcado como realizado pelo código. A DRE usa SANDBOX_DRE_DATA em `frontend/src/components/modules/sales/sop/CockpitDREMatrixView.tsx:37`. O calendário usa eventos locais em `frontend/src/components/modules/marketing/MarketplaceCalendar.tsx:3`. Nenhum desses elementos comprova atualização por ERP. A matriz consulta serviço próprio em `backend/app/modules/sales/sop_service.py:188`.
3. **Automação condicional.** Os gatilhos verificam segredo em `backend/app/modules/cron/router.py:23`. O agendador documenta cadência sugerida e implementa trava e histórico em `backend/app/core/scheduler.py:9` e `backend/app/core/scheduler.py:65`. A configuração externa e a última execução não foram verificadas. A mensagem legada em `backend/app/modules/sales/router.py:278` sugere um caminho diferente da montagem efetiva sob /sync em `backend/app/main.py:228` e `backend/app/modules/sales/sync_router.py:51`.
4. **Previsões.** O roteador está registrado em `backend/app/main.py:232`. Há comparação e classificação de modelos em `backend/app/modules/forecasting/selection.py:190`. Não localizei página dedicada consumindo essas rotas no frontend consultado. A criação oficial retorna 503 se FORECAST_WRITE_ACTIONS_ENABLED estiver desativado em `backend/app/modules/forecasting/router.py:82`. A simulação local não valida gravações, aprovações, autorização por empresa ou acurácia.
5. **Validação pendente.** A revisão foi documental e estática. Restam testes de navegação por perfil, persistência após recarga, concorrência na importação, reconciliação entre receita atribuída e ERP e comparação dos arquivos exportados. Nenhuma paridade de produção foi aferida.
