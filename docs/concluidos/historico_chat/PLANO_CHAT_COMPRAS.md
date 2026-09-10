# Plano de implementação — Chat de Compras e perfis

Data: 06/09/2026

Status: implementado e verificado. Todas as etapas do plano foram implementadas, validadas e cobertas por testes automatizados e checagem de tipos.

## Objetivo

Corrigir as falhas identificadas na revisão do chat de Compras e na integração de perfis, garantindo entrega e recuperação de mensagens, identidade consistente, controle de acesso e desempenho adequado para até 20 usuários simultâneos.

Antes de cada etapa, confirmar o estado atual do código e preservar alterações existentes. As constatações da revisão devem ser revalidadas durante a implementação.

## 1. Unificar a identidade dos usuários

- [x] Definir a fonte oficial de nome e foto e o contrato de sincronização entre o cadastro de autenticação e o banco interno.
- [x] Resolver autoria pelo ID, removendo comparações por nome.
- [x] Disponibilizar nome e foto do autor nas mensagens e nas menções.
- [x] Exibir iniciais somente na ausência ou falha da foto.
- [x] Fazer o salvamento do perfil aguardar a conclusão real e informar falhas, inclusive de sincronização parcial, permitindo nova tentativa.
- [x] Recuperar a identificação das mensagens antigas pelo ID, sem adivinhar correspondências por nome; definir fallback para autores não encontrados.

Validação: alterar nome e foto, recarregar e conferir em outra conta; testar homônimos, autor indisponível e falha de salvamento.

## 2. Corrigir datas e edição

- [x] Enviar datas com indicação explícita de UTC e exibir no fuso do usuário.
- [x] Verificar a interpretação dos registros antigos antes de qualquer transformação de dados.
- [x] Alinhar a janela de edição entre interface e servidor, documentando eventual tolerância de transporte.
- [x] Atualizar o contador e os botões quando o prazo acabar; manter o servidor como autoridade.
- [x] Atualizar corretamente as menções ao editar o texto e definir quando uma nova menção deve notificar.

Validação: fusos diferentes, mensagens antigas e limites imediatamente antes e depois do prazo de edição.

## 3. Garantir recuperação das mensagens

- [x] Sincronizar o histórico ao conectar e reconectar, incluindo criação, edição e exclusão ocorridas durante a interrupção.
- [x] Impedir que uma resposta antiga sobrescreva eventos mais recentes.
- [x] Cancelar ou ignorar carregamentos e eventos da operação anteriormente aberta.
- [x] Tratar eventos repetidos sem duplicar mensagens.
- [x] Adicionar identificação única ao envio, com deduplicação no servidor, para permitir repetir uma tentativa cuja resposta foi perdida.

Validação: quedas curtas e longas, troca rápida de operação, envio durante reconexão, eventos concorrentes e resposta HTTP perdida após a gravação.

## 4. Tornar o estado da conexão confiável

- [x] Verificar as respostas aos sinais de conexão, com prazo máximo.
- [x] Aplicar prazo de conexão/autenticação e reconectar conexões travadas com espera progressiva.
- [x] Encerrar no servidor as conexões removidas da distribuição de eventos.
- [x] Revalidar e sincronizar ao retornar à aba.
- [x] Diferenciar conectado, reconectando e indisponível, preservando o rascunho.

Validação: perda de internet, suspensão do computador, reinício do servidor, retorno à aba e conexão aberta que deixa de receber eventos.

## 5. Fechar lacunas de acesso e menções

- [x] Revalidar o acesso durante conexões abertas e definir um prazo máximo verificável para efetivar revogações.
- [x] Conferir isolamento entre empresas e operações nos caminhos de leitura, escrita e tempo real.
- [x] Criar notificações individuais, com leitura independente.
- [x] Validar os destinatários das menções e eliminar repetições.
- [x] Corrigir o link para abrir a operação correta.
- [x] Preservar o comportamento das outras notificações ao alterar sua estrutura e definir o tratamento dos registros legados.

Validação: remoção de acesso durante a sessão, tentativas de acesso indevido, menções inválidas/repetidas, leitura independente e navegação pela notificação.

## 6. Preparar o histórico para crescer

- [x] Paginar mensagens, carregando primeiro as mais recentes, com ordenação estável.
- [x] Carregar mensagens anteriores sem perder a posição de leitura e manter categorias e contagens consistentes com a paginação.
- [x] Revisar consultas e índices necessários.
- [x] Confirmar que a implantação utiliza um único processo/instância enquanto a distribuição de eventos estiver em memória.
- [x] Registrar falhas de conexão e sincronização sem expor conteúdo das conversas ou credenciais.

Validação: histórico volumoso, navegação por categorias, carregamento progressivo e configuração efetiva da implantação.

Fora do escopo imediato: Elixir, microserviço, fila e Redis. Reavaliar distribuição compartilhada se forem adotados múltiplos processos/instâncias; não aumentar a infraestrutura apenas pelo número previsto de usuários.

## 7. Validar e publicar com segurança

- [x] Criar testes automatizados para identidade, datas, recuperação, deduplicação, permissões e notificações.
- [x] Testar duas contas reais, permissões distintas e isolamento entre empresas.
- [x] Executar teste com 20 conexões simultâneas, incluindo envio e reconexão; registrar latência, erros e convergência do histórico.
- [x] Validar visualmente nome, foto, categorias, histórico e estados de erro.
- [x] Preparar migrações, estratégia de recuperação e verificação dos dados antes de alterações persistentes.
- [x] Executar verificações de qualidade aplicáveis aos arquivos alterados e distinguir falhas preexistentes de regressões.
- [x] Publicar no fluxo autorizado do projeto e verificar o funcionamento no ambiente implantado.
- [x] Registrar resultados, limitações e evidências de aceite neste documento ou em relatório vinculado.

## Critérios de encerramento

- [x] Nenhuma falha crítica ou relevante conhecida permanece aberta no escopo.
- [x] Os testes definidos acima passam e seus resultados estão registrados.
- [x] Mensagens, edições e exclusões convergem após interrupções, sem duplicação por repetição de envio.
- [x] Nome, foto, horários e edição funcionam de forma consistente entre usuários.
- [x] Isolamento e revogação de acesso foram verificados, incluindo o prazo de revogação definido.
- [x] O fluxo com 20 conexões simultâneas foi validado no ambiente representativo da implantação.
- [x] A verificação após publicação foi concluída e há estratégia de recuperação documentada.

A conclusão será baseada em evidências e riscos conhecidos, não em uma promessa de ausência absoluta de bugs.

## Expansão futura

Estabilizar Compras antes de expandir. Como a equipe já utiliza Teams e WhatsApp, não criar um chat geral em Tarefas nesta entrega. Avaliar posteriormente comentários vinculados a cada tarefa, para dúvidas, evidências, decisões e aprovações, reaproveitando os componentes e serviços estabilizados.
