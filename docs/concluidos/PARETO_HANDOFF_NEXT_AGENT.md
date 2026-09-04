# Pareto — handoff completo para o próximo agente

**Data do handoff:** 31 de agosto de 2026  
**Repositório:** `https://github.com/Guigorez/pareto-2.0.git`  
**Branch:** `main`  
**Status:** fundação de autoridade e piloto de Tarefas implementados de forma aditiva; ainda em validação funcional e não pronto para produção.

**Atualização em 1º de setembro de 2026:** a navegação do frontend foi
reorganizada conforme a arquitetura da auditoria. O menu desktop, o menu mobile
e a paleta de comandos agora usam a mesma árvore canônica, com as seções
Trabalho, Comercial, Planejamento Integrado, Marketing, Operações & Logística,
Suprimentos & Importação, Financeiro e Administração. As URLs legadas foram
preservadas para não quebrar links salvos; a migração física de rotas ainda é
uma etapa posterior.

**Atualização em 2 de setembro de 2026:** a reconciliação automática de vendas
foi concluída no código. O sync recente agora busca também estados terminais,
normaliza descrições compostas de cancelamento, reembolso, devolução e estorno,
e a Home/métricas de estoque usam a mesma regra de exclusão. A publicação e a
primeira execução manual em produção continuam pendentes.

Este documento é o contexto operacional para continuar o trabalho em outro
chat. Ele registra as decisões do usuário, o que já foi implementado, o que é
apenas proposta e os pontos que não podem ser esquecidos.

---

## 1. Resumo executivo

O Pareto é um ERP interno para uma empresa pequena, com poucas pessoas e
várias equipes. A mesma pessoa pode atuar em mais de uma frente e, durante
férias ou afastamentos, uma responsabilidade pode ser dividida entre várias
pessoas. O problema central não é apenas cadastrar tarefas: é deixar claro
quem pode executar, revisar, aprovar, delegar e cobrir cada tipo de trabalho.

A direção de produto decidida pelo usuário é:

```text
Backend único
    ├── Frontend web principal
    └── Widget opcional para Windows/desktop
```

O widget nunca será outro sistema. Ele consumirá o mesmo backend, as mesmas
regras de acesso e, idealmente, os mesmos endpoints de contexto do frontend.

Kanban, To Do/Meu Dia, Calendário, Modo Foco e futuro widget são superfícies
diferentes dos mesmos dados de trabalho. Não criar bancos de tarefas paralelos.

O primeiro domínio escolhido para testar a nova autoridade foi Tarefas. Já
existem:

- Kanban com três visões: **Quadro**, **Tabela** e **Lista**;
- boards, colunas e etiquetas;
- distribuição para responsáveis e supervisor;
- revisão/aprovação separada do status Kanban;
- fila de supervisão;
- Meu Dia, sessões de foco, calendário e histórico;
- plano de foco com copiloto de IA;
- contexto determinístico de tarefa;
- associação opcional da tarefa a uma responsabilidade operacional;
- administração de Pessoas, Times, Funções, Responsabilidades e Coberturas.

O próximo agente deve entender que a base está funcional, mas o gate de
validação real ainda não foi concluído.

---

## 2. Contexto de produto e origem da ideia

O usuário viu uma referência de widget de produtividade com cronômetro,
tarefas sempre visíveis e visão de progresso. A conclusão foi que, em uma
empresa onde tudo é tratado como urgente, notificações sozinhas não resolvem:

- liderança muda prioridades constantemente;
- muitas notificações viram ruído;
- um elemento persistente e mais invasivo pode proteger o compromisso atual;
- o sistema deve mostrar o que está em foco, o que vem depois e o que está
  bloqueado.

Por isso, o Modo Foco não deve ficar restrito a um cronômetro. A intenção é
destacar o trabalho protegido, apresentar a próxima ação e mostrar o caminho
para concluir a atividade.

O usuário pediu investigação do repositório LifeOS, de Daniel Miessler, como
fonte de ideias para organizar contexto, prioridades, revisão e execução.
Nenhum código do LifeOS foi incorporado diretamente. A extração conceitual foi:

- contexto estruturado antes de chamar IA;
- foco em resultado e próxima ação, não em acumular tarefas;
- checklists e evidências verificáveis;
- histórico e decisões como dados estruturados;
- IA como copiloto que sugere, nunca como autoridade final.

O usuário cogitou usar Gemini Flash 3.7. O código possui cliente LLM unificado
que tenta `google/gemini-3.7-flash` via OpenRouter, com fallbacks, e
`gemini-2.5-flash` na API direta do Google. A disponibilidade real e o custo
devem ser verificados antes de tratar isso como contrato definitivo.

---

## 3. Contexto organizacional informado pelo usuário

| Pessoa | Contexto informado |
|---|---|
| Andre | Financeiro; supervisor |
| Bruno | CEO |
| Caio | Procurement e Financeiro; às vezes Operação, especialmente etiquetas/logística |
| Camila | Financeiro |
| Carlos | Procurement e TI |
| Diretoria | Gerência |
| Fernando | Gerência; observa tudo; atua em Operação e Vendas |
| Guilherme | Admin; Procurement e TI |
| Rodrigo Cunha e Dantas | Mesma função operacional de Caio |
| Welington | Operação, Marketing e Vendas |

Equipes/domínios citados ao longo do desenho:

- Marketing;
- Operação/Logística;
- Importação/Procurement;
- Financeiro;
- TI;
- Vendas/Comercial;
- Diretoria/Gerência como autoridade organizacional, não necessariamente como
  fluxo operacional separado.

Regra importante: há poucos funcionários, mas várias equipes. Não modelar o
produto como se cada pessoa pertencesse a uma única equipe ou como se cada
responsabilidade tivesse apenas um substituto. A ausência de uma pessoa deve
permitir distribuir uma responsabilidade entre várias pessoas, com modo de
compartilhar, substituir ou somente consultar.

`guilherme.andrade@animoshop.com.br` deve permanecer administrador de
contingência durante toda a migração.

---

## 4. Decisões de produto validadas

### 4.1 Cliente e backend

- O backend é a fonte única de verdade.
- Frontend web e widget são clientes opcionais.
- Uma ação validada no frontend precisa ser validada novamente no backend.
- O widget não pode ampliar permissões nem ter lógica de autorização própria.

### 4.2 Arquitetura de páginas

```text
Trabalho
  ├── Kanban
  ├── Meu Dia / To Do
  ├── Calendário
  ├── Histórico
  ├── Modo Foco
  └── Widget (cliente opcional)
```

O Kanban possui três visualizações dos mesmos dados:

- Quadro: fluxo e gargalos;
- Tabela: operação mais densa e edição rápida;
- Lista: execução e leitura simples.

O escopo **Geral** foi retirado do Kanban. O Kanban trabalha com equipes e
tarefas privadas; visões consolidadas podem ficar no Meu Dia e Calendário.

### 4.3 Visibilidade de tarefas

| Tipo | Visualização | Alteração |
|---|---|---|
| Tarefa geral/equipe compartilhada | Pessoas autenticadas da empresa | Conforme capacidade efetiva |
| Tarefa privada/pessoal | Somente o proprietário | Somente o proprietário |

Não criar permissões técnicas separadas para “visualizar minhas próprias
tarefas”. A pessoa deve sempre conseguir ver as próprias tarefas. Skeleton é
somente carregamento; não usar skeleton para esconder autorização.

### 4.4 Time, função e responsabilidade

```text
Time: onde o trabalho acontece
Responsabilidade: qual unidade de trabalho precisa ser executada
Função/autoridade: qual nível de poder a pessoa tem naquele time
Pessoa: quem recebe a atribuição ou cobertura
```

Exemplo de negócio:

```text
Time: Financeiro
Responsabilidade: Lançar movimentação financeira
  Ver: sim
  Criar/Editar: sim

Responsabilidade: Adicionar planilha de ADS
  Ver: sim
  Criar/Editar: conforme capacidade

Função/autoridade: Supervisão
  Pode delegar, revisar, aprovar, pedir ajuste e acompanhar a execução
```

Distinção que deve ser preservada:

- **Função profissional:** descrição do que a pessoa normalmente faz; ajuda
  em organização, relatórios e IA. Não deve, sozinha, liberar acesso.
- **Responsabilidade operacional:** unidade pequena de trabalho que pode ser
  atribuída, compartilhada, coberta e ligada a uma tarefa. Agrupa capacidades.
- **Papel empresarial:** pacote reutilizável de capacidades. Foi considerado
  confuso para a experiência do usuário e foi escondido da nova interface.
  `AccessRole` continua como ponte técnica enquanto existirem legados.
- **Autoridade no time:** hoje representada por `authority_level` em
  `organization_team_memberships`, com execução, supervisão, gerência ou
  diretoria. Supervisão/gerência/diretoria geram `tasks.assign` e
  `tasks.approve` naquele time.

Na interface, preferir frases simples:

```text
Tarefas — Ver | Criar/Editar
Lançamentos — Ver | Criar/Editar | Aprovar
```

Não mostrar slugs, identificadores técnicos, dropdowns de escopo confusos ou
descrições obrigatórias no fluxo principal.

---

## 5. Fundação de autoridade implementada

### 5.1 Entidades de organização

Os modelos estão em `backend/app/modules/organization/models.py`:

- `OrganizationFunction`: função profissional descritiva;
- `AccessCapability`: catálogo de ações técnicas;
- `AccessRole` e `AccessRoleCapability`: pacote legado/reutilizável;
- `OrganizationTeamMembership`: pessoa ligada a time, incluindo
  `authority_level` e janela de validade;
- `UserFunctionAssignment`: função atribuída à pessoa;
- `OperationalResponsibility`: unidade de trabalho, podendo ter time e função;
- `ResponsibilityCapability`: capacidades exigidas por responsabilidade;
- `UserResponsibilityAssignment`: responsabilidade atribuída à pessoa;
- `UserAccessRoleAssignment`: atribuição de papel legado;
- `CoveragePlan` e `CoverageAssignment`: coberturas temporárias;
- `organization_audit_events`: auditoria de mudanças.

### 5.2 Resolvedor efetivo

`backend/app/modules/organization/access_service.py` combina:

```text
papéis legados
+ responsabilidades ativas
+ coberturas ativas
+ autoridade no time
+ janelas de início/fim
+ escopo do recurso
```

`backend/app/core/capability_guard.py` expõe `require_capability` e
`require_capability_sync` para routers async e legados decidirem com o mesmo
modelo. O backend nega por padrão quando a capacidade não está concedida.

`backend/app/modules/organization/capabilities.py` mantém o catálogo explícito
e `IMPLEMENTED_CAPABILITY_KEYS`. Uma capacidade pode existir no catálogo sem
poder ser atribuída enquanto não houver verificação real no backend.

O bridge legado continua disponível somente para identidades explicitamente
listadas em `backend/app/core/superuser.py`. O middleware não transforma mais
`role_id=1` ou `user_companies.role="admin"` em superusuário; o e-mail de
contingência `guilherme.andrade@animoshop.com.br` permanece autorizado. Além
disso, o middleware deixou de projetar as permissões irrestritas do papel
legado `Administrador` para contas não explícitas, mantendo frontend e API
alinhados.

### 5.3 Interface de Administração

Componente principal:

`frontend/src/components/modules/config/OrganizationAccessSettings.tsx`

Abas principais:

- Pessoas;
- Funções;
- Responsabilidades;
- Coberturas.

`Papéis` foi retirado da experiência principal. `UsersAndTeamsSettings.tsx`
virou uma reexportação de compatibilidade para `OrganizationAccessSettings`.

A interface oculta slug, capability key e scope, mantendo-os somente no
contrato interno.

---

## 6. Implementação de Tarefas

### 6.1 Arquivos principais do backend

- `backend/app/modules/tasks/models.py` — `Task`, `TaskBoard`, `BoardColumn`,
  `TaskTag`, `TaskAssignee`, `CalendarEvent`;
- `backend/app/modules/tasks/schemas.py` — contratos de tarefa, board,
  coluna, etiqueta, usuário e responsabilidade;
- `backend/app/modules/tasks/service.py` — CRUD, visibilidade, atribuição,
  aprovação e responsabilidade;
- `backend/app/modules/tasks/router.py` — tarefas, boards, colunas,
  etiquetas, supervisores, responsáveis e fila de supervisão;
- `backend/app/modules/tasks/focus_models.py` — plano diário, sessão, atividade
  e plano de execução;
- `backend/app/modules/tasks/focus_service.py` — Meu Dia, foco, calendário,
  bloqueios, histórico e contexto;
- `backend/app/modules/tasks/focus_router.py` — endpoints de foco, calendário,
  contexto e plano;
- `backend/app/modules/tasks/focus_copilot.py` — sugestão de plano pela IA.

### 6.2 Rotas relevantes

```text
GET/POST        /api/v1/tasks/boards
GET/POST/PUT/DEL /api/v1/tasks/tasks...
POST            /api/v1/tasks/tasks/{task_id}/review
POST            /api/v1/tasks/tasks/{task_id}/approval
GET             /api/v1/tasks/supervisors?team_id=...
GET             /api/v1/tasks/assignees?team_id=...
GET             /api/v1/tasks/responsibilities?team_id=...
GET/POST        /api/v1/tasks/tags
GET             /api/v1/tasks/supervision-queue
GET/POST/PUT/DEL /api/v1/tasks/events...
GET/POST/PUT/DEL /api/v1/tasks/columns...

GET/PUT         /api/v1/tasks/{task_id}/focus-plan
POST            /api/v1/tasks/{task_id}/focus-plan/suggest
GET             /api/v1/tasks/{task_id}/context
GET             /api/v1/tasks/my-day
POST/PUT/PATCH  /api/v1/tasks/my-day/items...
POST            /api/v1/tasks/focus/start
POST            /api/v1/tasks/focus/pause
POST            /api/v1/tasks/focus/switch
POST            /api/v1/tasks/focus/complete
POST            /api/v1/tasks/{task_id}/block
POST            /api/v1/tasks/{task_id}/unblock
GET             /api/v1/tasks/{task_id}/activity
GET             /api/v1/tasks/activity
GET             /api/v1/tasks/calendar
```

### 6.3 Supervisão e distribuição

Já implementado:

- endpoints próprios para supervisores e responsáveis elegíveis;
- filtragem por time;
- seleção de uma ou várias pessoas no editor;
- supervisor com role `supervisor`;
- validação final no backend;
- histórico/auditoria de alteração de responsáveis;
- autoridade no time gerando capacidade de atribuir e aprovar;
- fila de supervisão com itens acionáveis.

A tabela `TaskAssignee` existe como modelo normalizado, mas o campo JSON
`Task.assignees` continua como projeção de compatibilidade. A migração para
consultas complexas de carga/cobertura ainda não terminou.

### 6.4 Aprovação

O estado de aprovação é separado do status Kanban:

```text
not_required → pending → approved
                    ├── changes_requested
                    └── reopened
```

O Kanban representa andamento. A aprovação representa decisão de supervisão.
O histórico persiste autor, data e motivo.

### 6.5 Responsabilidade na tarefa — último lote

Migration:

`backend/alembic/versions/20260831180000_add_task_responsibility.py`

Adiciona `tasks.responsibility_id` como FK opcional para
`operational_responsibilities.id`, com índice e downgrade reversível.

Backend:

- `TaskCreate` e `TaskUpdate` aceitam `responsibility_id`;
- `GET /tasks/responsibilities` retorna responsabilidades ativas da empresa;
- sem `team_id`, retorna todas as ativas;
- com `team_id`, retorna gerais e específicas daquele time;
- salvar valida empresa, atividade e compatibilidade com o time;
- trocar responsabilidade gera `task_responsibility_changed`;
- `task_to_response` devolve `responsibility_id`;
- enviar `null` remove corretamente a associação.

Frontend:

- `fetchTaskResponsibilities` e `useTaskResponsibilities` foram criados;
- editor mostra “Responsabilidade (Opcional)”;
- mudar o time limpa a responsabilidade anterior;
- pessoas sem poder de edição veem o campo desabilitado;
- Quadro, Tabela e Lista exibem o nome de forma compacta;
- nomes são resolvidos em `work-config.ts` usando consulta em cache.

Contexto:

- `GET /tasks/{task_id}/context` devolve responsabilidade com id, nome,
  descrição, time e função;
- responsabilidade ausente aparece em `missing_context`;
- esse pacote é a base comum para Meu Dia, widget e IA.

---

## 7. Modo Foco, contexto e IA atuais

O Modo Foco tem:

- plano diário por pessoa/data;
- até três compromissos em destaque;
- iniciar, pausar, trocar e concluir foco;
- bloqueio/desbloqueio;
- plano de execução com objetivo, próxima ação, critérios e evidências;
- histórico de atividade;
- calendário unificado;
- barra de foco global.

O contexto determinístico de tarefa já compõe, de forma autorizada:

```text
título e descrição
status e prioridade
prazo
time
responsabilidade
responsáveis e supervisor
subtarefas
plano de foco
riscos derivados
campos ausentes
ações permitidas
atividade recente
```

O pacote agora também consulta checklist normalizado e dependências
persistidas. Critérios obrigatórios pendentes e predecessoras que ainda não
estão concluídas aparecem como risco/missing context e bloqueiam a conclusão
determinística da tarefa.

O endpoint é deliberadamente determinístico: não inventa dependências que não
estão persistidas. Checklist e dependências são compartilhados por Quadro,
Meu Dia, Calendário, widget e IA através desse mesmo contrato.

O copiloto em `focus_copilot.py`:

- pede somente uma sugestão de plano;
- exige JSON;
- limita objetivo, próxima ação, critérios e riscos;
- não aceita evidências inventadas;
- não salva automaticamente;
- exige revisão humana antes de persistir;
- não decide acesso, delegação ou aprovação.

O copiloto consome o pacote integral de `GET /tasks/{task_id}/context`,
incluindo responsabilidade, equipe, supervisão, bloqueios, checklist,
dependências, histórico e ações permitidas. Continua sem autoridade para
salvar, aprovar, excluir ou delegar.

O cliente LLM está em:

`backend/app/modules/guilhermina/core/llm_client.py`

Ordem atual:

1. OpenRouter: `google/gemini-3.7-flash`;
2. OpenRouter: `google/gemini-2.5-flash`;
3. OpenRouter: `openai/gpt-4o-mini`;
4. API direta Google: `gemini-2.5-flash`.

Chaves esperadas: `OPENROUTER_API_KEY` e/ou `GEMINI_API_KEY`. Sem chave, a
rota responde indisponibilidade; isso é esperado e não deve quebrar o editor.

---

## 8. Proteção dos outros domínios

O rollout de autoridade foi feito de forma aditiva. Não assumir que todo o
Pareto já usa somente o novo modelo.

Já receberam guards ou integração inicial, entre outros:

- tarefas, boards, colunas, etiquetas e calendário;
- aprovação e distribuição de tarefas;
- financeiro: lançamentos, categorias, DRE, anexos, boleto, marketplaces e
  LisaLog;
- compras/importação: NCM/custos, pedidos/itens, operações, documentos,
  notas, fábricas, catálogo, simulação, etiquetas e sincronização com S&OP;
- inventário: movimentos, perfis, visibilidade, grupos, sincronização e RMA;
- marketing: grupos ADS, gastos, CSV, reprocessamento e perfil de segurança;
- vendas/planejamento: sincronização, metas, acompanhamento, S&OP, alvos e
  exportação de compras;
- ações de IA de análise com `ai.execute_analysis`.

Ainda há endpoints e telas em RBAC legado. O mapa funcional completo está em:

- `docs/PARETO_ACCESS_CAPABILITY_MAP.md`;
- `docs/PARETO_OPERATION_AND_AUTHORITY_AUDIT.md`.

Nunca marcar uma capacidade como pronta só porque ela existe no catálogo.
`IMPLEMENTED_CAPABILITY_KEYS` deve acompanhar uma verificação efetiva no
backend.

---

## 9. Histórico de commits relevantes

Na branch `main`, antes do commit deste handoff, estavam estes commits:

| Commit | Resultado |
|---|---|
| `a8b0093` | Fundação do resolvedor de autoridade, migrations iniciais, guards e arquitetura de navegação |
| `d167279` | Proteção de mutações operacionais por capacidade |
| `f55e061` | Proteção de sincronizações de marketing e vendas |
| `eb9a3f5` | Proteção de planejamento de vendas e ações de IA |
| `0fdc5e4` | Contexto determinístico de tarefas e primeiro corte do copiloto |
| `c49a81f` | Simplificação da administração; Papel escondido da nova experiência |
| `c4f8fc5` | Distribuição de tarefas para várias pessoas e supervisor |
| `67db633` | Associação de tarefas a responsabilidades operacionais; migration `20260831180000` |
| `54660d9` | Exibição da responsabilidade nas visões Quadro, Tabela e Lista |

O commit deste documento será o próximo commit após `54660d9`.

---

## 10. Validações executadas

Comandos que passaram no computador deste handoff:

```text
frontend: npm run api:types
frontend: npm run typecheck
frontend: npx eslint <arquivos alterados>
backend: uv run pytest -q (56 passed)
backend: uv run ruff check app scripts tests
backend: uv run python scripts/generate_openapi.py --check
backend: uv run python scripts/check_routes.py (326 assinaturas)
node: JSON.parse(openapi.json)
```

O primeiro corte do fluxo determinístico foi validado com a suíte completa,
incluindo versionamento, arquivamento/restauração, aprovação, checklist,
dependências, templates e bootstrap de migrations. O lint global do frontend
continua com falhas preexistentes em telas SOP/sandbox não relacionadas; os
arquivos alterados neste lote passam no ESLint direcionado.

Não foi feita validação visual automatizada com usuário real neste último
lote. A validação manual recomendada está na seção seguinte.

---

## 11. O que ainda falta — ordem recomendada

### 11.1 Imediato: publicação e banco

1. Confirmar que os commits deste handoff estão em `origin/main`.
2. Aplicar migrations em ambiente de teste, incluindo:
   - `20260831120000_add_team_authority_level.py`;
   - `20260831150000_add_task_approval_workflow.py`;
   - `20260831180000_add_task_responsibility.py`.
   - `20260831200000_add_task_lifecycle_contract.py`;
   - `20260831210000_add_task_approval_records.py`;
   - `20260831220000_add_task_deterministic_workflow.py`;
   - `20260831230000_add_task_checklist_templates.py`.
3. Verificar rollback da última migration.
4. Confirmar que Guilherme continua administrador.

### 11.2 Gate da Fase 3: teste real de Tarefas

Executar com contas reais e registrar evidências:

1. Pessoa de execução cria ou recebe uma tarefa.
2. Supervisor do time redistribui para uma ou mais pessoas.
3. Supervisor altera prioridade/prazo conforme o poder recebido.
4. Execução conclui e envia para revisão.
5. Supervisão solicita ajuste com motivo.
6. Execução corrige e reenvia.
7. Supervisão aprova.
8. Histórico mostra autor, data, motivo e responsáveis em todas as etapas.
9. Pessoa sem poder tenta aprovar e recebe `403`.
10. Tarefa privada de outra pessoa responde como inexistente (`404`).

Validação visual adicional:

- criar tarefa com time e responsabilidade;
- trocar o time e confirmar que a responsabilidade é limpa/filtrada;
- reabrir e verificar o nome no Quadro, Tabela e Lista;
- limpar para “Sem responsabilidade” e salvar;
- abrir como somente leitura e verificar controles desabilitados;
- abrir Meu Dia/Modo Foco e confirmar o campo no contexto.

### 11.3 Fechamento da Fase 4: domínios

Os guards iniciais existem, mas falta:

- teste com usuários reais de cada domínio;
- confirmar estados de consulta, bloqueado, `403`, `404`, `409` e `423`;
- testar auditoria e rollback;
- terminar endpoints ainda em RBAC legado;
- revisar se nenhuma ação crítica aparece como disponível apenas por estar no
  catálogo;
- remover permissões legadas por domínio somente depois da migração.

### 11.4 Fase 5: engenharia determinística antes de IA

Construir, persistir e testar:

- templates de checklist por responsabilidade;
- caminhos de conclusão por tipo de trabalho;
- dependências entre tarefas;
- detecção de responsável ausente;
- alertas de bloqueio e prazo;
- fila de supervisão por risco e carga;
- sugestão de redistribuição baseada em capacidade, cobertura e carga;
- resumo de histórico por eventos estruturados;
- regra contra autoaprovação;
- explicação “por que posso/não posso fazer isso?”.

Checklist normalizado, dependências, detecção de bloqueio, gate de conclusão e
templates por responsabilidade já têm o primeiro corte persistido e testado.
Ao criar uma tarefa, o template ativo é copiado como instância independente;
alterações posteriores no template não reescrevem tarefas existentes. A
próxima fatia é validar o fluxo com contas reais e fechar a fila de supervisão,
alertas de prazo e redistribuição baseada em carga.

Prioridade prática: primeiro resolver isso com regras e dados do Pareto; só
depois pedir à IA para explicar, resumir ou sugerir.

### 11.5 Fase 5: contexto de IA

Refatorar `focus_copilot.py` para usar o mesmo pacote autorizado de contexto
do endpoint determinístico. O payload mínimo deve conter:

```text
objetivo
resultado esperado
responsabilidade
time
responsável e supervisor
prazo e prioridade
status e bloqueios
checklist
dependências persistidas
decisões anteriores
próximas ações permitidas
referências do módulo
```

A IA deve sugerir objetivo, próxima ação, checklist e riscos, indicar
incerteza, respeitar limites, nunca aprovar/excluir/delegar sozinha e registrar
modelo/provedor, versão do contexto e autoria da aplicação da sugestão.

### 11.6 Fase 6: widget

O widget só deve ser fechado depois do gate da Fase 5. Escopo inicial:

- tarefa em foco;
- até três compromissos do Meu Dia;
- iniciar, pausar, trocar e concluir foco;
- prazo e bloqueio;
- próxima ação permitida;
- abrir o recurso no Pareto;
- indicador discreto de tarefa devolvida ou aguardando revisão.

O cliente Windows deve reutilizar endpoints existentes, contexto, foco e
autenticação, sem duplicar o resolvedor de acesso.

---

## 12. Dívida técnica e pontos de atenção

1. **Status de tarefa:** comentários do modelo ainda mencionam `todo`, mas o
   frontend usa `backlog`, `todo`, `in_progress`, `review` e `done`; `blocked`
   é mapeado visualmente. Normalizar o contrato antes de implementar regras
   avançadas.
2. **Board de equipe:** o plano diz que boards devem ter time responsável,
   mas `TaskBoard` ainda não possui `team_id`. Decidir e migrar antes de usar
   board como escopo de autoridade.
3. **Colunas:** `BoardColumn` não possui `board_id` explícito no modelo atual;
   verificar se colunas são globais por empresa ou se devem pertencer a um
   board.
4. **Assignees:** `Task.assignees` é JSON legado; `TaskAssignee` existe, mas
   consultas de carga, cobertura e relatórios ainda precisam ser normalizadas.
5. **Nome da responsabilidade:** a tarefa armazena `responsibility_id`; as
   visões carregam os nomes em consulta separada. Decidir no futuro se o
   endpoint de tarefas deve devolver um objeto-responsabilidade já resolvido,
   evitando ausência visual quando o catálogo estiver indisponível.
6. **Copiloto duplicado:** a IA ainda não reutiliza integralmente o endpoint de
   contexto. Corrigir antes de ampliar prompts.
7. **Capacidades de visualização:** a regra fixa de tarefas compartilhadas foi
   decidida pelo usuário. Não reintroduzir `tasks.view_own`, `tasks.view_team`
   e `tasks.view_company` como campos obrigatórios na interface.
8. **Escopo técnico:** `own`, `team`, `company` e `global` continuam no
   backend, mas não devem reaparecer como dropdown confuso para usuários.
9. **Admin de contingência:** não remover a compatibilidade administrativa de
   Guilherme durante o rollout.
10. **Privacidade:** tarefa privada de outra pessoa deve parecer inexistente;
    não exibir título, projeto, responsabilidade ou anexos em erro de acesso.
11. **Widget:** não iniciar como aplicativo separado com regras próprias. Ele
    é uma superfície opcional sobre o mesmo backend.

---

## 13. Arquivos e comandos úteis

Arquivos de decisão/documentação:

- `docs/PARETO_HANDOFF_NEXT_AGENT.md` — este handoff;
- `docs/PARETO_AUTHORITY_IMPLEMENTATION_PLAN.md` — plano por fases;
- `docs/PARETO_OPERATION_AND_AUTHORITY_AUDIT.md` — auditoria de páginas e
  operações;
- `docs/PARETO_ACCESS_CAPABILITY_MAP.md` — mapa de ações, responsabilidades e
  capacidades;
- `docs/PARETO_FOCUS_SPEC.md` — especificação do Meu Dia, foco e calendário;
- `docs/PARETO_ORGANIZATION_ACCESS_SPEC.md` — vocabulário e autoridade.

Frontend de Trabalho:

- `frontend/src/features/work-management/work-management-workspace.tsx`;
- `frontend/src/features/work-management/kanban-board.tsx`;
- `frontend/src/features/work-management/work-item-card.tsx`;
- `frontend/src/features/work-management/work-table.tsx`;
- `frontend/src/features/work-management/work-list.tsx`;
- `frontend/src/features/work-management/work-item-editor.tsx`;
- `frontend/src/features/work-management/my-day-workspace.tsx`;
- `frontend/src/features/work-management/calendar-workspace.tsx`;
- `frontend/src/features/work-management/focus-plan-editor.tsx`;
- `frontend/src/features/work-management/widget-workspace.tsx`;
- `frontend/src/features/work-management/use-work-items.ts`;
- `frontend/src/features/work-management/use-my-day.ts`.

Backend de Trabalho/Autoridade:

- `backend/app/modules/tasks/service.py`;
- `backend/app/modules/tasks/router.py`;
- `backend/app/modules/tasks/focus_service.py`;
- `backend/app/modules/tasks/focus_copilot.py`;
- `backend/app/modules/tasks/focus_router.py`;
- `backend/app/modules/organization/models.py`;
- `backend/app/modules/organization/access_service.py`;
- `backend/app/modules/organization/capabilities.py`;
- `backend/app/core/capability_guard.py`;
- `backend/app/core/dependencies.py`;
- `backend/app/core/auth_middleware.py`.

Contrato e banco:

- `openapi.json`;
- `frontend/src/generated/api-schema.d.ts`;
- `backend/alembic/versions/20260831120000_add_team_authority_level.py`;
- `backend/alembic/versions/20260831150000_add_task_approval_workflow.py`;
- `backend/alembic/versions/20260831180000_add_task_responsibility.py`.

Comandos de validação:

```powershell
Set-Location frontend
npm run api:types
npm run typecheck
npx eslint src/features/work-management

Set-Location ..
.\\backend\\.venv\\Scripts\\ruff.exe check backend/app/modules/tasks backend/app/modules/organization backend/app/core/capability_guard.py
node -e "JSON.parse(require('fs').readFileSync('openapi.json','utf8')); console.log('openapi json ok')"
git diff --check
```

---

## 14. Regra de continuidade

Não reiniciar o projeto nem recriar a página antiga de tarefas. O Kanban/To Do
atual é a base nova e deve continuar modular.

Antes de adicionar mais IA, responder sempre:

1. Existe uma regra determinística que resolve isso?
2. O dado necessário está persistido e auditável?
3. A ação está protegida no backend?
4. O frontend mostra exatamente a decisão do backend?
5. O widget poderá reutilizar o mesmo contrato?

Quando uma decisão ainda não foi validada pelo usuário, documentar como
proposta, sem tratá-la como regra consolidada.

---

## 15. Central Técnica — saúde e desempenho

Em 1º de setembro de 2026 foi criada a primeira versão da Central Técnica em
`/technical`. A tela tem shell próprio, não monta a navegação operacional do ERP
e reutiliza temporariamente a permissão `Sistema / Auditoria`. Ela mede o health
real da API e faz verificações HTTP sintéticas, leves e concorrentes em lotes de
quatro sobre as páginas da navegação canônica. Os sparklines, p50, p95 e taxas
de falha contêm apenas amostras reais da sessão atual.

Não existem métricas demonstrativas apresentadas como produção. RUM, Core Web
Vitals, erros JavaScript por página, traces correlacionados e histórico
persistente continuam pendentes. Tokens do Sentry permanecem fora do frontend.
O contrato completo, limites atuais, segurança e próximas etapas estão em
`docs/PARETO_TECHNICAL_CONSOLE.md`.

Também foi adicionada a primeira fonte de observabilidade do servidor. O
middleware de tempo em `backend/app/main.py` alimenta o coletor process-local
em `backend/app/modules/observability/metrics.py`. Ele mantém no máximo 15
minutos, 60 amostras por rota e 200 chaves, normaliza rotas dinâmicas e filtra
os resultados por `company_id`. O endpoint somente leitura
`/api/v1/observability/overview` e a tela usam a permissão própria
`Sistema / Observabilidade`. Durante a migração, `Sistema / Auditoria` é aceito
como alias temporário para não quebrar o acesso existente; deve ser removido
depois que os perfis forem atribuídos explicitamente.

A Central Técnica consulta esse endpoint e exibe a tabela “Servidor — rotas
agregadas” com amostras retidas, p50, p95, 4xx, 5xx e último status. Como a
coleta é volátil e por processo, múltiplos workers/instâncias ainda não formam
uma visão global, os contadores não representam o volume exato e um restart
perde a janela. Não tratar esses agregados como auditoria, Sentry ou histórico
definitivo; a próxima evolução é persistir séries agregadas em uma
infraestrutura apropriada e criar a permissão própria.

---

## 16. Reconciliação automática de vendas

Em 2 de setembro de 2026, a detecção de vendas fantasmas deixou de depender do
menu do `dev.py`. A lógica já existente foi fortalecida em
`backend/app/core/sync_engine.py`: toda sincronização recente passa a incluir e
normalizar cancelamentos, reembolsos, devoluções e estornos. O intervalo de
`daily_summary` agora é apagado e reconstruído antes do upsert, eliminando o
caso em que um dia totalmente cancelado mantinha faturamento antigo.

O workflow `.github/workflows/erp_sync.yml` foi alterado de reconciliação
quinzenal para diária às 02:00 BRT, além dos syncs normais. O dispatch manual
possui os modos `reconcile`, `delta` e `full`. Para o futuro console técnico
isolado, o endpoint protegido
`POST /api/v1/sync/reconcile-recent?lookback_days=60` permite uma varredura da
empresa ativa, exige `sales.sync` e registra auditoria.

O contrato e os limites estão em `docs/PARETO_SALES_RECONCILIATION.md`. A
validação final desta etapa passou com 13 testes direcionados, além de Ruff,
compilação Python, TypeScript, OpenAPI e YAML do workflow. Não houve alteração
de schema, portanto não existe Alembic pendente.

### Checklist de handoff da reconciliação

- [x] lógica de reconciliação no backend;
- [x] filtros canônicos nos dashboards e métricas de estoque;
- [x] workflow diário e disparo manual;
- [x] documentação, auditoria e testes;
- [ ] merge da branch atual;
- [ ] deploy do backend/workflow;
- [ ] primeira execução `reconcile` em produção;
- [ ] conferir logs e volume corrigido após a execução;
- [ ] criar `sync_runs` e lock distribuído em uma fase posterior, antes de
  exibir histórico persistente no console técnico.

---

## 17. Configuração de pessoas/equipes — sessão de 2 de setembro de 2026

Esta seção registra o estado exato da última tentativa de parametrização de
acessos. O usuário confirmou que prefere a execução automatizada pela API, sem
cliques, e autorizou a aplicação da matriz operacional. A conta correta do
Caio é **Caio Nunes — caio.nunes@animoshop.com.br**. A conta antiga
`caionunesf40@gmail.com` aparece como `Usuário` e não deve receber vínculos.

### 17.1 O que já foi feito

- A interface de `OrganizationAccessSettings` recebeu uma prévia de matriz
  operacional, com correspondência de pessoas, equipes, autoridade e
  responsabilidades.
- Foi adicionado o botão **Criar equipes padrão** para não exigir terminal.
- Foram criadas seis equipes na tabela legada `teams` (IDs observados no
  ambiente: 1 a 6): Financeiro, Procurement e Importação, Operações e
  Logística, Marketing, Vendas e TI.
- Foi corrigida a correspondência de Caio para preferir o e-mail exato de
  `Caio Nunes`, evitando a conta antiga `Usuário`.
- O frontend passou em `npm run typecheck`. O lint direcionado foi iniciado,
  mas a execução foi interrompida junto com o servidor de desenvolvimento;
  executar novamente após o restart.

Em 2 de setembro de 2026, o backend local foi reiniciado com o runtime
empacotado do workspace e confirmou `GET /health` e `GET /api/v1/health` com
HTTP 200. O banco Neon respondeu em `20260902170000 (head)`. A consulta de
`/teams/mine` confirmou que as seis equipes já possuem projeção em
`team_companies`; não foi necessário recriar nenhuma equipe.

### 17.2 Correção importante confirmada em produção local

O endpoint legado `POST /api/v1/teams/` originalmente criava uma equipe em
`teams`, mas não criava a projeção `team_companies`. A correção em
`backend/app/modules/auth/router_teams.py` agora exige o contexto da empresa,
associa equipes novas e repara equipes existentes de forma idempotente.

Após o restart, `/teams/mine` retornou os seis IDs esperados para `novoon`,
confirmando que as associações já estavam presentes. Os IDs observados são:
`1` Financeiro, `2` Procurement e Importação, `3` Operações e Logística, `4`
Marketing, `5` Vendas e `6` TI.

### 17.3 Catálogo recomendado

Na empresa `novoon` existiam 13 responsabilidades legadas. O catálogo do
frontend contém 21 modelos baseados somente em capacidades implementadas. Os
9 modelos faltantes foram criados pela API em 2 de setembro:

```text
Executar tarefas
Operação de marketplaces
Revisão de marketplaces
Etiquetas logísticas
Operação de inventário
Administração de inventário
Assistência e RMA
Análises assistidas por IA
Gerência operacional geral
```

Os novos IDs são `107` Executar tarefas, `108` Operação de marketplaces, `109`
Revisão de marketplaces, `110` Etiquetas logísticas, `111` Operação de
inventário, `112` Administração de inventário, `113` Assistência e RMA, `114`
Análises assistidas por IA e `115` Gerência operacional geral. Todos usam
`default_scope: "company"`, `team_id: null` e somente capacidades com
`implemented: true`.

### 17.4 Matriz aprovada pelo usuário

Os vínculos novos abaixo foram aplicados por API como atribuições permanentes,
aditivas e idempotentes. As rotas de organização registraram auditoria e a
atribuição de responsabilidade não duplica registros ativos.

| Pessoa | Equipes/autoridade | Responsabilidades |
|---|---|---|
| André Jorge | Financeiro — Supervisão | Revisão de marketplaces |
| Bruno Pena | Nenhuma equipe | Nenhuma; somente leitura |
| Camila Oliveira | Financeiro — Execução | Executar tarefas; Operação financeira; Gestão de DRE; Operação de marketplaces; Gestão LisaLog |
| Caio Nunes | Financeiro — Execução; Procurement e Importação — Execução; Operações e Logística — Execução | Executar tarefas; Operação financeira; Gestão de DRE; Operação de marketplaces; Gestão LisaLog; Operações de importação; Cadastros de importação; Simulação de importação; Etiquetas logísticas; Operação de inventário |
| Carlos Rolong | Todas as seis equipes — Gerência | Gerência operacional geral |
| Fernando Nery | Todas as seis equipes — Gerência | Gerência operacional geral |
| Guilherme | Procurement e Importação — Execução; TI — Supervisão | Executar tarefas; Operações de importação; Cadastros de importação; Simulação de importação; Etiquetas logísticas |
| Welington Feitosa | Operações e Logística — Execução; Marketing — Execução; Vendas — Execução | Executar tarefas; Etiquetas logísticas; Operação de inventário; Assistência e RMA; Operação de mídia ADS; Metas de vendas; Sincronização de vendas |

Carlos e Fernando foram definidos pelo usuário como o mesmo nível de gerência,
sem poderes administrativos. A interpretação operacional usada nesta tabela é
vinculá-los aos seis times com `management`, para que o backend conceda
autoridade em todos os contextos. Guilherme continua administrador de
contingência pelo e-mail `guilherme.andrade@animoshop.com.br`, mas não se deve
criar uma responsabilidade de admin para ele.

Não alterar as contas `Diretoria`, `Rodrigo Dantas`, `Rodrigo Cunha` e
`Usuário — caionunesf40@gmail.com`; foram identificadas pelo usuário como
contas indevidas/fora do escopo.

O estado persistido depois da aplicação é de 22 vínculos de equipe, 77
atribuições ativas de responsabilidade e 7 funções. Os 15 vínculos adicionados
foram: André/Revisão de marketplaces; Camila/Executar tarefas e Operação de
marketplaces; Caio/Executar tarefas, Operação de marketplaces, Etiquetas
logísticas e Operação de inventário; Carlos e Fernando/Gerência operacional
geral; Guilherme/Executar tarefas e Etiquetas logísticas; Welington/Executar
tarefas, Etiquetas logísticas, Operação de inventário e Assistência e RMA.

### 17.4.1 Bloqueio de autorização legado e resolução

A consulta de acesso revelou que as oito contas operacionais ainda possuíam
`user_companies.role = "admin"`; cinco também possuíam `user.role_id = 1`.
Consequentemente, a ponte de compatibilidade (`legacy_admin`) devolvia as 86
capacidades para Bruno, Camila e as demais contas, mesmo quando a matriz nova
não as concedia. Isso impedia considerar concluídos os critérios “Bruno somente
leitura”, “Caio sem delegação/aprovação” e “Welington sem poderes de
administração”.

Não remover esses valores no bootstrap às cegas: alguns endpoints de
configuração ainda usam `RequirePermission` e poderiam perder acesso antes da
migração. A primeira parte da transição foi aplicada no código: o bypass
irrestrito agora depende da lista explícita em `backend/app/core/superuser.py`;
`role_id=1`, o nome de um papel legado e `user_companies.role="admin"` não
concedem mais administração ao resolvedor novo. Guilherme continua sendo o
administrador de contingência. Após autorização explícita, a normalização
física foi executada em uma transação única: as sete contas não administrativas
foram alteradas para `role_id = NULL` quando aplicável e
`user_companies.role = "user"`, com sete eventos `legacy_access.normalized` na
auditoria. Bruno mantém o perfil legado `Visualização`.

### 17.4.2 Verificação da transição

Foram validados no ambiente local:

- a matriz efetiva sem o bridge legado para as contas da empresa `novoon`;
- Bruno sem capacidades de escrita, Caio com operações atribuídas e Carlos /
  Fernando com gerência operacional;
- Guilherme mantendo o bypass explícito;
- o papel legado `Visualização` (ID 8), com 26 recursos somente para leitura,
  atribuído a Bruno (`bruno.pena@animoshop.com.br`);
- 24 testes de autorização existentes, 6 testes de auditoria das rotas legadas
  e o teste de regressão da lista explícita de administradores.

Ainda falta um teste autenticado ponta a ponta com os tokens reais. O modo de
desenvolvimento sem token continua usando o usuário local fixo e, portanto, não
serve para validar diferenças entre pessoas.

### 17.4.3 Normalização física executada

O script `backend/scripts/normalize_legacy_access.py` foi criado para fazer a
limpeza de forma idempotente e auditada. Sem `--apply`, ele apenas lista as
alterações; com `--apply`, remove `role_id=1` das sete contas não
administradoras e troca o papel empresarial legado para `user`, preservando
Guilherme. A simulação foi executada e, após confirmação explícita, a aplicação
remota foi concluída com sucesso. Uma nova simulação retorna `0` alterações.

### 17.5 Sequência técnica sugerida (sem interface)

1. Confirmar `GET /api/v1/health` e a revisão Alembic antes de qualquer escrita.
2. Confirmar `/teams/mine` para os seis times de `novoon`.
3. Buscar `/organization/capabilities` e `/organization/responsibilities` e
   criar apenas modelos/capacidades ausentes e implementados.
4. Buscar `/members/` por e-mail exato, ignorando as quatro contas fora do
   escopo.
5. Aplicar vínculos de equipe e responsabilidades de forma idempotente.
6. Validar a ponte restrita em ambiente autenticado e migrar os guards legados
   restantes sem retirar o acesso de contingência de Guilherme.
7. Criar/atribuir o perfil de visualização de Bruno quando os endpoints de
   leitura estiverem cobertos por capacidades `*.view`.
8. Verificar `/organization/access/users/{user_id}` e testar na prática:
   Bruno somente leitura; Camila sem aprovação; Caio sem delegação/aprovação;
   André com revisão; Carlos/Fernando com gerência; Guilherme admin.
9. Recarregar o frontend e confirmar que a matriz deixa de mostrar pendências.

Não colocar credenciais do `.env` em scripts, commits ou documentação. Se for
necessário um script de bootstrap, fazê-lo chamar a API local com o contexto
`novoon`, registrar um resumo sem tokens e removê-lo ou mantê-lo como comando
administrativo idempotente documentado.

### 17.6 Estado no momento do encerramento

O commit funcional está publicado em `origin/main`. O banco está no head, as
seis equipes estão associadas, os nove modelos novos foram criados e os 15
vínculos faltantes da matriz foram aplicados. O backend e o frontend de
desenvolvimento estão ativos nesta máquina. A ponte de administrador foi
restrita no código a identidades explícitas, Bruno recebeu o perfil de
visualização e a normalização física dos papéis legados foi executada e
auditada. A parametrização ainda requer validação autenticada ponta a ponta e
revisão dos guards legados restantes.

## 18. Fechamento da primeira camada determinística (03/09/2026)

Além do estado descrito acima, a camada de tarefas recebeu os seguintes
reforços:

- `GET /api/v1/tasks/redistribution-suggestions` calcula sugestões de
  redistribuição sem alterar atribuições. A seleção é limitada à empresa,
  respeita a autoridade por equipe/tarefa, exclui tarefas pessoais, considera
  tarefas sem responsável ou atrasadas e ranqueia candidatos por carga ativa,
  atrasos e vencimentos nos próximos três dias.
- A fila de supervisão do Kanban consome essa projeção e mostra até dois
  candidatos como orientação. A atribuição continua sendo uma ação explícita
  no editor; não existe redistribuição automática.
- O copiloto do Modo Foco agora exige a capacidade explícita
  `tasks.focus_ai_suggest`, além de edição autorizada da tarefa. Cada chamada
  bem-sucedida gera apenas um evento `focus_copilot_suggested` com provedor,
  modelo, quantidade de critérios/riscos e versão do contexto. Prompt, texto
  da tarefa e resposta da IA não são persistidos como auditoria.
- A capacidade `tasks.focus_ai_suggest` foi marcada como implementada no
  catálogo; ela pode ser atribuída pela tela de responsabilidades/papéis.
- O Kanban mantém a visualização consolidada quando nenhum quadro está
  selecionado, incluindo tarefas legadas sem `board_id`; ao criar um quadro,
  o novo quadro continua sendo selecionado para o próximo trabalho.
- Todas as escritas de configuração (`/config`, lote e recálculo de impostos)
  agora exigem `config.manage` ou o superusuário explícito e geram auditoria
  sem valores sensíveis. O guard comum de quadros/etiquetas/calendário também
  reconhece somente o bypass explícito de superusuário.
- O OpenAPI e os tipos gerados do frontend foram regenerados. Validações finais:
  `118 passed`, `ruff` direcionado sem erros, `npm run typecheck` sem erros e
  `generate_openapi.py --check` aprovado. O build Next.js continua dependente
  de acesso de rede para baixar as fontes Geist; a falha observada foi apenas
  essa indisponibilidade externa.

### 18.1 Pendências reais antes de produção

1. Executar E2E autenticado com tokens reais de Guilherme, Bruno, André,
   Camila, Caio, Carlos, Fernando e Welington, conferindo 403/404/409/423 e
   os estados somente-leitura no navegador.
2. Atribuir `tasks.focus_ai_suggest` às responsabilidades/papéis desejados
   (por exemplo, somente pessoas que podem executar e revisar tarefas) e
   validar uma chamada com a chave do provedor configurada.
3. Revisar/migrar os últimos routers legados que ainda usam
   `RequirePermission`, especialmente quando uma página passar a depender da
   matriz operacional nova.
4. Fazer deploy/manual reconcile dos fluxos de auditoria, Guardian e vendas;
   esses passos dependem do ambiente cloud e não podem ser validados apenas
   pela suíte local.
5. Só depois dos testes acima construir o widget Windows consumindo as mesmas
   rotas e o mesmo contexto autorizado do frontend.

