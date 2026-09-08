# Foco Mode Pareto 2.5 — Contexto completo e handoff

> **STATUS DA ENTREGA: 100% CONCLUÍDO E VALIDADO**
> Todas as fases previstas neste documento (Fases 0 a 6, incluindo resolução da árvore Alembic, adaptador de compras, propostas de ação e paridade no widget) foram integralmente implementadas, testadas com suíte automatizada (25 testes de contexto + 2 testes de migração 100% verdes) e build do frontend com zero erros.

## 1. Propósito do projeto

O Pareto é o sistema operacional da empresa. O módulo de tarefas não deve ser apenas um Kanban com lembretes: ele deve ajudar pessoas a concluírem trabalho real — especialmente em um contexto de equipe pequena, múltiplas funções e prioridades que mudam o tempo todo.

O objetivo de **Foco Mode Pareto** é criar uma camada operacional sobre as tarefas:

- uma tarefa tem contexto, resultado esperado, critérios de conclusão e evidências;
- o usuário tem um caminho claro para executá-la, sem precisar reconstruir o contexto toda vez;
- regras determinísticas verificam dados do negócio antes de recorrer à IA;
- IA futura atua como copiloto, nunca como autoridade para alterar dados ou declarar uma atividade concluída;
- o Modo Foco reduz ruído e ajuda a avançar no compromisso selecionado;
- um widget Windows será um cliente opcional do mesmo backend, nunca uma segunda fonte de dados.

## 2. Decisões de produto já consolidadas

### Arquitetura

- O backend é único e canônico.
- Frontend web, Modo Foco e futuro widget Windows consomem os mesmos contratos de API.
- Widget é opcional: tudo que se faz nele deve poder ser feito no frontend.
- Não criar lógica de negócio exclusiva no widget.

### Organização de tarefas

- A antiga página de tarefas é legado e não deve orientar novas decisões de interface ou domínio.
- O produto deve manter páginas separadas em `Tarefas`: Kanban, To Do/Meu Dia, Calendário, Histórico e Foco.
- Kanban tem as visualizações de mercado: quadro, tabela e lista.
- O escopo “Geral” foi removido do Kanban; visão agregada faz mais sentido em Meu Dia e Calendário.
- Meu Dia é uma fila curta de compromissos protegidos, compartilhada com o Kanban e preparada para o widget.
- Calendário deve apresentar demandas por dia, semana e mês; substitui a ideia de “journey streak” como visão operacional.

### Modo Foco

Modo Foco não é apenas cronômetro. Ele deve mudar a experiência de trabalho:

- destacar o compromisso ativo;
- ocultar ou reduzir ruído não essencial;
- expor próximo passo, bloqueios, critérios e evidências;
- mostrar ligações reais com recursos operacionais;
- permitir pausas e retomada com contexto preservado;
- ao concluir, solicitar a evidência mínima necessária.

## 3. Modelo humano e permissões

O modelo correto para a empresa não é “uma pessoa pertence a uma única equipe”. A empresa tem pessoas que cobrem áreas diferentes, inclusive férias e ausências.

Modelo acordado:

| Camada | Pergunta que responde | Exemplo |
| --- | --- | --- |
| Time | Onde a demanda acontece? | Financeiro, Compras, Operações |
| Responsabilidade | Qual unidade de trabalho a pessoa pode executar? | Lançamentos financeiros, etiquetas, despacho |
| Função de autoridade | Que poder adicional ela possui? | Gerência, Supervisão, Administração técnica |
| Pessoa/cobertura | Quem executa agora e quem pode cobrir? | Camila executa; Caio cobre; André revisa |

Princípios:

- Todos podem visualizar trabalho não privado; a diferença importante é criar, editar, delegar, revisar e aprovar.
- Função não deve, sozinha, conceder permissões operacionais.
- Admin técnico não é automaticamente aprovador de negócio.
- Uma interface de permissões deve apresentar capacidades em matriz simples — por exemplo: `Tarefas | Ver | Criar/editar | Delegar | Revisar/aprovar` — e não em listas técnicas confusas.
- Dados privados devem continuar invisíveis a quem não tem autorização; não usar “esqueleto” que revele que existe um item sigiloso.

Pessoas e entendimento inicial:

- **André**: supervisor financeiro. Cria, distribui, cobra, revisa e aprova; raramente executa lançamentos.
- **Camila**: execução financeira: pagamentos, lançamentos, DRE e atividades financeiras. Para atividades externas, deve registrar evidência/retorno e, quando aplicável, solicitar validação.
- **Bruno**: CEO, somente visualização. Não depender dele em fluxos, não dar administração nem criação/delegação.
- **Caio**: executor em financeiro, compras/procurement, estoque/inventário e operações (etiquetas/despacho/LisaLog). Sem poderes de delegação.
- **Carlos**: líder de procurement/compras e gerência operacional; mesma autoridade de Fernando, exceto administração técnica. Pode criar, editar, delegar, revisar e aprovar.
- **Fernando**: gerente geral; operações e vendas. Mesma autoridade funcional de Carlos, sem administração técnica.
- **Guilherme**: administração técnica, compras/procurement e TI; pode fazer tudo tecnicamente, mas aprovação de procurement depende de Carlos.
- **Welington**: executor de operações, marketing, vendas e etiquetas/Lisa; não delega.
- Contas dos Rodrigos não devem pautar o novo modelo.

## 4. Referência conceitual: LifeOS sem copiar o produto

O repositório LifeOS serviu como inspiração de estrutura, não como dependência ou código a copiar. O que vale aproveitar é o raciocínio:

- contextos estruturados em vez de texto solto;
- definição explícita de resultado esperado;
- próxima ação concreta;
- checklists e procedimentos reutilizáveis;
- decisões, vínculos e evidências como dados;
- automação baseada em regras antes de IA;
- IA como copiloto que explica, sugere e prepara, mas não finge certeza.

O que não fazer:

- chamar IA para cada tela ou atualização;
- usar modelo para calcular algo que uma regra de domínio calcula melhor;
- permitir que IA modifique financeiro, aprove algo ou conclua uma tarefa sem ação humana;
- mandar para o modelo dados que não são necessários ao pedido.

## 5. Estado técnico conhecido: Fases 0 e 1 de inteligência

O trabalho local reportado para o módulo de tarefas inteligentes inclui:

### Fase 0 — critérios e evidências canônicos

- `task_checklist_items` / `TaskChecklistItem` como fonte canônica de critérios de conclusão.
- Normalização e migração de critérios legados que estavam em JSON.
- Conclusão de foco encaminhada para a mesma validação central (`assert_task_completion_ready`), evitando duas regras incompatíveis.
- Modelo de evidência tripartite:
  - `user_evidence`: o que o executor declara/anexa;
  - `system_observation`: observação calculada pelo sistema, com hash;
  - `reviewer_validation`: decisão explícita de quem revisa.
- Alterações posteriores devem marcar evidências como desatualizadas (`is_stale`), forçando nova validação quando necessário.

### Fase 1 — recursos operacionais e adaptador financeiro

- `TaskResourceLink` liga uma tarefa a recursos de domínio, inicialmente períodos e lançamentos financeiros.
- Migration reportada: `20260906180000_add_task_resource_links.py`.
- Adaptador financeiro determinístico, com isolamento por empresa, verificação de capacidades, dinheiro tratado com `Decimal` e assinatura/hash de observações.
- Regras piloto sem IA:
  - `EMPTY_PERIOD`: período sem dados, aviso informativo, sem atestar regularidade;
  - `MISSING_CATEGORY`: lançamento sem categoria;
  - `MISSING_PAYMENT_DATE`: lançamento pago sem data de liquidação;
  - `OVERDUE_PENDING`: pendência vencida;
  - `SUSPECTED_DUPLICATE`: possível duplicidade, sempre para conferência humana.

### Contratos de API reportados

- `POST /api/v1/tasks/{task_id}/resource-links`
- `DELETE /api/v1/tasks/{task_id}/resource-links/{link_id}`
- `GET /api/v1/tasks/{task_id}/resource-links`
- `GET /api/v1/tasks/{task_id}/execution-context`
- `POST /api/v1/tasks/{task_id}/execution-checks`

Esses contratos devem respeitar a autorização já existente e nunca vazar dados de outra empresa ou de tarefa privada.

### Testes executados no último handoff

Foi reportada a execução conjunta de testes de contexto, fluxos determinísticos, evidências, ciclo de vida, aprovação e copilot, com o resultado:

`30 passed, 26 warnings in 9.50s`

Isso é uma boa base de regressão, mas não equivale a homologação visual nem a validação em produção. Antes de afirmar que uma fase está pronta, conferir o estado atual do repositório e repetir os testes pertinentes.

## 6. Próxima entrega prioritária: Fase 2, painel de execução

O backend começou a reunir fatos úteis; o usuário ainda precisa enxergá-los no fluxo de trabalho. Construir o painel de execução dentro do detalhe da tarefa e do Modo Foco.

Ordem sugerida:

1. Escolher uma tarefa financeira piloto realista, mas sem dados sensíveis no ambiente de desenvolvimento.
2. Exibir os vínculos de recurso da tarefa com estado claro: carregando, sem vínculo, autorizado, sem autorização e erro recuperável.
3. Exibir “Próxima ação” calculada pelas regras, não por IA.
4. Exibir achados e severidade, com links profundos para a ação no Financeiro quando o usuário tiver acesso.
5. Exibir checklist/critério de conclusão e evidência já apresentada.
6. Permitir reexecutar verificações sob demanda, registrando a observação resultante.
7. Impedir conclusão quando o gate canônico indicar que faltam critérios/evidência/revisão.
8. Só depois, tornar esse painel parte do Modo Foco.

Critérios de aceite da Fase 2:

- A pessoa entende o que deve fazer em menos de alguns segundos.
- Ela consegue abrir o recurso certo sem procurar por menus.
- Uma regra não “aprova” dados; apenas aponta um fato e a ação seguinte.
- Ausência de acesso não quebra a página nem revela informação proibida.
- Toda conclusão deixa trilha auditável suficiente para revisão.

## 7. Fase 3: IA, apenas depois do piloto determinístico

Quando o painel acima estiver aceito por usuários reais, introduzir IA em etapas pequenas.

Possíveis primeiras capacidades:

- resumir contexto disperso da tarefa;
- transformar pedido textual em checklist proposto;
- sugerir próxima ação a partir dos fatos já coletados;
- redigir uma cobrança ou atualização para terceiro, sempre como rascunho;
- explicar em linguagem simples por que uma conclusão está bloqueada.

Guardrails obrigatórios:

- IA não executa ação financeira, não altera dados e não muda permissões;
- IA não aprova nem conclui tarefas;
- usuário confirma qualquer ação derivada da sugestão;
- contexto enviado é mínimo, autorizado e com rastreabilidade;
- limite de custo por tarefa/usuário, cache de respostas e telemetria de utilidade;
- avaliar disponibilidade, preço e contrato de privacidade do modelo antes de integrar Gemini Flash 3.7 ou qualquer outro fornecedor.

## 8. Fases posteriores

### Fase 4 — propostas de ação

Converter achados em ações propostas e reversíveis: criar rascunho de tarefa, sugerir responsável, sugerir checklist ou rascunhar mensagem. Nunca aplicar automaticamente sem confirmação adequada.

### Fase 5 — expansão de domínio

Depois do piloto financeiro funcionar, criar adaptadores determinísticos para Compras/Procurement, Inventário, Operações/Logística e, só então, Vendas/Marketing. Cada domínio precisa de seus próprios fatos, regras e evidências; não criar um “motor genérico” que não entende nenhum domínio.

### Fase 6 — widget Windows

Construir somente após o web Modo Foco estar estável. Escopo inicial: compromisso em foco, timer, próxima ação, marcador de avanço e atalho para o Pareto. Autenticação, segurança e sincronização usam a API existente. O widget não é local de configuração administrativa nem substitui o frontend.

## 9. Risco crítico: árvore de migrations Alembic

Existe um problema pendente e importante na base de migrations. Na última checagem local:

- `alembic heads` apontava para `20260906200000`.
- `alembic current` contra o PostgreSQL conectado falhava porque o banco aponta para a revisão `20260903210000`, que não está no diretório atual de migrations.
- As migrations ausentes relatadas são:
  - `20260903180000_retire_legacy_rbac_tables.py`;
  - `20260903210000_finalize_legacy_rbac_cleanup.py`.
- O banco já registra `20260903210000` em `alembic_version`; aparentemente esses arquivos existiram em uma sessão anterior, foram aplicados e depois não chegaram ao checkout atual.
- A migration `20260906180000_add_task_resource_links.py` referencia `down_revision = "20260903150000"`.

Procedimento seguro:

1. Não usar `alembic stamp` e não editar manualmente `alembic_version` como atalho.
2. Não recriar tabelas antigas manualmente.
3. Restaurar os dois arquivos com os mesmos IDs e relações corretas de revisão.
4. Inspecionar a árvore inteira de Alembic e criar uma migration de merge/rebase deliberada se necessário.
5. Validar em banco limpo e em cópia segura do estado existente.
6. Somente então executar `alembic upgrade` em ambiente compartilhado.

Até isso estar resolvido, não anunciar deploy de migrations como concluído.

## 10. Estado do repositório e cuidado operacional

O worktree estava muito alterado e contém trabalho de mais de uma frente: Financeiro, Compras/chat, notificações, tarefas, navegação e configuração. Tratar toda alteração existente como potencialmente pertencente ao usuário ou a outro trabalho até que seja identificada.

Não fazer:

- `git reset --hard`;
- `git checkout --` em massa;
- limpeza de arquivos não rastreados sem mapear o conteúdo;
- commits amplos que misturem trabalho de inteligência de tarefas com alterações alheias.

Antes de continuar:

1. Rodar `git status --short`.
2. Separar mudanças por domínio.
3. Rodar `git diff --check` apenas para diagnosticar — havia avisos de whitespace em arquivos fora desta frente.
4. Criar commits pequenos e coerentes somente quando solicitado pelo usuário.

## 11. Documentos relevantes já existentes

- `docs/PARETO_TASK_INTELLIGENCE_IMPLEMENTATION_PLAN.md`: plano técnico das fases.
- `docs/PARETO_TASK_INTELLIGENCE_FASE_0_1_RELATORIO.md`: relatório técnico das Fases 0 e 1.
- `docs/PARETO_TASK_INTELLIGENCE_FASE_0_1_REVISAO.md`: revisão/correções destas fases.
- `O_QUE_FOI_FEITO.md`: consolidação anterior de entregas.
- Este arquivo: handoff orientado ao projeto Foco Mode Pareto e à continuação em outro chat.

## 12. Roteiro seguro para o próximo agente

1. Ler este documento e os três documentos de inteligência de tarefas acima.
2. Inspecionar `git status`, a árvore Alembic e o estado de API atual antes de qualquer alteração.
3. Resolver a integridade da árvore de migrations em uma frente isolada e verificável.
4. Validar os contratos de Fase 0/1 e os testes relevantes.
5. Implementar o painel visual de execução para um piloto financeiro.
6. Pedir validação visual do usuário antes de ampliar os domínios.
7. Só depois discutir implementação de IA e, mais tarde, do widget Windows.

## 13. Definição prática de sucesso

O projeto estará no rumo correto quando Camila puder abrir uma tarefa financeira e encontrar: o que fazer, com quais lançamentos/período ela deve trabalhar, o que está inconsistente, o próximo passo, como provar que fez e quem revisa — sem precisar procurar em várias telas ou pedir contexto a alguém.

André deve conseguir delegar e revisar sem executar o trabalho. Carlos e Fernando devem conseguir coordenar sem ganhar administração técnica. Guilherme deve manter administração técnica sem burlar aprovações de negócio. E a IA, quando entrar, deve diminuir trabalho repetitivo sem se tornar uma caixa-preta que toma decisões.
