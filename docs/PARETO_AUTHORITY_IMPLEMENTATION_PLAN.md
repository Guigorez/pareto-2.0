# Pareto — Plano de ataque para organização, acesso e autoridade

Status: implementação parcial em validação; não está pronto para produção  
Base: `PARETO_OPERATION_AND_AUTHORITY_AUDIT.md`  
Data: 31 de agosto de 2026

## Estado atual

Já existe uma primeira implementação publicada, ainda em validação funcional:

- `authority_level` foi adicionado ao vínculo de pessoa com time;
- a migration aditiva `20260831120000_add_team_authority_level.py` foi criada;
- a migration aditiva `20260831150000_add_task_approval_workflow.py` foi criada;
- o resolvedor de acesso, endpoints de Organização e tela de acessos receberam
  ajustes iniciais;
- o piloto de Tarefas passou a proteger criação de quadros, etiquetas, colunas
  e eventos de calendário por capacidades explícitas;
- a distribuição para terceiros passou a exigir `tasks.assign`; criar uma
  demanda para si continua simples;
- a autoridade `Supervisão`, `Gerência` ou `Diretoria` gera essa capacidade
  automaticamente no escopo do time vinculado;
- a revisão de tarefas tem estado próprio (`pending`, `approved`,
  `changes_requested` e `reopened`), separado da coluna do Kanban, com autor,
  decisão, data e motivo persistidos;
- as rotas de envio para revisão e decisão de aprovação já registram auditoria
  e histórico da tarefa;
- a fila `/tasks/supervision-queue` reúne apenas itens acionáveis dentro do
  escopo de autoridade do usuário e a interface mostra essa fila antes das
  visões Quadro, Tabela e Lista;
- a seleção de supervisor aceita o time da demanda e retorna somente
  autoridades elegíveis naquele time, mantendo a validação final no salvamento;
- a edição de tarefas oferece distribuição para uma ou mais pessoas elegíveis
  do time, com consulta própria de candidatos e bloqueio final no backend;
- tarefas agora podem apontar para uma responsabilidade operacional ativa;
  o vínculo é validado pela empresa e pelo time, aparece no editor e integra o
  pacote determinístico usado pelo Meu Dia, widget e IA;
- a responsabilidade vinculada também aparece de forma compacta nas visões
  Quadro, Tabela e Lista, mantendo o contexto visível sem abrir o modal;
- o primeiro lote da Fase 4 começou pelo Financeiro: lançamentos, categorias,
  DRE, anexos e leitura de boletos agora exigem capacidades explícitas no
  backend;
- a importação/exclusão de arquivos de marketplace, a confirmação da
  consolidação e as operações LisaLog usam o mesmo guard compartilhado, com
  capacidades separadas para operar, confirmar e exportar;
- o Kanban deixou de oferecer botões de criação quando a capacidade efetiva não
  existe, mantendo a API como autoridade final;
- testes direcionados de autorização foram ampliados.

Essa implementação continua em WIP no computador local. A migration foi
validada no banco SQLite local e os testes direcionados passaram; antes de
considerá-la concluída, ainda é necessário aplicar as migrations no ambiente
de teste/produção, revisar o diff, validar a interface com usuários e publicar
uma mudança intencional. Ela não deve ser incluída no checkpoint do Jules
automaticamente.

## 1. Objetivo

Transformar o modelo atual de permissões em um sistema simples para administrar
e confiável para operar:

```text
Pessoa → Time → Responsabilidades → Função no time
```

O resultado precisa garantir que:

- o backend proteja cada ação real;
- a interface represente exatamente a decisão do backend;
- uma pessoa possa trabalhar em vários times;
- uma pessoa possa ser Execução em um time e Supervisão em outro;
- Supervisão possa delegar, revisar, aprovar, rejeitar e reabrir trabalho;
- autoridade não conceda automaticamente edição de dados de outro domínio;
- coberturas temporárias distribuam as atividades de uma pessoa ausente;
- o Kanban seja a camada de trabalho, sem tomar posse dos dados financeiros,
  comerciais ou operacionais;
- IA e widget utilizem as mesmas regras do produto principal.

## 2. Estratégia de execução

Não será feita uma troca geral de permissões de uma só vez. Cada domínio passa
por quatro estados:

1. **Legado**: continua usando a regra atual.
2. **Observação**: o novo motor calcula permitir/negar, mas ainda não bloqueia;
   divergências são registradas.
3. **Protegido**: o novo motor passa a decidir no backend.
4. **Legado removido**: os caminhos antigos daquele domínio são eliminados.

Esse rollout evita bloquear a empresa no meio da migração e permite corrigir
uma responsabilidade mal configurada sem desmontar todo o sistema.

### Regras inegociáveis

- Nenhuma capacidade aparece como utilizável antes de existir no backend.
- Esconder botão ou menu nunca substitui autorização de API.
- Toda migração de banco é aditiva e reversível durante a transição.
- O administrador não pode perder o acesso durante o rollout.
- `guilherme.andrade@animoshop.com.br` permanece com acesso administrativo de
  contingência até a nova administração ser validada.
- Tarefa privada de outra pessoa responde como inexistente (`404`), sem revelar
  sua existência.
- Página conhecida, mas proibida, responde `403` e mostra um estado explícito.
- Skeleton representa somente carregamento.
- Aprovação sensível guarda versão, autor, decisão, data e justificativa.
- IA nunca decide acesso, delegação ou aprovação crítica.

## 3. Visão geral das fases

| Fase | Resultado | Dependência | Gate para avançar |
|---|---|---|---|
| 0. Congelar o contrato | Catálogo e comportamento de acesso definidos | Auditoria concluída | Nomes e regras sem divergências |
| 1. Fundação de segurança | Backend e frontend compartilham uma decisão real | Fase 0 | Testes de permitir/negar passando |
| 2. Organização simples | Time, responsabilidade e função por time operacionais | Fase 1 | Guilherme administra o modelo sem campos técnicos |
| 3. Tarefas como piloto | Delegação e supervisão reais no Kanban | Fase 2 | Fluxo completo testado por pessoas com poderes diferentes |
| 4. Domínios operacionais | Financeiro, Suprimentos, Operações, Marketing e Comercial protegidos | Fase 3 | Cada domínio migra isoladamente |
| 5. Navegação e inteligência | Menu representa o processo; contexto determinístico disponível | Fase 4 | Refinamento funcional aprovado |
| 6. Widget | Cliente opcional sobre o mesmo backend | Fase 5 | Paridade de acesso e ações com o frontend |

## 4. Fase 0 — Congelar o contrato

### 4.1 Entregas

1. Criar uma fonte canônica de recursos e ações.
2. Corrigir as divergências:
   - `Geral / Trabalho` versus `Geral / Tarefas`;
   - `Marketing / Dashboard` versus `Marketing / Anúncios (ADS)`.
3. Marcar toda capacidade como:
   - `planned`;
   - `shadow`;
   - `enforced`;
   - `retired`.
4. Impedir que capacidades `planned` sejam selecionadas no administrador.
5. Criar um mapa de transição entre RBAC legado e novas responsabilidades.
6. Definir os verbos canônicos:
   - `view`;
   - `manage` para criar/editar;
   - verbos separados somente para risco real: `delete`, `approve`, `assign`,
     `import`, `export`, `apply`, `sync`, `reprocess`.
7. Definir os estados de interface: loading, empty, error, forbidden,
   read-only e actionable.

### 4.2 Decisões de simplificação

- Não haverá permissão separada para “ver minhas próprias tarefas”. Isso é uma
  regra do produto.
- Tarefas compartilhadas continuam visíveis para a empresa; tarefas privadas
  permanecem privadas.
- “Ver equipe/empresa” deixa de ser um dropdown apresentado ao usuário.
- A interface não mostrará identificadores técnicos.
- Papel deixa de ser um conceito configurável na nova experiência.
- Descrição será opcional e escondida no fluxo principal; aparece apenas em
  “Mais detalhes”.

### 4.3 Critério de aceite

- frontend e backend usam os mesmos identificadores;
- nenhuma capacidade não implementada pode ser concedida;
- existe uma tabela explícita de compatibilidade com o legado;
- testes detectam qualquer novo recurso cadastrado somente em um dos lados.

## 5. Fase 1 — Fundação de segurança

### 5.1 Backend

Criar um único mecanismo de autorização por capacidade efetiva:

```python
require_capability(
    "finance.postings.manage",
    target_company_id=...,
    target_team_id=...,
    target_owner_id=...,
)
```

O mecanismo deve:

- resolver administrador, responsabilidades, função por time e cobertura;
- negar por padrão quando o domínio estiver no estado `enforced`;
- informar a origem da concessão para auditoria;
- nunca confiar em `user_id`, time ou papel enviados pelo browser;
- validar a empresa do recurso antes de qualquer ação;
- diferenciar `403`, `404`, `409` e `423`;
- registrar negações relevantes sem armazenar conteúdo sensível.

### 5.2 Contrato de acesso do frontend

Consolidar `/organization/access/me` para devolver:

- times ativos;
- função em cada time;
- responsabilidades efetivas;
- capacidades efetivas;
- coberturas e expiração;
- poderes de autoridade;
- origem de cada concessão;
- versão do acesso, usada para invalidar cache.

### 5.3 Componentes compartilhados

Implementar:

- `useEffectiveAccess`;
- `AccessBoundary`;
- `Can`;
- `ActionGuard`;
- `ForbiddenState`;
- `ReadOnlyBanner`;
- tradução central de erros `403/404/409/423`;
- catálogo único de navegação para desktop, mobile, Home e paleta de comandos.

### 5.4 Testes obrigatórios

Para cada capacidade:

- pessoa sem vínculo não acessa;
- pessoa com responsabilidade correta acessa;
- função de Supervisão sem responsabilidade não edita o dado;
- administrador acessa;
- concessão expirada não acessa;
- cobertura ativa acessa apenas o que recebeu;
- empresa A nunca acessa recurso da empresa B;
- controle do frontend não é necessário para o backend negar a chamada.

### 5.5 Critério de aceite

- uma página de teste consegue operar em modo leitura, edição e negação;
- URL direta proibida mostra 403 sem baixar os dados;
- uma mutação manual pela API também é negada;
- mudança de acesso invalida o frontend sem exigir novo login;
- logs explicam por que o acesso foi permitido ou negado.

## 6. Fase 2 — Organização simples

### 6.1 Modelo de dados

Adicionar o vínculo de autoridade por time ao registro de participação:

```text
OrganizationTeamMembership.authority_level
  execution | supervision | management | director
  (com starts_at, ends_at, assigned_by e reason no vínculo)
```

Também consolidar:

- `TeamMember` e `OrganizationTeamMembership` em uma fonte canônica;
- `Task.assignees` JSON e `TaskAssignee` em uma projeção canônica;
- responsabilidades permanentes e temporárias;
- cobertura por ausência;
- trilha de auditoria.

O modelo `UserFunctionAssignment` atual não pode continuar como fonte de
autoridade, pois não contém `team_id`; ele fica temporariamente como legado
descritivo.

### 6.2 Migração de Papel

- Não apagar `AccessRole` imediatamente.
- Congelar a criação de novos Papéis pela interface.
- Converter os Papéis operacionais existentes em modelos de responsabilidade.
- Manter apenas um papel técnico interno para Administração do Sistema durante
  a transição.
- Depois que todos os domínios forem migrados, retirar o Papel da API pública.
- Após a validação, persistir Guilherme como Administrador do Sistema no banco
  e mover o acesso emergencial para configuração segura e auditada; o e-mail
  hardcoded permanece apenas como ponte de migração, não como solução final.

### 6.3 Nova experiência do administrador

Fluxo principal:

```text
Pessoas
  → selecionar pessoa
  → adicionar a um ou mais times
  → escolher a função em cada time
  → marcar responsabilidades daquele time
  → salvar
```

Fluxo alternativo:

```text
Times
  → selecionar time
  → visualizar pessoas
  → ajustar função e responsabilidades em uma matriz
```

A matriz de responsabilidade terá poucas colunas claras:

| Responsabilidade | Ver | Criar/Editar | Ação sensível |
|---|---:|---:|---:|
| Lançamentos financeiros | ✓ | ✓ | Aprovar |
| Categorias/DRE | ✓ | — | — |
| Conciliação de marketplaces | ✓ | ✓ | Confirmar |

Campos técnicos, escopo padrão, slug e descrições extensas ficam fora do fluxo
principal.

### 6.4 Dados iniciais

Criar os times:

- Financeiro;
- Comercial/Vendas;
- Marketing;
- Operações & Logística;
- Suprimentos & Importação;
- TI;
- Gerência/Diretoria, apenas se houver responsabilidade operacional própria.

As pessoas serão vinculadas com base no contexto já fornecido, mas nenhuma
responsabilidade sensível será presumida apenas pela equipe.

### 6.5 Critério de aceite

- uma pessoa pertence a vários times;
- sua função pode variar por time;
- a tela não mostra Papel, slug ou escopo técnico;
- uma responsabilidade pode ser atribuída ou retirada com poucos cliques;
- Guilherme continua administrador;
- toda mudança gera auditoria;
- uma cobertura distribui responsabilidades entre várias pessoas.

Checkpoint executado: a tela de Organização & Acessos deixou o fluxo de
`Papel` fora da experiência principal. O administrador trabalha com Time,
Função no time, Responsabilidades e Coberturas; `AccessRole` permanece apenas
como ponte técnica de migração enquanto existirem registros legados.

## 7. Fase 3 — Tarefas como piloto

Tarefas será o primeiro domínio porque já possui o novo resolvedor parcialmente
integrado e permite validar autoridade sem começar por dinheiro.

### 7.1 Preparar o contexto da tarefa

Adicionar ou normalizar:

- time responsável;
- responsabilidade relacionada, quando houver;
- responsável principal;
- colaboradores;
- supervisor elegível;
- autor da atribuição;
- prazo e prioridade;
- estado do trabalho;
- estado de aprovação separado do status Kanban;
- versão para concorrência;
- vínculo opcional com recurso de outro módulo.

Boards de equipe devem ter um time responsável. O “Geral” continua fora do
Kanban; To Do e Calendário podem oferecer visões consolidadas.

### 7.2 Capacidades do piloto

- ver tarefas compartilhadas;
- criar/editar;
- atribuir e redistribuir;
- alterar prioridade e prazo;
- gerenciar board;
- gerenciar colunas;
- gerenciar etiquetas;
- bloquear/desbloquear;
- excluir;
- enviar para revisão;
- aprovar/rejeitar;
- reabrir;
- consultar histórico.

### 7.3 Delegação

O supervisor:

1. escolhe a demanda;
2. vê pessoas elegíveis pelo time e responsabilidade;
3. redistribui com motivo e prazo;
4. gera evento imutável;
5. notifica o novo responsável;
6. mantém a demanda na fila da supervisão.

Selecionar alguém como “supervisor” no modal deixa de ser apenas metadado. A
lista deve ser derivada da função no time da tarefa.

### 7.4 Aprovação

Não sobrecarregar `status = review`. Criar um estado de decisão separado:

```text
not_required → draft → pending → approved
                         └──────→ changes_requested
                         └──────→ rejected
approved → reopened
```

O Kanban continua representando andamento; a aprovação representa decisão.

### 7.5 Fila de supervisão

Criar uma visão objetiva com:

- aguardando distribuição;
- vencendo ou atrasada;
- bloqueada;
- aguardando revisão;
- rejeitada e devolvida;
- sem atualização recente;
- carga por responsável.

### 7.6 Critério de aceite

Executar o seguinte teste real:

1. Execução cria ou recebe uma tarefa.
2. Supervisão redistribui e altera prioridade.
3. Execução conclui e envia para revisão.
4. Supervisão solicita ajuste.
5. Execução corrige e reenvia.
6. Supervisão aprova.
7. Todo o histórico mostra quem fez cada ação.
8. Pessoa sem poder tenta aprovar e recebe 403.
9. O widget reproduz a leitura, mas ainda não é o cliente definitivo.

## 8. Fase 4 — Migração dos domínios

Cada lote repete o mesmo ciclo:

1. validar responsabilidades do domínio;
2. adicionar guards em todos os endpoints;
3. operar em modo observação;
4. corrigir divergências;
5. ativar enforcement;
6. adaptar botões, campos e estados 403;
7. testar auditoria e rollback;
8. retirar a permissão legada daquele domínio.

### Lote 4A — Financeiro

Primeiro por ser o maior risco.

Responsabilidades prioritárias:

- consultar posição consolidada;
- criar/editar lançamentos;
- liquidar/reverter;
- excluir;
- manter categorias e DRE;
- interpretar boletos;
- importar arquivos de marketplace;
- confirmar consolidação;
- importar/aplicar/exportar LisaLog;
- ajustar valores consolidados.

Superpoderes:

- revisar lançamento;
- aprovar liquidação;
- rejeitar/devolver;
- confirmar consolidação;
- autorizar override;
- impedir autoaprovação quando configurado.

Gate: nenhum endpoint financeiro de mutação pode funcionar somente porque a
pessoa está autenticada.

Checkpoint executado: o gate foi aplicado aos lançamentos, categorias, DRE,
anexos, boleto, marketplaces e LisaLog. O frontend correspondente mostra os
dados em consulta e bloqueia as ações sem a capacidade; a API continua sendo
o enforcement definitivo. O lote ainda não é considerado encerrado porque
faltam os testes com usuários reais e a migração dos demais domínios.

### Lote 4B — Suprimentos & Importação

Responsabilidades prioritárias:

- operações de importação;
- produtos, contêineres, datas e pagamentos;
- custos definitivos;
- documentos e notas;
- catálogo;
- fábricas e fornecedores;
- tributos e NCM;
- simulação e premissas;
- exportações e integração com S&OP.

Superpoderes:

- delegar operação;
- revisar documentos;
- aprovar custo definitivo;
- autorizar alteração tributária publicada;
- fechar/reabrir operação.

Gate: catálogo, dado bancário, NCM, custo definitivo e exclusões possuem ações
separadas.

Checkpoint executado: NCM/custos, pedidos e itens, operações de importação,
documentos, notas, fábricas, catálogo, simulação, etiquetas e sincronização
com S&OP já possuem guardas de capacidade no backend. A validação de interface
e os testes com usuários reais permanecem como fechamento do lote.

### Lote 4C — Operações & Logística

Responsabilidades prioritárias:

- inventário;
- ajustes e entradas;
- ficha, fotos e descrição;
- visibilidade e grupos de produtos;
- expedição;
- etiquetas;
- assistência técnica.

Superpoderes:

- distribuir lote/chamado;
- revisar divergência de estoque;
- aprovar ajuste relevante;
- encerrar/reabrir assistência;
- liberar reprocessamento de expedição.

Gate: Expedição/Etiquetas e Custos LisaLog já são módulos visuais separados,
mesmo que compartilhem serviços internos.

Checkpoint executado: movimentos e perfis de inventário, visibilidade e grupos
de produtos, sincronização manual com o ERP e assistência técnica já exigem
capacidades explícitas nas mutações. A leitura continua separada da alteração;
validação de interface e testes com usuários reais permanecem como fechamento
do lote.

### Lote 4D — Marketing

Responsabilidades prioritárias:

- indicadores;
- grupos ADS;
- gastos;
- importações;
- calendário comercial;
- reprocessamento;
- perfil de segurança.

Superpoderes:

- revisar orçamento;
- aprovar reprocessamento;
- liberar reconstrução de perfil;
- redistribuir campanhas.

Gate: consultar indicadores não concede editar gasto nem reprocessar histórico.

Checkpoint executado: grupos ADS, gastos, importação CSV, reprocessamento de
histórico e reconstrução do perfil de segurança agora passam por capacidades
específicas no backend. A consulta permanece liberada separadamente; validação
de interface e testes com usuários reais continuam pendentes.

### Lote 4E — Comercial e Planejamento Integrado

Responsabilidades prioritárias:

- indicadores de vendas;
- metas/Luneta;
- registro de acompanhamento;
- simulação de margem;
- S&OP;
- exportação de compras;
- sincronizações;
- execução de análises Nala.

Superpoderes:

- revisar metas;
- aprovar e congelar versão;
- devolver seção do plano;
- aprovar cenário integrado;
- autorizar sincronização/reprocessamento.

Gate: S&OP possui versões e aprovação; a Nala trabalha somente sobre rascunho.

Checkpoint executado: ressincronização de vendas, metas, registros de
acompanhamento, abas/produtos do S&OP, alvos e exportação de compras agora
exigem capacidades específicas. As análises continuam de consulta; ações de
IA que forçam uma nova execução exigem `ai.execute_analysis`. Validação de
interface e testes com usuários reais permanecem pendentes.

## 9. Fase 5 — Navegação e inteligência determinística

### 9.1 Aplicar a arquitetura de páginas

Menu final:

```text
Início
Trabalho
  Kanban
  Meu Dia
  Calendário
  Histórico
  Widget
Comercial
  Dashboard de Vendas
  Metas / Luneta
  Viabilidade de Margem
Planejamento Integrado
  S&OP
Marketing
  ADS & Promoções
Operações & Logística
  Inventário
  Expedição & Etiquetas
  Assistência Técnica
Suprimentos & Importação
  Operações de Importação
  Catálogo & Fornecedores
  Tributos & NCM
  Viabilidade de Importação
Financeiro
  Posição Consolidada
  Lançamentos
  Conciliação de Marketplaces
  Custos Logísticos
Administração
  Pessoas, Times & Acessos
  Configurações
  Integrações
  Auditoria
```

Redirecionamentos antigos devem permanecer por um período para não quebrar
links salvos.

### 9.2 Remover duplicações

- fundir `/compras/fabricas` em Catálogo & Fornecedores;
- tratar detalhe de importação como rota filha;
- fundir `/vendas/marketplace` no Dashboard Comercial;
- retirar sandboxes da produção;
- centralizar menu desktop, mobile, Home e paleta;
- separar etiquetas operacionais da aplicação financeira LisaLog.

### 9.3 Engenharia determinística antes de IA

Construir:

- templates de checklist por responsabilidade;
- caminhos de conclusão por tipo de trabalho;
- dependências entre tarefas;
- detecção de responsável ausente;
- alerta de bloqueio e prazo;
- fila de supervisão por risco;
- sugestão de redistribuição por capacidade, carga e cobertura;
- resumo de histórico por eventos estruturados;
- regras contra autoaprovação;
- explicação “por que posso/não posso fazer isso?”.

### 9.4 Contexto preparado para IA

Gerar um pacote de contexto compacto por trabalho:

```text
objetivo
resultado esperado
responsabilidade
time
responsável
supervisor
prazo e prioridade
estado e bloqueios
checklist
dependências
decisões anteriores
próximas ações permitidas
referências do módulo
```

A IA recebe somente esse pacote, não a página inteira nem todo o histórico.

Checkpoint executado: `GET /tasks/{task_id}/context` agora compõe um pacote
compacto e autorizado com tarefa, plano de foco, subtarefas, responsáveis,
riscos derivados, campos ausentes, ações permitidas e atividade recente. A
resposta é determinística e não inventa dependências ainda não persistidas;
web, widget e IA podem consumir exatamente a mesma fonte.

### 9.5 Gate de refinamento

Antes do widget definitivo:

- usar Kanban e To Do no fluxo real;
- medir quantas tarefas chegam sem time, responsabilidade ou responsável;
- medir aprovações, rejeições e reaberturas;
- verificar se a fila de supervisão resolve o problema sem notificações
  excessivas;
- revisar nomenclatura e quantidade de responsabilidades;
- remover capacidades que ninguém utiliza;
- decidir onde a IA realmente economiza trabalho.

## 10. Fase 6 — Widget

O widget é um cliente opcional, não outro sistema.

### 10.1 Escopo inicial

- tarefa em foco;
- três compromissos do Meu Dia;
- iniciar, pausar, trocar e concluir foco;
- prazo e bloqueio;
- próxima ação permitida;
- abrir o recurso correspondente no Pareto;
- indicador discreto de tarefa devolvida ou aguardando revisão.

### 10.2 Regras

- mesma autenticação;
- mesmo `/access/me`;
- mesmas APIs;
- nenhum banco local como fonte de verdade;
- cache local apenas para resiliência;
- nenhuma ação que o frontend principal negaria;
- atualizações otimistas reversíveis;
- funcionamento degradado quando offline;
- atualização silenciosa, logs e assinatura do executável.

### 10.3 Adiado para depois do MVP

- administração de responsabilidades;
- criação de board;
- edição financeira;
- aprovações críticas;
- configuração de integrações;
- automações autônomas por IA.

### 10.4 Critério de aceite

- marcar no widget reflete imediatamente no frontend;
- mudar o acesso no Pareto muda o widget;
- tarefa privada não vaza em notificação ou cache;
- duas sessões não corrompem o estado de foco;
- widget indisponível não impede o uso do site.

## 11. Estratégia de testes

### Backend

- testes unitários do resolvedor;
- matriz parametrizada de pessoa/time/responsabilidade/função;
- isolamento entre empresas;
- cobertura expirada/ativa;
- autoridade por time;
- autoaprovação;
- transições de workflow;
- concorrência e idempotência;
- auditoria;
- testes de todos os endpoints mutáveis.

### Frontend

- loading, forbidden, read-only e allowed;
- menu e URL direta;
- botões omitidos/bloqueados;
- mudança de acesso em sessão;
- erro 403 após atualização otimista;
- paridade desktop/mobile/paleta;
- acessibilidade por teclado e leitor de tela.

### Fluxos ponta a ponta

- administrador configura uma pessoa;
- pessoa executa responsabilidade;
- supervisor delega e aprova;
- pessoa sem responsabilidade é bloqueada;
- cobertura de férias assume parte do trabalho;
- cobertura expira automaticamente;
- ação aparece na auditoria;
- widget e frontend mantêm paridade.

## 12. Observabilidade e rollback

Criar métricas por domínio:

- decisões permitidas e negadas;
- divergências entre legado e novo motor;
- 403 por rota/ação;
- falhas de resolução;
- tarefas sem contexto;
- tempo até atribuição;
- tempo em revisão;
- taxa de rejeição/reabertura;
- uso de cobertura;
- ações de IA aceitas e descartadas.

Rollback por domínio:

1. desligar o enforcement novo daquele domínio;
2. manter os dados e eventos criados;
3. voltar temporariamente ao legado;
4. corrigir a regra;
5. reativar observação antes de voltar a bloquear.

Nenhum rollback deve apagar atribuições, decisões ou auditoria.

## 13. Ordem concreta dos primeiros trabalhos

Esta é a fila recomendada para começar a implementação:

1. Testes de contrato para nomes de permissão frontend/backend.
2. Estado de implementação das capacidades (`planned/shadow/enforced/retired`).
3. Bloqueio de capacidades não implementadas no administrador.
4. Contrato consolidado de `/organization/access/me`.
5. `require_capability` no backend.
6. `useEffectiveAccess`, `AccessBoundary` e `ForbiddenState` no frontend.
7. Catálogo único de navegação.
8. `TeamFunctionAssignment` e migração de funções atuais.
9. Nova tela simples Pessoa → Times → Função → Responsabilidades.
10. Normalização dos responsáveis de tarefa.
11. Delegação de tarefa com auditoria.
12. Aprovação/rejeição/reabertura de tarefa.
13. Fila da Supervisão.
14. Piloto com usuários reais.
15. Migração do Financeiro (lote 4A iniciado; validar com usuários reais).

## 14. Pontos de validação com o usuário

Não é necessário interromper a implementação a cada detalhe. Existem quatro
gates que merecem validação explícita:

1. **Após Fase 0:** nomes finais das responsabilidades e ações sensíveis.
2. **Após Fase 2:** experiência de administração com uma pessoa real em vários
   times.
3. **Após Fase 3:** fluxo completo de execução e supervisão em Tarefas.
4. **Após Fase 5:** refinamento do uso real antes de fechar o escopo do widget.

Fora desses gates, decisões técnicas compatíveis com este plano podem avançar
sem depender de preenchimento manual ou novas definições do usuário.

## 15. Definição de pronto do projeto

O ataque estará concluído quando:

- o administrador configurar pessoas sem entender slugs, scopes ou papéis;
- cada pessoa tiver função por time e responsabilidades claras;
- nenhuma ação operacional depender apenas de menu escondido;
- Supervisão produzir efeito real no fluxo;
- domínios sensíveis tiverem aprovação e segregação quando necessário;
- frontend, API e widget apresentarem a mesma decisão;
- a navegação representar os processos da empresa;
- cobertura de ausência distribuir atividades entre várias pessoas;
- o contexto estruturado reduzir a necessidade de IA;
- a IA usar somente contexto mínimo e ações permitidas;
- todas as decisões importantes forem auditáveis e reversíveis.
