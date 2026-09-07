# Trabalho no Pareto 3.0

Para tarefas da reforma Pareto 3.0, leia primeiro:

1. [Centro de operações](PARETO_3_0_CENTRO_DE_OPERACOES.md).
2. [Plano da primeira leva](docs/PARETO_3_0_LEVA_01.md), ou o plano da leva ativa indicado no centro.
3. O cartão do pacote atribuído e as instruções locais aplicáveis (inclusive `frontend/AGENTS.md` antes de escrever no frontend).

## Coordenação e execução

- Conforme solicitação de Matheus, o assistente principal coordena, delega e avalia; não escreve código de aplicação nesta reforma. Pode manter documentação e executar inspeções/verificações.
- Agentes implementadores trabalham apenas no pacote delegado e entregam evidências; o coordenador decide a aceitação.
- Toda alteração da reforma deve ser registrada no centro: motivo, pacote, arquivos/commit, validação, riscos, migração/reversão e pendências. Isso inclui mudanças de escopo, prioridade, contratos e decisões de planejamento; preservar o histórico das decisões substituídas.
- Em execução concorrente, o coordenador mantém o centro como redator único. Implementadores enviam relatório para consolidação, sem editar o centro simultaneamente.
- Não tratar propostas do centro como funcionalidades prontas nem testes locais como validação de produção.
- Preservar alterações alheias e serializar escrita em arquivos compartilhados, contratos, migrations e tipos gerados.
- Não ampliar escopo ou executar ações externas com base apenas na existência deste plano. Respeitar a autorização efetivamente dada na sessão.
- Antes de encerrar ou passar o trabalho, registrar estado e próximo passo. Não depender exclusivamente da memória da conversa.

Este arquivo orienta a reforma 3.0; não modifica políticas de negócio ou permissões operacionais da aplicação.
