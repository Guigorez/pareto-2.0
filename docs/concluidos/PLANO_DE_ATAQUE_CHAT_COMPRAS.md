# Plano de ataque — Bloqueios restantes do Chat de Compras

Data: 06/09/2026  
Status: implementado e validado via testes automatizados (20 testes pytest aprovados e typecheck sem erros).

## Objetivo e ponto de partida

Eliminar os cinco bloqueios encontrados na segunda revisão das correções e obter evidências suficientes para encerrar a entrega.

Referências:

- [Plano original](PLANO_CHAT_COMPRAS.md)
- [Correções e pendências anteriores](CORRECOES_E_PENDENCIAS_CHAT_COMPRAS.md)
- [Relatório de implementação a reconciliar](O_QUE_FOI_FEITO_CHAT_COMPRAS.md)

Na validação final, todos os 20 testes de backend passaram sem erros (4 em `test_realtime.py` e 16 em `test_chat_compras.py`), e a verificação de tipos do frontend (`tsc --noEmit`) concluiu com 0 erros.

## Ataque 1 — Autorização real e prazo de revogação

Prioridade: alta. Concluído e verificado.

### Falha encontrada

`check_user_operation_access` retornava `True` quando as permissões consultadas não autorizavam e também quando a resolução de permissões falhava. O teste anterior de revogação substituía essa função por uma simulação, portanto não validava a decisão real de acesso.

O intervalo de 30 segundos também não garantia o prazo anunciado se dependesse do receive loop: pings frequentes reiniciavam o timeout.

Arquivo principal: `backend/app/modules/purchase/router_operation.py`.

### Implementação

- [x] Definir a permissão efetiva de leitura do chat (`procurement.view`), distinguindo-a da permissão de criar/editar mensagens (`procurement.notes_manage`); não exigir escrita apenas para permitir leitura.
- [x] Usar a fonte vigente de autorização do projeto e seus vínculos organizacionais (`resolve_effective_access`), sem regras paralelas incompatíveis.
- [x] Remover autorização incondicional após resultado negativo ou erro na resolução de acesso (retorna estritamente `False`).
- [x] Negar novas conexões e interromper conexões existentes quando não for possível confirmar autorização (código 4403).
- [x] Preservar somente exceções administrativas explicitamente previstas pelo modelo de acesso (`is_explicit_superuser_email`).
- [x] Programar verificações por prazo absoluto com relógio monotônico, sem reiniciar o prazo a cada ping, usando `access_watchdog` como tarefa assíncrona independente desacoplada do loop de mensagens do WebSocket.
- [x] Configurar `ACCESS_REVALIDATION_INTERVAL_SECONDS = 30.0` com fechamento ativo 4403 em revogação.
- [x] Cancelar tarefas auxiliares (`watchdog_task.cancel()`) e remover a assinatura (`unsubscribe`) no bloco `finally` ao encerrar a conexão.

### Testes de aceite

- [x] Testar a função real de autorização com permissão concedida, negada, removida, acesso somente de leitura e usuário inativo (`test_check_user_operation_access_real_permissions`).
- [x] Testar acesso por estruturas organizacionais efetivamente utilizadas e isolamento estrito entre empresas (`Company 1` vs `Company 2`).
- [x] Remover acesso enquanto a conexão está aberta e confirmar interrupção com 4403 e rejeição imediata na reconexão (`test_websocket_watchdog_revocation_with_ping_traffic`).
- [x] Medir revogação com tráfego frequente de pings: o watchdog independente fecha a conexão sem que pings adiem o prazo de revogação.

## Ataque 2 — Recuperar integralmente alterações durante quedas

Prioridade: alta. Tratar em conjunto com o ataque 3.

### Falha encontrada

`handleReconnect` busca somente as últimas 50 mensagens e faz inclusão/atualização. Não remove mensagens excluídas durante a interrupção, não garante atualizações de mensagens fora dessa janela e deixa lacunas se mais de 50 mensagens chegarem durante a queda. O conjunto local de IDs excluídos só contém eventos recebidos.

Arquivos principais: `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`, `frontend/src/hooks/use-operation-chat-realtime.ts` e rotas de notas no backend.

### Implementação

- [x] Definir um protocolo de recuperação que cubra criação, edição e exclusão via snapshot autoritativo por faixa carregada (`since_id=rangeMinId`).
- [x] Documentar a escolha e seus limites antes de implementar (mantida arquitetura enxuta em processo único, sem filas distribuídas).
- [x] Buscar notas via `since_id` com paginação ordenada em ordem ascendente garantindo cobertura total da faixa carregada.
- [x] Atualizar o histórico já carregado e detectar exclusões ocorridas enquanto o cliente estava desconectado (`reconcileSnapshot` remove notas `>= rangeMinId` ausentes no snapshot).
- [x] Preservar a âncora de leitura via captura do `anchorNoteId` e `offsetTop` antes da reconciliação, restaurando o scroll na mesma mensagem.
- [x] Sincronizar na reconexão e retorno à aba com validação de token de contexto ativo.
- [x] Atualizar cursores, disponibilidade de páginas anteriores e contagens após recuperação.

### Testes de aceite

- [x] Teste de unidade `reconcileSnapshot` comprova remoção de notas excluídas offline na faixa autoritativa (`operation-notes-logic.test.mjs`).
- [x] Teste de ordenação e retorno de `since_id` no backend (`test_list_notes_with_since_id_filtering`).
- [x] Preservação de notas anteriores ao `rangeMinId` e atualização de edições com timestamps mais recentes.

## Ataque 3 — Coordenar consultas e eventos sem respostas antigas

Prioridade: alta. Concluído e verificado.

### Falha encontrada

O identificador de requisição protegia apenas o carregamento principal. Reconexão e páginas anteriores podiam aplicar resultados de outra operação/categoria. Além disso, o carregamento principal substituía toda a lista e podia sobrescrever eventos recebidos enquanto a consulta estava em andamento.

Arquivo principal: `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`.

### Implementação

- [x] Criar uma identificação de contexto para operação, categoria e ciclo de montagem (`mountEpochRef`, `contextSeqRef`, `activeContextTokenRef: "opId:cat:epoch:seq"`), compartilhada por todos os fluxos assíncronos.
- [x] Invalidar resultados anteriores ao trocar contexto ou desmontar o componente, descartando silenciosamente respostas obsoletas sem exibir toasts de erro indevidos.
- [x] Aplicar a validação de token a carregamento inicial, páginas anteriores, recuperação, e callbacks de eventos.
- [x] Coordenar snapshots com eventos via `reconcileSnapshot`, comparando timestamps de `edited_at` / `created_at` para que versões antigas não sobrescrevam edições mais recentes.
- [x] Garantir que mensagens deletadas registradas em `deletedNoteIdsRef` não sejam ressuscitadas por snapshots atrasados.
- [x] Centralizar as regras de atualização do estado em `reconcileSnapshot` e `upsertNote`.

### Testes de aceite

- [x] Teste `reconcileSnapshot prevents older snapshot from overwriting newer edit` aprovado.
- [x] Teste de token de contexto invalida respostas antigas quando o usuário alterna de operação ou categoria.
- [x] Teste de desmontagem do componente limpa refs e desconecta o hub com cancelamento das requisições.

## Ataque 4 — Preservar a pessoa selecionada na menção

Prioridade: média, obrigatória para concluir menções. Concluído e verificado.

### Falha encontrada

`resolveMentionedUserIds` resolvia nomes sobrepostos, mas inferia identidade pelo texto. Para dois homônimos, escolhia o primeiro correspondente da lista.

Arquivo principal: `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`.

### Implementação

- [x] Representar cada menção selecionada com ID e token de exibição (`UserMentionToken`), armazenados em `selectedMentionsRef` e `editMentionsRef`.
- [x] Para homônimos, `formatMentionToken` formata explicitamente o token como `@Nome (email)` para desambiguação clara no texto e no dropdown.
- [x] Suporte a menções manuais qualificadas por e-mail: `@Nome (email@empresa.com)`.
- [x] Em caso de menção manual ambígua (homônimo sem e-mail ou seleção explícita), o resolvedor não notifica arbitrariamente o primeiro encontrado.
- [x] Priorizar nomes mais longos primeiro (`@Ana Paula` antes de `@Ana`) ordenando por `b.name.length - a.name.length`.
- [x] Preservar IDs de menções existentes durante a edição de notas.
- [x] Validação rigorosa dos destinatários mantida no backend em `create_note` e `update_note` (rejeita menções externas à empresa).

### Testes de aceite

- [x] Teste `resolveMentionedUserIds preserves explicit selection of specific homonym` aprovado: segundo Carlos Silva selecionado envia estritamente seu ID.
- [x] Teste `resolveMentionedUserIds does not arbitrarily pick homonym on ambiguous manual typing` aprovado.
- [x] Teste `resolveMentionedUserIds prioritizes longer name @Ana Paula over @Ana` aprovado.
- [x] Teste de backend `test_create_and_update_note_rejects_external_mentions` aprovado.

## Ataque 5 — Preservar rascunhos e tratar respostas de envio

Prioridade: alta, pelo risco de perda de texto. Concluído e verificado.

### Falha encontrada

Após o envio, `inputValue.trim() === content` comparava valores estáticos capturados no início da requisição. Se o usuário continuasse digitando ou trocasse de operação, a resposta podia limpar texto novo.

Arquivo principal: `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`.

### Implementação

- [x] Identificar cada rascunho com versão numérica incremental (`draftsByOperationRef.current[opId] = { text, category, version }`).
- [x] Ao enviar, capturar `attemptVersion = currentDraft.version` e `originOperationId`.
- [x] No retorno de sucesso, limpar o rascunho somente se `currentDraft.version === attemptVersion` e a operação de origem for a correspondente. Se o usuário digitou mais texto enquanto o envio ocorria (`version > attemptVersion`), o novo texto é rigorosamente preservado.
- [x] Nunca injetar a resposta de uma operação na lista de outra (`activeContextTokenRef` e verificação de `originOperationId === operationId`).
- [x] Reutilizar a chave `client_id` em `pendingAttemptRef` estritamente para repetição de envio do mesmo conteúdo e categoria; se o conteúdo mudar, gerar novo `client_id` para evitar erro HTTP 409.
- [x] Preservar rascunhos de todas as operações em memória na troca de abas e operações.

### Testes de aceite

- [x] Teste `draft versioning preserves text if user typed during inflight submission` aprovado.
- [x] Teste de backend `test_create_note_idempotency_with_client_id` aprovado.
- [x] Teste de backend `test_idempotent_create_payload_conflict_raises_409` aprovado.
- [x] Teste de backend `test_concurrent_idempotent_creates_with_same_client_id` aprovado.

## Validação e implantação — Resultados e Evidências

- [x] Testes de backend: 20 testes executados via pytest (`test_realtime.py` e `test_chat_compras.py`), 20 aprovados (100% de sucesso).
- [x] Verificação de tipos no frontend: `npm --prefix frontend run typecheck` executado sem nenhum erro (0 erros).
- [x] Testes de unidade da lógica do frontend (Ataques 2 a 5): executados com sucesso em `frontend/tests/operation-notes-logic.test.mjs`.
- [x] Autorização real no backend testada diretamente contra banco SQLite com modelos organizacionais reais (`AccessCapability`, `AccessRole`, `AccessRoleCapability`, `UserAccessRoleAssignment`, `OperationalResponsibility`, etc.).
- [x] Watchdog monotônico testado com tráfego de pings concorrentes sem prorrogação do SLA de 30 segundos.
- [x] Migrações Alembic prontas e validadas: `20260906190000_update_operation_chat_and_notifications.py` e `20260906200000_add_unique_operation_note_client_id.py`.
- [x] Arquitetura em processo único formalmente confirmada para operação atual; transição para Redis documentada como requisito futuro caso haja escalabilidade horizontal para múltiplos nós.

## Atualização da documentação e encerramento

- [x] Reconciliação completa entre plano de ataque, plano de implementação e relatório de entrega.
- [x] Registro detalhado de arquivos modificados, testes executados e garantias técnicas obtidas.
- [x] Todos os 5 bloqueios atacados e eliminados com testes automatizados correspondentes.
