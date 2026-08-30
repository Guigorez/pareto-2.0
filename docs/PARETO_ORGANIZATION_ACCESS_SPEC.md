# Pareto — Organização, responsabilidades e acessos

Status: fundação v0.1

## Objetivo

Permitir que o Pareto modele a forma real de trabalho da empresa: poucas
pessoas podem participar de várias equipes e uma mesma responsabilidade pode
ser dividida entre pessoas diferentes durante férias, afastamentos ou picos de
demanda.

O módulo será exibido no frontend em `Configurações → Organização e Acessos`,
mas o backend será a única fonte de verdade. Kanban, To Do, IA, widget e outros
módulos consultarão o mesmo resolvedor de autorização.

## Vocabulário canônico

### Pessoa

Identidade gerenciada pelo Better Auth. Toda ação operacional deve ser
atribuída a uma pessoa real; contas compartilhadas não devem aprovar,
concluir ou alterar tarefas.

### Equipe

Área de contexto e visibilidade. A participação em uma equipe não concede
automaticamente todas as ações daquela área.

### Função profissional

Descrição organizacional do que a pessoa normalmente faz, por exemplo
`Gerência`, `Procurement`, `Financeiro` ou `TI`. A função ajuda a IA e os
relatórios, mas não deve ser usada sozinha como autorização.

### Papel empresarial

Conjunto reutilizável de capacidades aplicável no escopo da empresa, como
`CEO`, `Gerência` ou `Administrador do sistema`.

### Responsabilidade operacional

Unidade redistribuível de trabalho, como `aprovar compras`, `acompanhar
fornecedor`, `gerar etiquetas` ou `aprovar lançamentos financeiros`. Uma
pessoa pode receber várias responsabilidades e uma responsabilidade pode ser
atribuída a mais de uma pessoa.

### Capacidade

Ação técnica específica, com escopo explícito. Exemplos:

```text
tasks.create
tasks.edit
inventory.update
procurement.manage_supplier
```

Responsabilidades e papéis agrupam capacidades; o frontend nunca decide uma
capacidade por conta própria.

### Cobertura temporária

Camada com início e fim que distribui responsabilidades de uma pessoa ausente
entre uma ou mais pessoas. A cobertura pode compartilhar, substituir ou apenas
conceder acesso de consulta. Ela expira automaticamente e não altera a
configuração permanente da pessoa ausente.

## Modelo de decisão

O acesso efetivo é calculado no backend a partir de:

```text
papéis empresariais
+ papel na equipe
+ responsabilidades ativas
+ coberturas temporárias
+ escopo do recurso
+ regras de segurança
```

O sistema deve negar por padrão e registrar a origem de cada capacidade. A
primeira versão evita concessões individuais soltas; quando uma exceção for
inevitável, ela deverá ter justificativa, autor e auditoria.

## Escopos

- `own`: somente recursos da própria pessoa;
- `team`: recursos da equipe relacionada;
- `company`: recursos da empresa, respeitando dados privados;
- `global`: administração técnica da instalação.

O escopo da tarefa continua independente do papel: tarefas privadas não se
tornam públicas apenas porque alguém possui função gerencial.

## Entidades da fundação

- `organization_functions`: funções profissionais descritivas;
- `access_capabilities`: catálogo de capacidades técnicas;
- `access_roles`: papéis empresariais compostos por capacidades;
- `access_role_capabilities`: composição dos papéis;
- `organization_team_memberships`: participação da pessoa em equipes;
- `user_function_assignments`: funções profissionais descritivas atribuídas a pessoas;
- `operational_responsibilities`: responsabilidades redistribuíveis;
- `responsibility_capabilities`: capacidades necessárias por responsabilidade;
- `user_access_role_assignments`: papéis atribuídos a pessoas;
- `user_responsibility_assignments`: responsabilidades atribuídas a pessoas;
- `coverage_plans`: períodos de ausência;
- `coverage_assignments`: distribuição da cobertura;
- `organization_audit_events`: histórico de concessões, alterações e revogações.

Os identificadores de usuário permanecem strings sem FK para a tabela `user`,
pois essa tabela é gerenciada pelo Better Auth.

## Primeiro cenário de aceitação

Uma cobertura de férias deve permitir dividir as responsabilidades de Caio
entre Guilherme, Carlos, Welington, Rodrigo, Camila e Andre, com períodos
definidos, permissões explícitas, prévia antes da confirmação, expiração
automática e histórico completo.

## Estado da integração e limites

O novo resolvedor já alimenta o Kanban, o To Do e o Modo Foco de forma
aditiva: ele pode ampliar uma decisão quando existe uma capacidade explícita,
enquanto as regras legadas continuam como fallback durante a migração. A
identidade de administrador legada também é reconhecida globalmente para
evitar bloqueio dos administradores existentes.

O inventário completo de ações, responsabilidades e papéis está em
[`PARETO_ACCESS_CAPABILITY_MAP.md`](./PARETO_ACCESS_CAPABILITY_MAP.md). Ele
separa ações já conectadas, ações existentes que ainda usam o RBAC legado e
rotinas internas que não devem ser atribuídas a funcionários.

Esta fundação ainda não reatribui tarefas automaticamente e não chama IA. A
próxima camada deve usar o mesmo contexto de acesso para sugestões, triagem e
explicações, sempre mantendo a decisão final no backend.

### Situação do catálogo de capacidades

O catálogo não é uma lista automática de todas as funções existentes no
Pareto. Ele é um contrato técnico em evolução. Uma capacidade só pode ser
atribuída quando há uma verificação correspondente no código do módulo.

Atualmente, as capacidades ativas são:

- `tasks.create`;
- `tasks.edit`.

A visualização de tarefas não privadas é uma regra fixa do produto: qualquer
pessoa autenticada da empresa pode ver o trabalho compartilhado, inclusive as
próprias tarefas. Tarefas `private`/`personal` continuam visíveis somente para
o proprietário. Por isso, `tasks.view_own`, `tasks.view_team` e
`tasks.view_company` permanecem no catálogo histórico, mas não aparecem para
atribuição e não são necessários para consultar tarefas.

As demais entradas do catálogo correspondem ao mapa funcional dos módulos de
vendas, marketing, operação, inventário, procurement, financeiro, TI,
administração, integrações e IA. Elas já estão catalogadas para evitar novo
desenho, mas continuam marcadas como não implementadas: não podem ser
atribuídas nem alteram o acesso enquanto cada verificação correspondente não
for ligada ao backend. Consulte o mapa funcional para a lista e a ordem de
integração.
