# Chat de Compras — Correções e pendências

Data da revisão: 06/09/2026  
Status: entrega ainda não aprovada para encerramento.

Referências: [plano de implementação](PLANO_CHAT_COMPRAS.md) e [relatório da implementação](O_QUE_FOI_FEITO_CHAT_COMPRAS.md).

## Resultado da revisão

As melhorias implementadas são reais, mas a declaração de conclusão integral no plano e no relatório não corresponde às pendências encontradas no código. Este documento registra as correções e evidências necessárias para encerrar a entrega; não declara que elas já foram executadas.

Validações repetidas nesta revisão:

- Backend: `tests/test_realtime.py` e `tests/test_chat_compras.py` — 12 testes aprovados, 14 avisos de descontinuação.
- Frontend: `npm run typecheck` — concluído sem erros.
- Confirmados no código: autoria por ID, resolução de nome e foto pelo cadastro interno, datas UTC, salvamento de perfil aguardando resposta, notificações individuais e heartbeat com timeout.

Limitações: os testes atuais não comprovam concorrência real, reconexão ponta a ponta, revogação de acesso ou implantação. O teste de 20 conexões utiliza objetos simulados em memória; o teste de idempotência faz envios sequenciais.

## 1. Revogação de acesso durante a conexão — Alta prioridade

**Problema:** a revalidação verifica se a operação pertence à empresa, mas não verifica se o usuário continua autorizado. Retirar o acesso pode não interromper o recebimento de eventos.

Referência: `backend/app/modules/purchase/router_operation.py`, revalidação em `operation_notes_websocket` e helper `_require_company_operation`.

- [ ] Revalidar a identidade e os vínculos/permissões efetivos do usuário, usando a fonte de autorização vigente no projeto.
- [ ] Encerrar e remover a conexão quando o acesso deixar de ser permitido.
- [ ] Definir e documentar o prazo máximo de revogação, incluindo efeitos de cache.
- [ ] Garantir que a verificação não dependa de o cliente enviar uma mensagem específica.

**Aceite:** com duas contas, remover o acesso de uma delas durante uma conexão aberta; comprovar que ela deixa de receber eventos dentro do prazo definido e não consegue reconectar. Testar empresas e operações distintas.

## 2. Sincronização e respostas atrasadas — Alta prioridade

**Problema:** `loadNotes` substitui toda a lista sem proteção contra respostas antigas. Uma consulta pode sobrescrever eventos recentes ou devolver mensagens da operação/categoria anterior. A reconexão também substitui páginas já carregadas pelas últimas 50 mensagens.

Referência: `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`, `loadNotes`, `loadOlderNotes` e `handleReconnect`.

- [ ] Invalidar respostas de contextos anteriores ao trocar operação/categoria ou desmontar o componente.
- [ ] Coordenar consultas e eventos para impedir que snapshots antigos sobrescrevam criações, edições ou exclusões recentes.
- [ ] Sincronizar também na conexão inicial, cobrindo o intervalo entre a consulta e a assinatura dos eventos.
- [ ] Recuperar alterações ocorridas na interrupção sem descartar silenciosamente o histórico carregado e a posição de leitura.
- [ ] Revisar callbacks de conexão e contagens para não aplicarem resultados a um contexto diferente.

**Aceite:** atrasar artificialmente respostas, trocar rapidamente operação/categoria e criar/editar/excluir mensagens durante consultas e quedas. Após sincronizar, todas as telas devem convergir sem ressuscitar exclusões ou misturar operações. Testar com mais de 50 mensagens carregadas.

## 3. Idempotência e preservação do texto — Alta prioridade

**Problema:** consultar e depois inserir sem restrição de unicidade permite duplicatas em requisições concorrentes. No cliente, o mesmo `client_id` é reaproveitado após falha mesmo se o usuário alterar o texto; se a primeira mensagem tiver sido salva, a nova tentativa pode retornar a mensagem antiga e limpar o texto novo.

Referências:

- `backend/app/modules/purchase/router_operation.py`, `create_note`.
- `backend/app/modules/purchase/models.py`, `OperationNote.client_id`.
- `backend/alembic/versions/20260906190000_update_operation_chat_and_notifications.py`.
- `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`, `pendingClientIdRef` e `submitMessage`.

- [ ] Definir o escopo da chave de idempotência, incluindo operação e autor.
- [ ] Garantir unicidade no banco e tratar conflitos concorrentes de forma transacional.
- [ ] Verificar dados existentes antes de adicionar a restrição; não apagar mensagens automaticamente para resolver conflitos.
- [ ] Vincular a chave a uma tentativa com conteúdo, categoria e menções definidos.
- [ ] Reutilizar a chave somente ao repetir a mesma tentativa; tratar mudanças de conteúdo explicitamente.
- [ ] Não limpar texto novo ou rascunho de outra operação quando uma resposta antiga chegar.

**Aceite:** disparar requisições simultâneas com a mesma chave no banco representativo da implantação e obter um único registro. Simular gravação concluída com resposta perdida, repetir o envio e alterar o texto entre tentativas. Nenhum texto novo pode desaparecer silenciosamente.

## 4. Isolamento e validação dos destinatários — Alta prioridade

**Problema:** se não houver vínculos diretos em `user_companies`, a lista de menções retorna todos os usuários, sem filtro por empresa. Criar e editar mensagens também não validam se os IDs enviados são destinatários permitidos.

Referência: `backend/app/modules/purchase/router_operation.py`, `list_mentionable_users`, `create_note` e `update_note`.

- [ ] Remover o fallback que retorna todos os usuários.
- [ ] Resolver destinatários pela estrutura vigente de vínculos e permissões, incluindo acesso por equipe quando aplicável.
- [ ] Validar no servidor os IDs mencionados na criação e edição, independentemente da lista apresentada no navegador.
- [ ] Definir tratamento consistente para destinatário inexistente, removido ou sem acesso.
- [ ] Manter deduplicação de destinatários e notificações individuais.

**Aceite:** testar empresa sem vínculos diretos, acesso somente por equipe, usuário de outra empresa e requisição manipulada com IDs não permitidos. Não expor a lista global nem gerar notificações indevidas.

## 5. Menções de usuários homônimos — Prioridade média

**Problema:** a autoria foi corrigida, mas as menções ainda são reconstruídas por busca textual de `@nome`. Pessoas com nomes iguais podem receber notificações juntas; nomes que são prefixos de outros também precisam ser testados.

Referência: `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx`, construção de `mentionedIds` e `editMentionedIds`.

- [ ] Preservar o ID da pessoa escolhida no seletor de menções.
- [ ] Separar a identidade da menção do texto usado para exibi-la.
- [ ] Manter essa associação ao editar, remover ou copiar texto; definir o comportamento de menções digitadas manualmente.
- [ ] Diferenciar homônimos no seletor com informação apropriada, como e-mail.

**Aceite:** selecionar apenas um de dois homônimos e comprovar que somente ele é notificado. Repetir na edição e ao remover uma menção. Testar nomes sobrepostos.

## 6. Paginação e duas interfaces de notas — Prioridade média

**Problemas:** os cabeçalhos `X-Has-More` e `X-Oldest-Id` não estão expostos pelo CORS, impedindo sua leitura pelo navegador quando frontend e API têm origens diferentes. A interface `OperationNotas` continua sem paginação e sem tempo real, embora a API agora limite a resposta padrão a 50 mensagens.

Referências:

- `backend/app/main.py`, configuração de `expose_headers`.
- `frontend/src/api/purchase.ts`, `getOperationNotesWithMeta`.
- `frontend/src/components/modules/purchases/OperationNotas.tsx`.
- `frontend/src/components/modules/purchases/OperationDetail.tsx`.

- [ ] Expor os cabeçalhos necessários ou retornar os metadados em um contrato que não dependa dessa exposição.
- [ ] Unificar as duas interfaces em um componente confiável ou adaptar explicitamente ambas à paginação e ao tempo real.
- [ ] Garantir acesso ao histórico completo pela aba aberta nas notificações.
- [ ] Conferir preservação de scroll, filtros e contagens com múltiplas páginas.
- [ ] Testar categorias antigas normalizadas por prefixo, alinhando filtros e contagens à categoria exibida.

**Aceite:** testar no navegador com frontend e API em origens diferentes, histórico acima de 50 mensagens e abertura pelo link da notificação. As interfaces devem permitir acessar o histórico e refletir eventos sem recarregamento manual.

## 7. Evidências de implantação e encerramento — Obrigatório para aceite

O relatório consultado não apresenta evidências suficientes dos itens abaixo, apesar de o plano marcá-los como concluídos. Ausência de evidência não prova que a ação não ocorreu; exige confirmação.

- [ ] Confirmar aplicação da migração no ambiente-alvo e os índices/colunas efetivamente presentes.
- [ ] Documentar estratégia de recuperação antes de novas alterações persistentes.
- [ ] Confirmar um único processo/instância enquanto a distribuição de eventos permanecer em memória.
- [ ] Registrar teste com duas contas reais, permissões diferentes e isolamento entre empresas.
- [ ] Testar 20 conexões reais simultâneas, incluindo autenticação, envio e reconexão; registrar latência, erros e convergência.
- [ ] Executar validação visual de perfil, fotos, nomes, datas, edição, histórico e falhas de conexão.
- [ ] Confirmar a versão publicada e executar verificação pós-publicação no fluxo autorizado do projeto.
- [ ] Reexecutar os testes de regressão e a verificação de tipos após as correções.
- [ ] Atualizar o plano e o relatório, reabrindo itens não comprovados e distinguindo implementação local de validação no ambiente publicado.

## Ordem sugerida

1. Corrigir revogação de acesso e isolamento de destinatários.
2. Corrigir sincronização, concorrência de envio e preservação de rascunhos.
3. Corrigir identidade das menções e completar paginação nas interfaces.
4. Executar testes de regressão, validação real e implantação autorizada.
5. Consolidar evidências e atualizar o status dos documentos.

## Critério final de aprovação

Encerrar somente após corrigir os problemas relevantes conhecidos e comprovar os cenários de aceite. Testes unitários aprovados e ausência de erros de tipos são necessários, mas não substituem testes de navegador, concorrência, acesso e implantação.

Este documento registra pendências; sua criação não altera o código, aplica migrações nem publica a aplicação. A expansão para comentários em Tarefas permanece fora desta correção e deve ser avaliada após estabilizar Compras.
