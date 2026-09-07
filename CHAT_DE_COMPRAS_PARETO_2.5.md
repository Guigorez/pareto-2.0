# Chat de Compras — Pareto 2.5

Data de transição: 07/09/2026  
Status: desenvolvimento do chat encerrado nesta frente; não aprovado ainda como entrega final de produção.

## Contexto

O Pareto ganhou um chat vinculado a cada operação de Compras/Importação. A intenção é registrar decisões, alertas e contexto operacional diretamente na operação, sem tentar substituir Teams ou WhatsApp.

O desenho de infraestrutura permanece propositalmente simples para o porte atual: API, banco de dados e WebSocket em memória. Para a previsão de até 20 pessoas simultâneas, não há necessidade atual de Redis, filas, microserviços ou Elixir. Essa escolha pressupõe uma única instância/processo responsável pelo hub de WebSocket; essa condição precisa ser conferida na implantação.

O chat não deve ser expandido agora para um canal geral de Tarefas. Caso seja útil no futuro, o caminho recomendado são comentários vinculados a cada tarefa — voltados a evidências, decisões e aprovações — depois que Compras estiver estável.

## O que foi construído

- Conversa em tempo real por operação, com categorias, contagem, presença, edição e exclusão.
- Reconexão com heartbeat, timeout de autenticação e atualização visual do estado de conexão.
- Identidade de autor por ID, incluindo nome e foto do perfil, com fallback visual por iniciais.
- Perfis sincronizados entre autenticação e base interna, com tratamento de falhas parciais.
- Datas serializadas em UTC e janela de edição no cliente e no servidor.
- Menções, notificações individuais e link para abrir a operação correspondente.
- Paginação de histórico e adaptação da antiga aba de notas para usar a interface de chat atual.
- Idempotência de envio por `client_id`, com migrações para dados e índices associados.

Os documentos técnicos e o histórico de revisão estão na raiz:

- [PLANO_CHAT_COMPRAS.md](PLANO_CHAT_COMPRAS.md)
- [CORRECOES_E_PENDENCIAS_CHAT_COMPRAS.md](CORRECOES_E_PENDENCIAS_CHAT_COMPRAS.md)
- [PLANO_DE_ATAQUE_CHAT_COMPRAS.md](PLANO_DE_ATAQUE_CHAT_COMPRAS.md)
- [O_QUE_FOI_FEITO_CHAT_COMPRAS.md](O_QUE_FOI_FEITO_CHAT_COMPRAS.md)

## Estado de validação conhecido

Foram registrados 18 testes de backend aprovados e verificação de tipos do frontend sem erros. Essas evidências são úteis, mas não equivalem à aprovação completa: parte dos cenários usa objetos simulados e ainda faltam provas de navegador, concorrência real, permissões efetivas e implantação.

Não afirmar que o chat está “100% pronto” antes de concluir e registrar os itens abaixo.

## Pendências obrigatórias antes de produção

### 1. Corrigir a autorização real de conexões abertas

A checagem de acesso precisa negar a conexão quando a permissão não existe ou não pode ser confirmada. Hoje há retornos permissivos após uma decisão negativa ou erro de resolução. A revogação deve acontecer em prazo absoluto, sem ser adiada por pings ou tráfego contínuo.

Aceite: remover a permissão de uma conta durante uma conexão aberta, confirmar encerramento dentro do prazo definido e rejeitar nova conexão.

### 2. Recuperar todas as mudanças após queda de conexão

A reconexão não pode depender apenas das últimas 50 mensagens. Ela precisa convergir criações, edições e exclusões, inclusive quando a alteração ocorreu fora da página visível ou quando chegam mais de 50 mensagens durante a queda.

Aceite: desconectar um cliente, criar, editar e excluir mensagens em outro, reconectar e confirmar que ambos chegam ao mesmo estado, sem lacunas ou mensagens ressuscitadas.

### 3. Proteger o estado da interface contra respostas atrasadas

Consultas iniciais, recuperação, páginas anteriores, contagens e respostas de envio precisam respeitar a operação e a categoria atualmente abertas. Um resultado antigo não pode sobrescrever uma edição recente, inserir dados de outra operação ou restaurar uma mensagem excluída.

Aceite: controlar a ordem de respostas de rede, trocar rapidamente operação e categoria e confirmar que cada tela permanece consistente.

### 4. Preservar a identidade das menções

O editor deve manter o ID da pessoa escolhida, e não deduzir destinatários pelo texto `@Nome`. Isso é essencial para homônimos e para nomes que se sobrepõem, como “Ana” e “Ana Paula”.

Aceite: mencionar dois homônimos, separadamente e juntos, editar o conteúdo e confirmar que apenas os IDs selecionados recebem as notificações.

### 5. Evitar perda de rascunhos em respostas de envio

Uma resposta atrasada não pode apagar texto digitado depois nem inserir uma mensagem na operação errada. A tentativa deve carregar operação, revisão do rascunho, categoria e destinatários; a chave idempotente só deve ser reutilizada ao repetir exatamente a mesma tentativa.

Aceite: enviar uma mensagem, alterar o rascunho antes da resposta, trocar de operação e repetir tentativa com resposta perdida sem duplicar nem apagar texto novo.

## Próximos passos sugeridos

1. Executar os cinco ataques descritos em [PLANO_DE_ATAQUE_CHAT_COMPRAS.md](PLANO_DE_ATAQUE_CHAT_COMPRAS.md), na ordem indicada.
2. Adicionar testes de frontend para eventos em tempo real, respostas fora de ordem, troca de operação e preservação de rascunho.
3. Testar a autorização real, sem substituir a função de decisão por mocks.
4. Validar as migrações em um banco representativo, inclusive duplicatas antigas e a restrição única de idempotência.
5. Confirmar que a implantação usa uma única instância/processo enquanto o WebSocket continuar em memória.
6. Realizar teste manual com duas contas de permissões distintas e teste real com 20 conexões, incluindo envio, queda, reconexão e revogação de acesso.
7. Aplicar as migrações e publicar pelo fluxo autorizado; registrar versão, resultado da verificação pós-publicação e eventual plano de recuperação.
8. Atualizar os documentos acima distinguindo claramente: implementado localmente, testado automaticamente, testado em navegador e validado em produção.

## Critério de encerramento

O chat pode ser considerado pronto quando os cinco bloqueios forem resolvidos, seus testes de aceite passarem e houver evidência de migração aplicada, teste real de permissões/conexões e verificação após publicação. A decisão deve ser baseada nessas evidências, não apenas em compilação sem erros ou em testes simulados.

## Visão posterior ao Chat de Compras

Depois da estabilização, avaliar comentários contextuais em tarefas e outros recursos do Pareto somente quando houver necessidade operacional clara. O valor deve estar em reter decisões no objeto de trabalho; conversas gerais continuam melhor atendidas por Teams e WhatsApp.

---

Obrigado pela parceria nesta etapa. Até a próxima, amigo.
