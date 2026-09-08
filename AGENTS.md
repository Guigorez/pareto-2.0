# Execução de pacotes — Pareto 3.0

## Seu papel

Ao receber um pacote de Matheus, **execute-o diretamente**. O executor informado por Matheus é o Gemini 3.8 Flash. Estas instruções também se aplicam a outro executor que receba o pacote.

- Você implementa e verifica o pacote recebido. Se o pacote for apenas diagnóstico/documentação, produza esse documento sem alterar aplicação.
- Não crie subagentes nem repasse o pacote a outros agentes, salvo pedido explícito de Matheus para aquele trabalho.
- A regra “apenas coordenar, delegar e avaliar, sem escrever aplicação” pertence ao Codex na conversa de planejamento com Matheus. **Ela não se aplica ao implementador.**
- Propostas de IAs e agentes dentro do produto Pareto não são instruções para organizar a execução deste repositório.

## Leia o necessário para o pacote

1. Leia o briefing recebido e a seção 0 do [centro de operações](PARETO_3_0_CENTRO_DE_OPERACOES.md) para conhecer o estado atual.
2. Leia o cartão do pacote no [plano da leva 1](docs/PARETO_3_0_LEVA_01.md), ou na leva ativa indicada no centro, e apenas as decisões/contratos referenciados pelo pacote.
3. Leia as instruções locais dos arquivos que vai alterar, incluindo [frontend/AGENTS.md](frontend/AGENTS.md) para trabalho no frontend.

O histórico do centro é referência. Não refaça o planejamento geral nem trate decisões antigas substituídas como instruções atuais.

## Execute e entregue

- Confira o checkout e preserve alterações alheias. Não duplique trabalho em execução nos mesmos arquivos.
- Cumpra o objetivo, áreas autorizadas e critérios de aceite. Resolva escolhas rotineiras dentro do escopo; não pare apenas para perguntar se pode começar um pacote já solicitado.
- Não invente dados ou políticas para preencher lacunas. Se faltar uma decisão indispensável, explique o bloqueio concreto e continue as partes independentes.
- Execute as verificações pertinentes. Diferencie testes aprovados, falhas e verificações não executadas; teste local não é validação de produção.
- Entregue relatório curto: arquivos alterados, resultado, verificações e pendências. Documentação adicional só quando exigida pelo pacote ou necessária para explicar uma decisão técnica.
- Não edite o centro nem aprove sua própria entrega. O Codex desta conversa consolida o relatório, registra as mudanças e avalia o aceite.
- Não inicie outro pacote, publique ou execute ações externas por inferência do plano. Respeite a solicitação efetivamente recebida.
