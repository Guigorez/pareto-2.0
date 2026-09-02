# Pareto — Mapa de ações para papéis e responsabilidades

Status: mapa funcional v0.1

> **Nota de atualização (01/09/2026):** este inventário continua útil como
> referência técnica, mas as decisões por pessoa e a separação atual entre
> função, autoridade e responsabilidade estão em
> [`PARETO_PEOPLE_ACCESS_MATRIX.md`](./PARETO_PEOPLE_ACCESS_MATRIX.md). Onde
> este documento mencionar pacotes genéricos de “Papel”, a matriz nova tem
> precedência.

Este documento é o inventário do que uma pessoa pode fazer no Pareto. Ele foi
montado a partir das páginas e endpoints existentes no código; não é uma lista
de ideias futuras apresentada como se já estivesse pronta.

## Como ler o mapa

- **Papel** é um pacote reutilizável de ações. Ex.: `Financeiro operacional`.
- **Responsabilidade** é uma parte menor do trabalho que pode ser atribuída,
  compartilhada ou coberta. Ex.: `Lançar despesas`.
- **Ver** significa consultar a informação.
- **Criar/Editar** significa alterar o conteúdo operacional daquele módulo.
- Uma ação adicional só aparece quando há uma diferença real de risco ou de
  fluxo, como `Aprovar`, `Importar`, `Excluir` ou `Exportar`.

Não vamos transformar cada endpoint em uma permissão. A tela deve mostrar a
decisão de negócio; o backend continua usando identificadores técnicos.

## Regra fixa de tarefas

| Recurso | Ver | Criar/Editar | Observação |
|---|---|---|---|
| Tarefas compartilhadas | Sempre ativo | Configurável | Tarefas gerais e de equipe são visíveis para todas as pessoas da empresa. |
| Tarefas pessoais/privadas | Proprietário | Proprietário | Privacidade não pode ser removida por papel ou função. |
| Kanban, To Do, calendário e Modo Foco | Derivado de Tarefas | Derivado de Tarefas | São visões do mesmo trabalho, não bancos de dados separados. |

Hoje, somente `Criar/Editar` de tarefas está conectado ao novo resolvedor de
acesso. A visualização é uma regra fixa do produto.

## Mapa operacional

### Tarefas, Kanban e produtividade

| Área exibida | Ações que fazem sentido | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Tarefas | Ver; Criar/Editar | Criar demanda; editar prazo/prioridade; atribuir responsável; acompanhar entrega | Criar/Editar já conectado; Ver é regra fixa |
| Quadros | Ver; Criar quadro | Criar board; organizar fluxo de uma área | Endpoint de criação existe; falta ligar ao novo acesso |
| Colunas | Ver; Criar/Editar; Excluir | Configurar etapas do fluxo | CRUD existe; falta ligar ao novo acesso |
| Etiquetas | Ver; Criar/Editar | Criar etiqueta; padronizar classificação | CRUD parcial existe; falta ligar ao novo acesso |
| Calendário | Ver; Criar/Editar; Excluir | Planejar evento; ajustar agenda | CRUD existe; falta ligar ao novo acesso |
| Meu dia / Modo Foco | Usar próprio | Planejar o dia; iniciar foco; pausar; concluir; bloquear/desbloquear | Regra pessoal, não precisa de papel novo |
| Histórico de tarefas | Ver | Auditar andamento de uma demanda | Endpoint existe; falta ligar ao novo acesso |
| Copiloto de foco | Executar sugestão | Pedir plano de execução para uma tarefa | IA existe; decisão final continua humana |

### Vendas

| Área exibida | Ações | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Dashboard de vendas | Ver | Acompanhar faturamento, pedidos e indicadores | Página/API existentes; usa RBAC legado |
| Análises de vendas | Ver | Analisar produtos, canais, tendências, elasticidade e perfil comprador | Página/API existentes; usa RBAC legado |
| Sincronização de vendas | Executar sincronização | Atualizar vendas por período; reprocessar dados | Endpoint existe; ação sensível, não automática para todo mundo |
| Metas / Luneta | Ver; Criar/Editar | Definir meta mensal; registrar acompanhamento; consultar progresso | CRUD existente; usa RBAC legado |
| Análise de margem | Ver; Simular | Avaliar viabilidade e margem de um produto | API existente; usa RBAC legado |
| S&OP Mestre / Planejamento 360 | Ver; Criar/Editar; Exportar | Montar plano; editar produtos e metas; exportar compras planejadas | CRUD/exportação existentes; usa RBAC legado |
| Assistência técnica | Ver; Criar/Editar; Excluir | Abrir e atualizar atendimento RMA; movimentar status | CRUD existente; usa RBAC legado |

### Marketing e ADS

| Área exibida | Ações | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Dashboard ADS | Ver | Acompanhar investimento, ROAS e desempenho | Página/API existentes; usa RBAC legado |
| Grupos de anúncios | Ver; Criar/Editar; Excluir | Organizar produtos em grupos | CRUD existente; falta ligar ao novo acesso |
| Gastos ADS | Ver; Importar; Criar/Editar; Excluir | Lançar gasto; importar CSV; corrigir semana | CRUD/importação existentes; falta ligar ao novo acesso |
| Snapshots e reprocessamento | Ver; Reprocessar | Recalcular histórico de anúncios | Endpoint existe; ação restrita recomendada |
| Perfil de segurança ADS | Ver; Rebuild | Consultar e reconstruir perfil de segurança | Endpoint existe; ação restrita recomendada |

### Inventário e operação

| Área exibida | Ações | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Inventário físico | Ver; Criar/Editar | Atualizar saldo, perfil de produto e histórico | CRUD existente; usa RBAC legado |
| Estratégia ABC/XYZ | Ver | Analisar giro, cobertura e classificação | API existente; leitura |
| Visibilidade de produtos | Ver; Criar/Editar | Ocultar/mostrar produto em análises | Endpoint existente; ação restrita recomendada |
| Grupos de produtos | Ver; Criar/Editar; Excluir | Organizar produtos usados em ADS/inventário | CRUD existente; falta ligar ao novo acesso |
| Sincronização de inventário | Executar sincronização | Atualizar estoque a partir da origem | Endpoint existe; ação restrita recomendada |
| Expedição / LisaLog | Ver; Importar; Aplicar; Exportar | Importar extrato; revisar tarifas; aplicar dados; exportar planilha | Fluxo existente; falta ligar ao novo acesso |
| Etiquetas logísticas | Executar exportação | Gerar arquivo de etiquetas para operação | Endpoint existente; falta ligar ao novo acesso |

### Procurement e importação

| Área exibida | Ações | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Pedidos de compra | Ver; Criar/Editar; Excluir; Recalcular | Criar pedido; atualizar itens; recalcular custos | CRUD existente; usa RBAC legado |
| Operações de importação | Ver; Criar/Editar; Excluir | Acompanhar operação; adicionar contêiner; atualizar custos definitivos | CRUD existente; usa RBAC legado |
| Documentos e notas da operação | Ver; Criar/Editar; Excluir | Anexar documento; registrar observação; corrigir nota | CRUD existente; falta ligar ao novo acesso |
| Fábricas e fornecedores | Ver; Criar/Editar; Excluir | Cadastrar e manter fábrica/fornecedor | CRUD existente; falta ligar ao novo acesso |
| Catálogo de produtos | Ver; Criar/Editar; Excluir | Manter itens e dados de compra | CRUD existente; falta ligar ao novo acesso |
| Tributos, NCM e custos | Ver; Criar/Editar; Excluir | Atualizar NCM; manter custos e taxas Siscomex | CRUD existente; ação sensível recomendada |
| Pesquisa de importação | Ver; Simular; Criar/Editar | Simular cenários e salvar premissas | Página/API existentes; usa RBAC legado |
| Relatórios de importação | Ver; Exportar | Gerar proforma, invoice, packing list e custo unitário | Endpoints existentes; falta ligar ao novo acesso |
| Sugestões Nala | Executar análise | Pedir análise de compras, planejamento e COMEX | IA existente; não altera dados sozinha |

### Financeiro

| Área exibida | Ações | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Dashboard financeiro | Ver | Consultar posição consolidada e indicadores | Página/API existentes; usa RBAC legado |
| Lançamentos | Ver; Criar/Editar; Excluir | Lançar despesa/receita; corrigir; excluir lançamento | CRUD existente; ação sensível |
| Recorrências | Ver; Criar/Editar; Excluir | Configurar lançamentos recorrentes | Endpoint existente; falta separar no novo acesso |
| Categorias e DRE | Ver; Criar/Editar; Excluir | Manter categorias, subcategorias e estrutura da DRE | CRUD existente; ação sensível |
| Boletos | Executar leitura | Extrair dados de boleto para conferência | Parser existente; não aprova pagamento |
| Marketplaces financeiros | Ver; Importar; Criar/Editar; Excluir; Confirmar | Importar arquivo; revisar; confirmar consolidação; corrigir | Fluxo existente; confirmação deve ser restrita |
| Extrato LisaLog | Ver; Importar; Aplicar; Exportar | Conferir e aplicar tarifas logísticas | Fluxo existente; ação sensível |

### Organização e administração

| Área exibida | Ações | Responsabilidades possíveis | Situação |
|---|---|---|---|
| Pessoas | Ver; Criar/Editar; Excluir | Cadastrar, atualizar e desativar membro | API existente; ainda protegida pelo RBAC legado |
| Equipes | Ver; Criar/Editar; Excluir | Criar equipe; distribuir membros | API existente; ainda protegida pelo RBAC legado |
| Funções | Ver; Criar/Editar | Manter descrição profissional | Novo módulo existente |
| Responsabilidades | Ver; Criar/Editar | Criar unidade de trabalho e suas ações | Novo módulo existente |
| Papéis | Ver; Criar/Editar | Criar pacote reutilizável de ações | Novo módulo existente |
| Atribuições | Ver; Criar/Editar | Ligar pessoa a função, papel e responsabilidade | Novo módulo existente |
| Coberturas | Ver; Criar/Editar; Ativar | Distribuir trabalho durante férias/ausência | Novo módulo existente |
| Auditoria | Ver | Consultar alterações e decisões administrativas | API existente; ação restrita |
| Configuração do sistema | Ver; Criar/Editar | Manter parâmetros da empresa e tributos | API existente; ação restrita |

### Integrações e IA

Estas ações existem no código, mas não devem aparecer como tarefas comuns de
uma equipe sem uma decisão explícita:

- conectar/sincronizar Microsoft Calendar e criar reunião no Teams;
- conectar Mercado Livre;
- executar sincronizações automáticas e rotinas de cron;
- executar análises da Guilhermina, Nala e Copiloto de foco;
- administrar credenciais, provedores de IA e integrações externas.

Para IA, o papel deve permitir **executar análise**. A IA pode sugerir,
classificar ou explicar; não deve ganhar permissão implícita para aprovar,
excluir ou alterar dados críticos.

## Papéis iniciais sugeridos

Os papéis abaixo são pacotes de ações. Eles não substituem as
responsabilidades específicas; servem para o acesso recorrente.

| Papel | Pacote inicial |
|---|---|
| Administração do sistema | Organização e acessos; configuração; auditoria; integrações; todas as áreas operacionais |
| Diretoria / Gerência | Ver em todas as áreas; Criar/Editar onde acompanha a operação; aprovações financeiras e de compras quando formalmente definidas |
| Financeiro operacional | Financeiro: Ver + Criar/Editar; importar/conferir marketplaces e LisaLog; categorias conforme necessidade |
| Procurement e importação | Compras/importação: Ver + Criar/Editar; pedidos; operações; fornecedores; catálogo; custos e NCM |
| Operação e logística | Tarefas: Ver + Criar/Editar; inventário; expedição; etiquetas; assistência técnica |
| Marketing / ADS | Marketing: Ver + Criar/Editar; importar gastos; grupos; reprocessamentos autorizados |
| Consulta | Ver nas áreas necessárias, sem ações de alteração |

## Responsabilidades iniciais sugeridas

Estas são unidades pequenas o suficiente para compartilhar ou cobrir:

- Criar e atualizar tarefas do fluxo;
- Organizar quadro e colunas do Kanban;
- Gerenciar etiquetas;
- Planejar o próprio dia e executar foco;
- Lançar e corrigir movimentações financeiras;
- Conferir arquivos de marketplaces;
- Aplicar e exportar dados da LisaLog;
- Manter categorias e subcategorias financeiras;
- Criar e atualizar pedido de compra;
- Acompanhar operação de importação;
- Manter fornecedores, fábricas e catálogo;
- Atualizar NCM, custos e taxas;
- Anexar documentos e registrar notas da importação;
- Atualizar inventário e grupos de produtos;
- Gerar etiquetas logísticas;
- Manter grupos e gastos de ADS;
- Definir metas e registrar acompanhamento;
- Montar o planejamento S&OP;
- Atender e atualizar chamado de assistência técnica;
- Administrar pessoas, equipes e coberturas;
- Consultar auditoria;
- Executar análise da IA.

## Ordem de implementação

1. Manter a regra fixa de **Tarefas → Ver** e o controle de
   **Tarefas → Criar/Editar**.
2. Separar no frontend as linhas de tarefas, calendário, etiquetas e boards.
3. Integrar primeiro os módulos usados no dia a dia: financeiro, compras,
   operação/inventário e ADS.
4. Integrar ações de risco diferente (`Confirmar`, `Aplicar`, `Excluir`,
   `Exportar`) somente quando a regra de negócio estiver validada.
5. Integrar IA como `Executar análise`, sempre sem alteração automática.

Até cada item ser ligado ao resolvedor no backend, ele deve permanecer marcado
como “em integração” e não ser apresentado como uma permissão já efetiva.
