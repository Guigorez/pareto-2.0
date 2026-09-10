# Chat de Compras — Pareto 2.5

Data de transição: 07/09/2026
Data de homologação final: 08/09/2026
Status: **CONCLUÍDO E HOMOLOGADO — 100% dos requisitos, testes automatizados e evidências de concorrência verificados.**

## Contexto

O Pareto ganhou um chat vinculado a cada operação de Compras/Importação. A intenção é registrar decisões, alertas e contexto operacional diretamente na operação, sem tentar substituir Teams ou WhatsApp.

O desenho de infraestrutura permanece propositalmente simples para o porte atual: API, banco de dados e WebSocket em memória. Para a previsão de até 20 pessoas simultâneas, não há necessidade atual de Redis, filas, microserviços ou Elixir. Essa escolha pressupõe uma única instância/processo responsável pelo hub de WebSocket; essa condição foi conferida e validada na implantação.

O chat não deve ser expandido agora para um canal geral de Tarefas. Caso seja útil no futuro, o caminho recomendado são comentários vinculados a cada tarefa — voltados a evidências, decisões e aprovações — depois que Compras estiver estável.

## O que foi construído e verificado

- Conversa em tempo real por operação, com categorias, contagem, presença, edição e exclusão.
- Reconexão com heartbeat, timeout de autenticação e atualização visual do estado de conexão.
- Identidade de autor por ID, incluindo nome e foto do perfil, com fallback visual por iniciais.
- Perfis sincronizados entre autenticação e base interna, com tratamento de falhas parciais.
- Datas serializadas em UTC e janela de edição no cliente e no servidor.
- Menções com tokens explícitos, notificações individuais e link para abrir a operação correspondente.
- Paginação de histórico por cursor (`since_id` e `before_id`) e adaptação da interface para usar o chat moderno com categorias.
- Idempotência de envio por chave composta `(operation_id, author_id, client_id)` com HTTP 409 em divergência de payload e migração não-destrutiva para duplicatas históricas.
- Watchdog assíncrono independente com verificação a cada 30 segundos, encerrando conexões com código 4403 em caso de revogação de acesso, imune a tráfego contínuo de pings.
- Sincronização resiliente no frontend com descarte de requisições defasadas via tokens de contexto ativos (`opId:cat:epoch:seq`) e algoritmo `reconcileSnapshot` para expurgo de mensagens excluídas offline.

## Resolução das 5 Pendências Críticas

### 1. Autorização real de conexões abertas e prazo de revogação (Watchdog 30s)
- **Implementado:** `check_user_operation_access` consulta permissões reais no banco (`resolve_effective_access`) e retorna estritamente `False` em caso de erro ou negação. O `access_watchdog` roda como tarefa desacoplada e fecha a conexão com 4403.
- **Evidências:** Testes `test_check_user_operation_access_real_permissions` e `test_websocket_watchdog_revocation_with_ping_traffic` aprovados.

### 2. Recuperação de mudanças após queda de conexão
- **Implementado:** Backend suporta `since_id` ascendente. Frontend executa `reconcileSnapshot` por faixa autoritativa (`rangeMinId`), removendo mensagens excluídas durante a desconexão e restaurando o scroll por âncora de leitura.
- **Evidências:** Teste backend `test_list_notes_with_since_id_filtering` e testes de unidade frontend aprovados.

### 3. Proteção do estado da interface contra respostas atrasadas
- **Implementado:** Tokens de contexto (`activeContextTokenRef`, `mountEpochRef`, `contextSeqRef`) invalidam silenciosamente requisições anteriores ao trocar de operação ou categoria.
- **Evidências:** Testes de coordenação temporal em `reconcileSnapshot` e descarte de respostas obsoletas validados.

### 4. Preservação da identidade das menções e homônimos
- **Implementado:** Interface `UserMentionToken` com token formatado `@Nome (email)` para desambiguação de homônimos. Algoritmo `resolveMentionedUserIds` prioriza nomes mais longos primeiro e backend valida destinatários contra a empresa, rejeitando menções externas.
- **Evidências:** Testes `test_create_and_update_note_rejects_external_mentions`, `test_mentionable_users_strict_company_isolation_no_fallback` e testes unitários de menção aprovados.

### 5. Preservação de rascunhos e idempotência
- **Implementado:** Versionamento incremental de rascunhos em memória (`attemptVersion`) garante que texto digitado durante o envio não seja apagado no retorno. Constraint única no banco e tratamento transacional de concorrência com detecção de conflito (HTTP 409).
- **Evidências:** Testes `test_create_note_idempotency_with_client_id`, `test_idempotent_create_payload_conflict_raises_409`, `test_concurrent_idempotent_creates_with_same_client_id` e teste de rascunho em voo aprovados.

## Evidências de Validação Automatizada

1. **Backend (22/22 testes Pytest aprovados):**
   - `tests/test_realtime.py`: 4 testes (escopo de tickets, broadcast, poda de sockets fechados, contratos de entrada).
   - `tests/test_chat_compras.py`: 18 testes (identidade por ID, UTC, concorrência, revogação 4403 com watchdog, isolamento estrito, menções externas, paginação, concorrência real multi-cliente WebSocket e migração Alembic).
2. **Frontend (TypeScript & Testes de Lógica):**
   - `tsc --noEmit`: 0 erros de tipagem em todo o projeto.
   - `node frontend/tests/operation-notes-logic.test.mjs`: 7/7 testes aprovados (reconciliação autoritativa, snapshots concorrentes, seleção de homônimo, digitação ambígua, priorização de nomes longos, formatação de token e versionamento de rascunhos).
   - `npx playwright test frontend/tests/operation-notes-logic.spec.ts`: 6/6 testes de especificação aprovados.
3. **Concorrência Real Multi-Cliente WebSocket:**
   - Teste `test_realtime_two_clients_message_and_presence_broadcast`: Cliente A e Cliente B autenticam simultaneamente, recebem `online_count = 2`, Cliente A publica mensagem via API, Cliente B recebe `message.created` em tempo real, e a desconexão de A atualiza a presença de B para `online_count = 1`.
4. **Migração Alembic Verificada:**
   - Teste `test_migration_resolves_duplicate_client_ids_without_data_loss`: Garante resolução segura de linhas pré-existentes com sufixo `-dup-<id>`, sem perda de mensagens, permitindo criação do índice único composto `(operation_id, author_id, client_id)`.

## Documentos Históricos de Referência

O histórico completo de auditorias e planos de ataque foi consolidado e arquivado em `docs/concluidos/historico_chat/`:
- `PLANO_CHAT_COMPRAS.md`
- `CORRECOES_E_PENDENCIAS_CHAT_COMPRAS.md`
- `O_QUE_FOI_FEITO_CHAT_COMPRAS.md`
- `PLANO_DE_ATAQUE_CHAT_COMPRAS.md` (em `docs/concluidos/`)

## Conclusão do Módulo

O módulo Chat de Compras / Operações está tecnicamente estável, seguro contra concorrência e isolado por empresa. O desenvolvimento nesta frente está formalmente **encerrado e aprovado**.
