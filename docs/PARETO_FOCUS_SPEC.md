# Pareto Focus — especificação de produto e arquitetura

Status: proposta v0.1 + primeiro corte técnico implementado  
Escopo: módulo web de tarefas, agenda e foco; base compartilhada com o futuro aplicativo desktop.  
Princípio: o backend é a única fonte de verdade; frontend e widget são superfícies opcionais do usuário.

## 1. Objetivo

O Pareto Focus deve responder continuamente a quatro perguntas:

1. O que exige minha atenção agora?
2. O que eu me comprometi a fazer depois?
3. O que está bloqueado e quem pode desbloquear?
4. Que compromisso será afetado quando surgir uma nova urgência?

O produto não deve premiar volume de tarefas nem atividade artificial. Ele deve tornar explícitos foco, capacidade, bloqueios, interrupções e mudanças de prioridade.

## 2. Modelo mental

Existem três **escopos de visibilidade** e uma **visão agregadora**:

- **Geral:** demanda transversal à empresa.
- **Equipe:** demanda pertencente a uma equipe específica.
- **Privado:** demanda visível somente ao proprietário.
- **Meu dia:** visão pessoal que agrega tarefas atribuídas ao usuário vindas dos três escopos.

`Meu dia` não é um quarto escopo. Ele é uma projeção pessoal.

Também existem três visualizações dos mesmos dados:

- **Kanban:** fluxo do trabalho e gargalos.
- **Lista:** execução rápida e ordenação.
- **Calendário:** capacidade, agenda e prazos.

Nenhuma visualização possui tarefas próprias. Alterar uma tarefa em uma delas deve refletir imediatamente nas outras.

## 3. Vocabulário canônico

### 3.1 Propriedade, atribuição e visibilidade

- **Proprietário da tarefa:** pessoa responsável pela integridade da demanda.
- **Equipe proprietária:** única equipe que responde pelo fluxo da tarefa.
- **Responsável:** pessoa que executa ou entrega a tarefa.
- **Participante:** pessoa que colabora sem assumir a entrega principal.
- **Solicitante:** pessoa que originou a demanda.
- **Escopo:** define quem pode descobrir e visualizar a tarefa.

Uma pessoa pode participar de várias equipes. Uma tarefa possui no máximo uma equipe proprietária. Trabalho entre equipes deve usar participantes, solicitante e dependências, não múltiplas equipes proprietárias.

### 3.2 Privado não é individual

Uma tarefa do Financeiro atribuída a uma pessoa aparece em `Meu dia`, mas continua visível no espaço do Financeiro. Uma tarefa privada pertence somente ao seu proprietário.

Uma liderança não cria tarefa privada para outra pessoa. Uma demanda atribuída por terceiros pertence ao escopo Geral ou Equipe.

## 4. Contrato de visibilidade e permissão

### 4.1 Regras por escopo

#### Geral

- Visível para membros ativos da empresa.
- Deve ter proprietário ou responsável explícito.
- Pode ter uma equipe coordenadora, mas não depende dela para ser visível.
- Criar, transferir ou excluir exige permissão organizacional específica.
- Ser geral nunca significa ser “de todos” ou “de ninguém”.

#### Equipe

- Exige uma equipe proprietária.
- Visível para membros da equipe, participantes explícitos e usuários com permissão organizacional de auditoria.
- Membros podem criar demandas para equipes das quais participam.
- Criar demanda para outra equipe é uma solicitação; a equipe de destino deve aceitar ou devolver.
- Responsáveis podem atualizar execução mesmo sem poder alterar propriedade, escopo ou responsáveis.

#### Privado

- Exige proprietário igual ao usuário autenticado.
- Visível e editável somente pelo proprietário.
- Não aceita responsáveis adicionais.
- Pode ser convertido explicitamente para Equipe ou Geral.
- Ao ser convertido, o histórico registra a alteração, mas conteúdo anterior marcado como privado não deve ser exposto automaticamente em comentários ou anexos.

### 4.2 Permissões por capacidade

As regras devem ser baseadas em capacidades, não em nomes fixos de cargo:

- `tasks.general.view`
- `tasks.general.manage`
- `tasks.team.view`
- `tasks.team.manage`
- `tasks.private.manage_own`
- `tasks.assign`
- `tasks.audit`
- `tasks.focus.use`

Os cargos atuais podem receber essas capacidades pelo RBAC existente.

### 4.3 Identidade confiável

O backend deve obter usuário, empresa, permissões e equipes a partir do token autenticado e das relações persistidas no banco.

Os endpoints novos não podem confiar em:

- `X-User-Id`
- `X-User-Role`
- `X-User-Teams`
- qualquer identidade ou permissão declarada pelo frontend ou widget

O cliente pode enviar somente a intenção da ação. A autorização é sempre recalculada no servidor.

## 5. Contrato do ciclo de vida da tarefa

### 5.1 Estados canônicos

- `inbox`: demanda capturada, ainda não assumida no plano.
- `planned`: aceita e planejada.
- `in_progress`: execução iniciada, mas não necessariamente ativa neste instante.
- `blocked`: não pode avançar sem ação externa.
- `review`: entrega aguardando validação, quando aplicável.
- `done`: concluída.
- `canceled`: encerrada sem entrega.

O Kanban pode esconder `review` quando não houver itens e recolher `done`/`canceled`, mas a API mantém estados canônicos iguais para todos os clientes.

### 5.2 Workflow e foco são conceitos diferentes

O status da tarefa representa seu estado no processo. Uma sessão de foco representa o que uma pessoa está executando agora.

Consequências:

- Pausar um cronômetro não volta a tarefa para `planned`.
- Uma tarefa pode continuar `in_progress` sem sessão ativa.
- Várias tarefas de uma equipe podem estar `in_progress`.
- Cada usuário pode ter somente uma sessão de foco ativa.
- Uma mesma tarefa pode ter sessões de usuários diferentes, desde que cada usuário mantenha apenas uma sessão ativa.

### 5.3 Bloqueio

Bloquear exige:

- motivo;
- quem ou o que pode desbloquear;
- data do bloqueio;
- estado anterior para restauração;
- observação opcional e prazo esperado.

Bloquear encerra a sessão de foco ativa relacionada com motivo `blocked` e remove a tarefa da fila imediata do dia, salvo escolha explícita do usuário.

### 5.4 Conclusão e cancelamento

- Concluir encerra sessões ativas e marca `completed_at`.
- Cancelar exige motivo.
- Reabrir registra autoria, horário e justificativa.
- Exclusão física não faz parte do fluxo normal. Tarefas devem ser arquivadas ou canceladas; exclusão fica restrita a correções administrativas.

## 6. Contrato do planejamento diário

### 6.1 Meu dia

Cada usuário possui um plano por data local e empresa. O plano referencia tarefas existentes; não copia seus dados.

O plano contém:

- tarefa;
- posição;
- duração estimada;
- estado do compromisso (`queued`, `active`, `completed`, `displaced`);
- horário planejado opcional;
- origem da inclusão (`manual`, `carry_over`, `assignment`, `urgent_interruption`).

### 6.2 Limites

- Uma sessão ativa por usuário.
- Até três próximos compromissos em destaque.
- Outras tarefas podem permanecer na fila expandida, mas não disputam atenção visual.
- A quantidade de tarefas não deve ser usada como medida de produtividade.

O limite de três é uma regra inicial de experiência, configurável posteriormente. A unicidade da sessão ativa é uma regra transacional do backend.

### 6.3 Urgência e interrupção

Adicionar uma urgência à fila imediata quando ela já está cheia exige escolher:

- qual compromisso será deslocado; ou
- que a urgência entre após os compromissos existentes.

Se uma tarefa ativa for interrompida, o sistema registra:

- tarefa interrompida;
- nova demanda;
- solicitante;
- usuário afetado;
- horário;
- tempo já investido;
- justificativa;
- destino do compromisso interrompido.

Prioridade `urgent` não inicia foco automaticamente e não ultrapassa a fila sem decisão explícita.

### 6.4 Virada do dia

Ao abrir o próximo dia:

- tarefas concluídas permanecem no histórico;
- tarefas não concluídas são sugeridas para transporte;
- o usuário confirma, reordena ou devolve cada item ao backlog;
- o transporte é registrado para medir planejamento irrealista, não para punir o usuário.

## 7. Contrato do calendário

O calendário é uma projeção unificada. Uma tarefa não deve ser duplicada como evento.

### 7.1 Tipos exibidos

- bloco planejado de execução;
- prazo de tarefa;
- reunião ou evento;
- bloqueio de disponibilidade;
- sessão de foco realizada, apenas em modo histórico;

### 7.2 Visões

#### Dia

- agenda horária;
- tarefa ativa;
- blocos planejados;
- conflitos e disponibilidade.

#### Semana

- capacidade estimada por dia;
- prazos;
- carga por equipe e por usuário, respeitando permissões;
- compromissos deslocados.

#### Mês

- marcos;
- concentração de prazos;
- volume de trabalho planejado;
- dias com sobrecarga.

### 7.3 Privacidade no calendário

O proprietário enxerga o conteúdo completo de tarefas privadas. Para outros usuários, um bloco privado pode aparecer somente como `Ocupado`, se o proprietário permitir que ele afete a disponibilidade compartilhada.

### 7.4 Datas

Os conceitos devem ser distintos:

- `scheduled_start_at` e `scheduled_end_at`: quando se pretende executar.
- `due_at`: limite para entrega.
- `started_at`: quando a execução realmente começou.
- `completed_at`: quando foi concluída.

Datas são armazenadas em UTC; plano diário e calendário são projetados no fuso do usuário, com fallback para o fuso da empresa.

## 8. Arquitetura de dados proposta

### 8.1 Evolução de `tasks`

Campos principais:

- `scope`: `general`, `team`, `private`;
- `workflow_status`;
- `creator_id`;
- `owner_id`;
- `owning_team_id` como FK numérica para `teams`;
- `requester_id`;
- `priority`;
- `estimate_minutes`;
- `scheduled_start_at`;
- `scheduled_end_at`;
- `due_at`;
- campos de bloqueio;
- `version` para controle de concorrência;
- timestamps de criação, atualização, conclusão, cancelamento e arquivamento.

Compatibilidade:

- `personal` legado migra para `private`.
- `todo` migra para `inbox` ou `planned` conforme presença no planejamento.
- `in_progress`, `review` e `done` mantêm significado.
- `team_id` textual atual deve ser alinhado ao `Team.id` numérico.

### 8.2 Tabelas novas

#### `task_assignees`

Normaliza os responsáveis hoje armazenados como JSON.

- `task_id`
- `user_id`
- `role`: `primary` ou `collaborator`
- timestamps

#### `daily_plans`

- `id`
- `company_id`
- `user_id`
- `local_date`
- `timezone`
- timestamps

Restrição única: `(company_id, user_id, local_date)`.

#### `daily_plan_items`

- `daily_plan_id`
- `task_id`
- `position`
- `commitment_status`
- `source`
- `scheduled_start_at`
- `scheduled_end_at`
- timestamps

Restrição única: `(daily_plan_id, task_id)`.

#### `focus_sessions`

- `id`
- `company_id`
- `user_id`
- `task_id`
- `started_at`
- `ended_at`
- `end_reason`: `paused`, `completed`, `blocked`, `interrupted`, `corrected`
- `interrupted_by_task_id`
- `source_client`: `web`, `desktop`, `api`
- timestamps

Restrição parcial única: somente uma sessão com `ended_at IS NULL` por `(company_id, user_id)`.

#### `task_activity`

Log anexável e imutável para mudanças relevantes:

- ator;
- tipo do evento;
- estado anterior e novo;
- motivo;
- origem do cliente;
- timestamp.

Eventos incluem criação, mudança de escopo, mudança de prioridade, atribuição, bloqueio, desbloqueio, interrupção, conclusão, cancelamento e reabertura.

## 9. Contrato de API proposto

### 9.1 Leitura

- `GET /tasks?scope=&team_id=&status=&assignee_id=`
- `GET /tasks/{task_id}`
- `GET /tasks/my-day?date=`
- `GET /tasks/calendar?start=&end=&scope=&team_id=`
- `GET /tasks/focus-state`
- `GET /tasks/{task_id}/activity`
- `GET /tasks/activity?limit=&event_type=`

### 9.2 Comandos de tarefa

- `POST /tasks`
- `PATCH /tasks/{task_id}`
- `POST /tasks/{task_id}/block`
- `POST /tasks/{task_id}/unblock`
- `POST /tasks/{task_id}/complete`
- `POST /tasks/{task_id}/reopen`
- `POST /tasks/{task_id}/cancel`
- `POST /tasks/{task_id}/transfer-scope`

Comandos de transição são explícitos para permitir validação, auditoria e efeitos colaterais consistentes.

### 9.3 Planejamento e foco

- `PUT /tasks/my-day/{date}` para confirmar/reordenar o plano.
- `POST /tasks/my-day/{date}/items` para incluir compromisso.
- `DELETE /tasks/my-day/{date}/items/{task_id}` para devolver ao backlog.
- `PATCH /tasks/my-day/items/{task_id}?date=` para agendar ou limpar um bloco
  de execução.
- `POST /tasks/focus/start` com `task_id`.
- `POST /tasks/focus/pause`.
- `POST /tasks/focus/switch` com nova tarefa e decisão sobre a anterior.

Todos os comandos devem ser transacionais e idempotentes quando repetidos pelo mesmo cliente.

### 9.4 Resposta compacta compartilhada

`GET /tasks/focus-state` deve servir frontend e aplicativo desktop:

```json
{
  "server_time": "2026-08-28T15:00:00Z",
  "active_session": {},
  "next_items": [],
  "blocked_items": [],
  "today_calendar": [],
  "version": 42
}
```

O widget não reconstrói regras a partir de várias chamadas independentes; recebe uma projeção validada pelo backend.

## 10. Frontend web

### 10.1 Navegação

- `/tarefas/meu-dia`
- `/tarefas/geral`
- `/tarefas/equipes/[team_id]`
- `/tarefas/privado`

Cada espaço aceita `view=kanban|list|calendar` e preserva a escolha do usuário.

### 10.2 Componentes compartilháveis

- `FocusNow`
- `DailyQueue`
- `TaskQuickCapture`
- `TaskCard`
- `ScopeBadge`
- `FocusTimer`
- `BlockTaskDialog`
- `UrgentInterruptionDialog`
- `UnifiedCalendar`

Regras ficam na API. Hooks e componentes tratam apresentação, cache, estado otimista e mensagens de erro.

### 10.3 Widget futuro

O aplicativo desktop reutiliza a projeção e os comandos de foco, mas não precisa oferecer toda a gestão.

Inclui:

- tarefa ativa e cronômetro derivado de `started_at` + horário do servidor;
- três próximos compromissos;
- iniciar, pausar, concluir e bloquear;
- captura rápida;
- abrir tarefa completa no Pareto.

Não inclui inicialmente:

- gestão de equipes;
- relatórios;
- configuração de workflow;
- planejamento mensal completo;
- administração de permissões.

## 11. Sincronização

### MVP

- React Query como cache do frontend.
- Revalidação do estado de foco a cada 15 segundos no widget e ao recuperar foco da janela.
- Atualização otimista somente após comando aceito pela API.
- Campo `version` ou `updated_at` para detectar estado obsoleto.
- Horário do cronômetro calculado com referência ao `server_time`, não ao relógio local isoladamente.

### Evolução

Server-Sent Events pode propagar alterações de tarefa e foco. WebSocket só deve ser adotado se houver necessidade real de comunicação bidirecional contínua.

## 12. Decisões específicas para a base atual

1. Manter o backend FastAPI e o contrato OpenAPI como fonte dos tipos.
2. Migrar autorização de tarefas dos headers fornecidos pelo cliente para `request.state.user` e consultas de equipe no servidor.
3. Normalizar responsáveis antes de depender deles para autorização e `Meu dia`.
4. Tratar `CalendarEvent` e tarefas como fontes diferentes de uma agenda unificada, sem duplicação.
5. Separar estados canônicos da tarefa das colunas visuais configuráveis do quadro.
6. Preservar o frontend web como experiência completa; aplicativo desktop permanece opcional.

## 13. Critérios de aceite do primeiro corte ponta a ponta

O primeiro incremento estará validado quando:

1. Um usuário autenticado enxergar `Meu dia` com tarefas gerais, das suas equipes e privadas.
2. Uma tarefa privada nunca for retornada a outro usuário, mesmo com filtros manipulados.
3. Uma tarefa de equipe rejeitar acesso de usuário sem associação ou permissão.
4. O usuário conseguir ordenar até três próximos compromissos.
5. O backend impedir duas sessões de foco ativas para o mesmo usuário.
6. Iniciar, pausar, concluir e bloquear funcionar pela mesma API no frontend e em um cliente de teste.
7. Uma urgência que desloque compromisso gerar registro de interrupção.
8. Calendário exibir tarefa planejada, prazo e evento sem criar cópias.
9. Atualizações concorrentes rejeitarem versão obsoleta com resposta recuperável.
10. Testes cobrirem isolamento por empresa, usuário e equipe.

## 14. Fases recomendadas

### Fase 0 — segurança e fundação

- identidade autoritativa no backend;
- permissões por capacidade;
- normalização de equipe e responsáveis;
- migração segura dos dados existentes.

### Fase 1 — Meu dia e foco

- plano diário;
- fila de três compromissos;
- sessões de foco;
- iniciar, pausar, concluir e bloquear;
- frontend `/tarefas/foco` (primeiro nome técnico; pode ganhar o alias `/tarefas/meu-dia`).

### Fase 2 — espaços e visualizações

- Geral, Equipe e Privado;
- Kanban, Lista e Calendário compartilhando dados;
- transferência de escopo;
- agenda unificada.

### Fase 3 — urgência e aprendizado operacional

- interrupções;
- deslocamento de compromissos;
- histórico e indicadores de planejamento;
- relatórios de bloqueio e mudança de prioridade.

### Fase 4 — refinamento ponta a ponta

- calendário unificado com prazos, eventos e blocos planejados persistidos;
- edição da janela de execução diretamente no `Meu dia`;
- histórico operacional autorizado, com foco, bloqueios, prioridades e agenda;
- contrato estável de cache e invalidação para web e clientes compactos;
- critérios de aceitação e testes de integração para o fluxo completo.

### Fase 5 — aplicativo desktop/widget

- janela compacta sempre visível;
- bandeja e inicialização com Windows;
- atalhos globais;
- sincronização com a mesma API;
- empacotamento e atualização do aplicativo.

## 15. Fora do MVP

- gamificação por sequência de dias;
- pontuação individual de produtividade;
- automação de prioridade por IA;
- múltiplos workflows inteiramente customizados;
- chat completo dentro de tarefas;
- operação offline com conflitos complexos;
- aplicativo móvel nativo.

Esses itens só devem ser considerados após observar o uso real do Modo Foco.

## 16. Primeiro corte implementado

O primeiro vertical slice já está preparado no código:

- `daily_plans`, `daily_plan_items`, `focus_sessions`, `task_activity` e `task_assignees` persistem o plano, as sessões, o histórico e as atribuições; índices únicos protegem uma sessão ativa por usuário e uma atribuição por tarefa/usuário;
- a migração `9e0f1a2b3c4d` faz o backfill tolerante do JSON legado, e criação/edição de tarefas mantém as duas representações sincronizadas durante a transição;
- `GET /api/v1/tasks/focus-state` entrega o estado agregado para qualquer cliente;
- `GET /api/v1/tasks/{id}/activity` entrega o histórico autorizado da tarefa, incluindo origem, motivo e transição de estado;
- `POST /api/v1/tasks/my-day/items` e `PUT /api/v1/tasks/my-day/items` adicionam e ordenam compromissos, com limite de três;
- `POST /api/v1/tasks/focus/start`, `/focus/pause`, `/focus/switch` e `/focus/complete` concentram as transições no backend;
- `POST /api/v1/tasks/{id}/block` e `/unblock` registram o motivo, atualizam a tarefa e encerram focos ativos do item bloqueado;
- `GET /api/v1/tasks/calendar?start=&end=&scope=&team_id=` projeta tarefas e eventos em uma agenda única, respeitando a visibilidade do ator;
- `/tarefas/foco` é a primeira superfície web do Modo Foco, permite buscar/adicionar tarefas existentes, criar uma tarefa pessoal rápida e remover compromissos não iniciados, usando a mesma API que o futuro widget usará;
- cada comando deriva o usuário, empresa, papel e equipes da sessão autenticada; as rotas de tarefas não aceitam mais `X-User-*` para decidir autorização.

O primeiro corte foi ampliado com testes de integração, histórico operacional e agenda unificada. A validação visual final deve continuar com dados reais de cada equipe antes do empacotamento do widget.

## 17. Copiloto de execução (primeiro corte)

O Modo Foco agora possui um copiloto opcional para transformar contexto de
tarefa em um plano revisável:

- `POST /api/v1/tasks/{id}/focus-plan/suggest` analisa título, descrição,
  prioridade, prazo, subtarefas e plano atual;
- a resposta sugere resultado esperado, próxima ação, critérios verificáveis,
  justificativa e riscos;
- a resposta não é persistida automaticamente e nunca inventa evidências;
- o usuário aplica a sugestão no editor e salva pelo endpoint normal de plano;
- o provedor atual usa Gemini 3.8 Flash via OpenRouter, com fallback para a
  chave direta do Gemini já usada pelos módulos de IA existentes;
- o endpoint respeita a mesma autorização da tarefa e envia somente o contexto
  necessário, sem identidade ou permissões do usuário.

O copiloto não altera prioridade, status, responsáveis ou prazo. Automação de
prioridade permanece fora do MVP até haver histórico suficiente para avaliar o
impacto operacional.

## 18. Refinamento ponta a ponta implementado

O contrato compartilhado agora cobre as últimas decisões da fase 4:

- `GET /api/v1/tasks/calendar` retorna cada entrada com `kind=event`,
  `kind=deadline` ou `kind=planned_block`; o bloco planejado é uma projeção do
  item do `Meu dia`, nunca uma cópia da tarefa;
- `PATCH /api/v1/tasks/my-day/items/{id}` altera ou remove (`null`) a janela
  `scheduled_start_at`/`scheduled_end_at`, validando intervalo e autorização;
- `GET /api/v1/tasks/activity` entrega o histórico autorizado por empresa,
  equipe e escopo, incluindo interrupções, mudanças de prioridade, atribuições,
  bloqueios e alterações de agenda;
- o frontend invalida calendário e histórico após comandos que alteram o plano,
  foco ou tarefa, mantendo Kanban, To Do, calendário e widget coerentes;
- a migração e o bootstrap registram também as tabelas de integração necessárias
  ao calendário, evitando que uma instalação nova fique com o schema incompleto.
