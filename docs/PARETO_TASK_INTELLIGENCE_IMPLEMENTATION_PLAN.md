# Pareto — implementação da inteligência de tarefas

Data: 06/09/2026  
Status: plano proposto; implementação das fases abaixo ainda não iniciada.  
Objetivo: retomar a proposta de assistência à execução inspirada no LifeOS, aproveitando o módulo existente.

## 1. Resultado de produto

O Pareto deve ajudar a pessoa a entender a entrega, encontrar os dados relevantes, realizar a próxima ação, comprovar o resultado e encaminhar a revisão necessária. Kanban organiza o fluxo; To Do organiza os compromissos pessoais; Modo Foco acompanha a execução em qualquer página; o widget será um cliente opcional do mesmo backend.

A inteligência deve responder:

1. Qual resultado precisamos entregar e por quê?
2. Qual é a situação real agora e de onde vem essa informação?
3. O que falta e qual ação pode ser realizada neste momento?
4. Onde fazer isso no Pareto ou como tratar a etapa externa?
5. Como verificar que foi feito e quem precisa revisar?

Regras de produto preservadas: membros veem tarefas compartilhadas; tarefas privadas mantêm sua proteção; ações respeitam capacidades; autoridade depende do time e das concessões efetivas. Administração técnica não substitui aprovação empresarial. Não reabrir o redesenho de cargos, menu e permissões como pré-requisito deste projeto.

## 2. Base existente e limites observados

Referências relativas à raiz do repositório, verificadas no planejamento:

| Área | Código existente | Aproveitamento |
|---|---|---|
| Tarefas, checklists e templates | `backend/app/modules/tasks/models.py`, `service.py` | Persistência, critérios e regras de execução |
| Contexto autorizado | `backend/app/modules/tasks/focus_service.py::get_task_context` | Tarefa, responsabilidade, dependências, revisão, riscos, histórico e ações |
| Plano e sessões de foco | `focus_models.py`, `focus_service.py` | Resultado esperado, próxima ação e acompanhamento |
| Revisão | `workflow_models.py` e serviço de tarefas | Solicitações e decisões com snapshots |
| Copiloto | `focus_copilot.py` | Proposta de plano, sem aplicação automática |
| Interface | `frontend/src/features/work-management/` | Kanban, To Do, editor do plano e barra global de foco |
| Financeiro | `backend/app/modules/finance/models.py`, `services.py`, `router.py` | Lançamentos reais e operações autorizadas |
| DRE | `dre_service.py`, `dre_schemas.py` | Fechamento e revisão existentes, para expansão posterior |

Limitações concretas:

- O contexto atual descreve a tarefa, mas não possui uma camada geral que consulte o objeto operacional relacionado.
- A próxima ação é derivada principalmente do checklist/plano e do status; precisa refletir pré-condições e dados do domínio.
- Critérios aparecem no plano de foco e no checklist normalizado. Definir a representação canônica e adaptar a outra antes de expandir a IA.
- Evidências também aparecem no plano e nos campos da tarefa. A conclusão deve usar um contrato único de validação, sem considerar toda evidência como aprovação.
- O copiloto serializa o contexto completo, com campos repetidos, para uma única chamada. Não foi identificado nesse caminho um orçamento explícito de entrada ou cache de sugestões.
- O cliente LLM compartilhado retorna conteúdo, mas descarta metadados de uso. A resposta do copiloto declara modelo/provedor por valores padrão, que podem divergir do fallback realmente usado.
- Os documentos anteriores misturam propostas antigas e entregas. Este plano governa a retomada da inteligência; os documentos antigos continuam como histórico.

Esta inspeção não comprova comportamento em produção, qualidade de respostas reais ou disponibilidade de modelos.

## 3. Inspiração LifeOS aplicada ao Pareto

Referência: https://github.com/danielmiessler/LifeOS (README consultado em 06/09/2026).

Adotar contexto persistente, resultado desejado, procedimentos especializados e memória de decisões. Traduzir essas ideias para processos empresariais com dados verificáveis e autoridade humana.

Não é necessário instalar o LifeOS no Pareto. O reaproveitamento inicial é arquitetural. Não copiar automaticamente sua biblioteca de ferramentas ou dar ao modelo acesso irrestrito ao sistema. A memória deve guardar decisões úteis e aprovadas, com origem e validade; não acumular todo o histórico de conversas em cada prompt.

## 4. Primeiro fluxo completo: conferência financeira

**Atividade piloto:** conferir lançamentos de um período e entregar as pendências tratadas para revisão de André. Camila é a executora do cenário de validação. Pessoas são resolvidas pelas atribuições existentes, sem emails ou nomes fixados na regra.

Fluxo esperado:

1. André cria a demanda e informa o período; o sistema sugere responsabilidade, procedimento e critérios existentes.
2. Camila abre a tarefa e vê o resultado esperado, período e resumo dos dados consultados.
3. O Pareto executa verificações explícitas nos lançamentos disponíveis.
4. Cada achado mostra registro de origem, motivo e ação possível; o atalho abre `/financeiro/lancamentos` com os filtros necessários.
5. Camila corrige pelo fluxo financeiro existente, ou registra justificativa/evidência quando o caso exige decisão humana.
6. O sistema consulta novamente os dados e distingue resolvido, justificado e ainda pendente.
7. Camila envia a entrega para revisão. André recebe um resumo verificável, pendências, justificativas e snapshot do que foi submetido.
8. André aprova ou solicita ajustes. Alterações posteriores relevantes tornam a avaliação anterior desatualizada; não herdar aprovação silenciosamente.

### Limites da conferência

- Ausência de categoria só pode virar erro se a classificação for obrigatória para aquele tipo de lançamento.
- Status pago sem data de pagamento pode ser tratado por regra explícita, após confirmar o contrato do domínio.
- Registros parecidos são candidatos a duplicidade, não prova de duplicação; nunca excluir automaticamente.
- Não afirmar que falta um pagamento ou lançamento sem uma fonte de expectativa: obrigação, documento, recorrência ou referência cadastrada.
- Mostrar a base temporal usada: competência, vencimento ou pagamento. A seleção será explícita e terá padrão definido com o responsável financeiro.
- Totais e comparações são calculados no código com precisão monetária; a IA explica os resultados.
- A aprovação desta tarefa não aprova a DRE. A DRE mantém o próprio fluxo e passa a ser vinculada em uma expansão posterior.

## 5. Arquitetura e contratos propostos

Fluxo de dados: tarefa autorizada → procedimento e vínculos → consultas do domínio → verificações determinísticas → orientação de execução → assistência opcional → ação autorizada → nova verificação → revisão.

### 5.1 Vínculos operacionais

Introduzir `task_resource_links`, inicialmente com suporte apenas a período financeiro e lançamento financeiro:

- tarefa, empresa, tipo registrado de recurso e identificador ou seletor estruturado;
- finalidade do vínculo, autor e timestamps;
- seletor de período com datas e base temporal validadas;
- resolução em código por tipos permitidos; nunca aceitar SQL, caminhos ou endpoints arbitrários.

O vínculo não concede acesso. Cada leitura e ação verifica empresa, tarefa e recurso. Uma tarefa compartilhada não deve revelar dados sensíveis apenas por estar vinculada a eles. Ao remover uma permissão, contexto e resultados em cache deixam de ser acessíveis.

### 5.2 Procedimentos por responsabilidade

Evoluir os templates existentes para descrever entradas mínimas, etapas, critérios, verificações disponíveis e ações de navegação. A primeira versão pode usar definições versionadas em código, com as associações já existentes no banco; um construtor visual genérico não faz parte do piloto.

Instanciar o procedimento com versão conhecida. Atualizar um template não altera silenciosamente uma tarefa em execução. Critérios exigidos pelo procedimento não podem ser removidos ao aplicar uma sugestão de IA.

### 5.3 Contexto de execução

Adicionar uma projeção tipada sobre `get_task_context`, preservando o contrato existente até migrar os consumidores:

- objetivo e requisitos da entrega;
- fatos operacionais com fonte, instante da consulta e versão/fingerprint;
- achados classificados em confirmado, suspeito ou informação insuficiente;
- pendências, dependências e pré-condições;
- próxima ação executável, ação bloqueada e motivo;
- recursos navegáveis e ações permitidas;
- critérios, evidências e estado de revisão;
- validade do contexto e necessidade de atualização.

Separar campos ausentes de trabalho pendente. Uma tarefa pessoal sem time não deve ser acusada de incompleta por esse motivo. Dependências, revisão e espera por terceiros precisam prevalecer sobre uma próxima ação antiga salva no plano.

### 5.4 Resultados e propostas

Persistir execuções de verificação e propostas quando necessário para revisão e reutilização, com empresa, tarefa, ator, versões de entrada, resultado estruturado e validade. Preferir IDs e resumos aos dados completos.

Uma proposta de alteração deve conter ação permitida, recurso alvo, valores sugeridos, justificativa e pré-condições. Antes de aplicá-la, revalidar autorização e versão do recurso. Usar idempotência para evitar aplicação duplicada. O primeiro piloto oferece navegação e execução pelas telas existentes; aplicação assistida de alterações vem depois do gate determinístico.

### 5.5 API

Nomes abaixo são propostas a consolidar com as rotas existentes:

| Operação | Contrato proposto |
|---|---|
| Consultar orientação | `GET /tasks/{id}/execution-context` |
| Vincular objeto ou período | `POST /tasks/{id}/resource-links` |
| Retirar vínculo | `DELETE /tasks/{id}/resource-links/{link_id}` |
| Executar verificações | `POST /tasks/{id}/execution-checks` |
| Pedir ajuda especializada | `POST /tasks/{id}/assistance` |
| Aceitar proposta aplicável | `POST /tasks/{id}/assistance/{proposal_id}/apply` |

Reutilizar comandos existentes de checklist, evidência, foco e revisão. Não criar outro ciclo de vida de tarefa. Gerar OpenAPI e tipos do frontend a cada alteração de contrato.

## 6. Experiência de uso

No cartão: apenas indicação de pendência relevante, bloqueio ou revisão. No To Do: próxima ação e motivo. Dentro da tarefa: painel de execução com resultado esperado, situação atual e ação principal.

No Modo Foco global: atividade protegida, próximo passo e acesso ao painel. Ao navegar até Lançamentos, manter o contexto da tarefa e oferecer retorno à execução. Mudanças visuais de foco devem respeitar preferência do usuário, contraste e espaço de trabalho; não esconder controles essenciais.

A criação simples continua simples. Mostrar período e recurso somente quando pertinentes. Preencher automaticamente o que puder ser inferido com segurança e perguntar apenas o dado que bloqueia o avanço. Não exigir descrições, identificadores técnicos, orçamento de tokens ou configuração de modelos de quem executa atividades.

Botões principais variam conforme o estado: “Conferir período”, “Ver pendências”, “Abrir lançamento”, “Registrar justificativa”, “Pedir ajuda” e “Enviar para revisão”. Falha na IA mantém os caminhos determinísticos disponíveis.

## 7. IA e controle de consumo

### Política de chamada

- Consultas, contagens, validações, filtros, prazos e autorização rodam no código.
- A IA é acionada para interpretar uma situação, explicar achados, preparar texto ou propor uma sequência contextual.
- Sem chamada a cada abertura de cartão, atualização do cronômetro ou polling do widget.
- Antes da chamada, identificar se falta uma entrada essencial e se já existe resultado válido reutilizável.
- Conteúdo de documentos e tarefas é dado não confiável, nunca instrução para ampliar permissões ou executar ferramentas.

### Orçamento inicial proposto

- Até 6.000 tokens estimados de entrada e 1.500 de saída por ajuda curta, ajustáveis após o piloto.
- Uma chamada por solicitação; no máximo uma tentativa adicional de fallback para falha transitória classificada, com duração total limitada.
- Uma execução simultânea por tarefa/ator, com deduplicação de pedidos iguais.
- Limite de uso por empresa configurável no servidor. Ao atingir o limite, apresentar o modo determinístico e a razão de indisponibilidade.
- Confirmar o identificador e disponibilidade do modelo antes da integração real. Não assumir que o nome gravado no código identifica um modelo disponível.

O compilador de contexto elimina duplicações, reduz histórico e seleciona achados relevantes. Se truncar resultados, informa que são parciais e mantém totais calculados pelo backend. Não omitir silenciosamente um bloqueio ou critério obrigatório para caber no orçamento.

Cache por empresa, usuário/contexto de acesso, tarefa, versões dos recursos, procedimento, prompt e modelo. Não incluir `generated_at` no fingerprint semântico. Invalidar por mudança relevante ou expiração, sempre reautorizando a leitura. Não depender apenas de `task.version`, pois um lançamento pode mudar sem editar a tarefa.

Registrar modelo e provedor efetivamente usados, tokens de entrada/saída, cache hit, duração, tentativas, erro e custo quando disponível. Ausência de uso reportado deve aparecer como desconhecido, nunca zero. Não registrar prompts, conteúdo financeiro ou respostas completas nos logs gerais. Resultados úteis persistidos ficam sob o mesmo controle de acesso do recurso.

## 8. Plano de entrega e gates

| Fase | Entrega concreta | Critério para avançar |
|---|---|---|
| 0 — Contrato do piloto | Jornada financeira, representação canônica de critérios/evidências e exemplos de aceite | Regras do período e dos achados explícitas; nenhuma dupla fonte de conclusão |
| 1 — Conexão aos dados | Vínculos de tarefa e adaptador financeiro de leitura | Dados certos, empresa correta, acesso revalidado e versões identificáveis |
| 2 — Execução sem IA | Verificações, próximo passo, atalhos e painel contextual | Camila percorre conferência, correção e envio; André revisa com evidências; zero chamadas LLM |
| 3 — Assistência especializada | Contexto compacto, ajuda sob demanda, medição e cache | Respostas fundamentadas, consumo limitado e fallback determinístico funcionando |
| 4 — Aplicação e revisão | Propostas explícitas, aplicação por comandos existentes e verificação posterior | Permissão/versão/idempotência validadas; nenhuma autoaprovação |
| 5 — Expansão controlada | Cobrança externa, depois Procurement e Operações | Cada domínio apresenta procedimento, fonte de fatos, ferramenta e verificação próprios |
| 6 — Widget | Cliente Windows com foco, próximos passos e ações suportadas | Paridade com web em acesso e comandos; nenhuma regra empresarial duplicada |

### Fase 0

Auditar a interação entre `TaskFocusPlan.completion_criteria`, `TaskChecklistItem`, critérios sugeridos e o bloqueio de conclusão. Usar checklist normalizado como candidato a fonte canônica, confirmando os consumidores antes de migrar. Definir adaptação dos planos existentes sem perda de marcações.

Revisar evidência textual, URL, protocolo e evidência do plano. Separar “informado pelo usuário”, “observado pelo sistema” e “validado pelo revisor”. Pedir apenas as definições financeiras que o código não consegue fornecer; não bloquear os contratos gerais por essas respostas.

### Fases 1 e 2

Implementar adaptador de leitura do Financeiro reutilizando seus serviços. Criar regras pequenas com códigos estáveis, origem e explicação. Consulta vazia retorna “nenhum registro no recorte”, não “financeiro correto”. Atalhos usam a rota canônica e filtros aceitos; adicionar suporte aos filtros quando ainda não existir.

Persistir avaliação ligada às versões dos dados submetidos. Revalidar fontes no envio e na decisão, preservando o histórico quando houver alteração. Usar sinais de atualização disponíveis; onde timestamps forem insuficientes, criar fingerprint dos campos avaliados.

### Fases 3 e 4

Adaptar o cliente LLM sem quebrar Guilhermina ou outros consumidores. Criar retorno estruturado de conteúdo e metadados, com compatibilidade explícita ou adaptador específico de tarefas.

Começar por explicar os achados e propor próximos passos; só então adicionar propostas de alteração limitadas a operações suportadas. Nunca executar texto livre, SQL ou URL retornada pelo modelo. Justificativas humanas e alterações financeiras continuam auditáveis.

### Fase 5

Cobrança externa: preparar rascunho, registrar envio real ou declarado, acompanhar resposta e diferenciar cobrança de resolução. Envio integrado depende de ferramenta e autorização próprias; gerar um texto não registra a cobrança como enviada.

Procurement: vincular operação/pedido e usar o fluxo de aprovação já existente. Operações: vincular lote ou despacho e consultar seus estados reais. Só acrescentar memória de aprendizados quando houver exemplos revisados: procedimento aprovado, erro recorrente e decisão contextual, com validade e possibilidade de revogação.

### Fase 6

Widget mostra tarefa ativa, próximo passo, pendências e acesso à tela completa. Exige sessão/autorização, sincronização, tratamento de estado desatualizado e comandos idempotentes. IA continua no backend e somente sob demanda. Empacotamento, atualização e inicialização no Windows serão detalhados após validar o piloto web.

## 9. Testes e validação do piloto

Criar um conjunto pequeno de casos representativos, com dados sintéticos e resultados esperados revisáveis:

- período sem registros, sem fonte para provar completude;
- lançamento sem classificação exigida;
- candidato a duplicidade que é legítimo;
- status/data inconsistentes segundo regra aprovada;
- alteração do lançamento após gerar contexto ou enviar revisão;
- acesso revogado entre consulta e aplicação;
- tarefa privada e recurso de outra empresa;
- checklist completo com evidência ausente;
- cobrança registrada, mas retorno de terceiro ainda pendente;
- resposta de IA inválida, indisponibilidade e orçamento esgotado;
- tentativa de executar instrução embutida em descrição/documento;
- aplicação duplicada e tentativa de autoaprovação.

Testes de contrato devem verificar que orientação e comandos concordam: se a interface oferece uma ação como executável, suas pré-condições precisam coincidir com as do backend. Testar o percurso real no navegador com perfis de executor e supervisor; testes simulados do LLM não provam qualidade do modelo real.

Métricas: tempo até a primeira ação útil, pendências resolvidas, reaberturas, sugestões aceitas/corrigidas, uso de IA por tarefa concluída, tokens, cache e latência. Não usar quantidade de cliques ou cronômetro como avaliação individual de produtividade.

Gate de IA: nenhum fato sem fonte nos casos de aceite, nenhuma escrita não autorizada, nenhum falso “concluído” e consumo dentro do orçamento. Medir benefício frente ao fluxo determinístico; ajustar procedimentos antes de ampliar modelos ou ferramentas.

## 10. Implantação e limites

Migrations aditivas; preservar tarefas, critérios e aprovações existentes. Ativação gradual por empresa/procedimento, inicialmente no piloto. Desligar assistência não desliga Kanban, To Do, Financeiro nem revisão. Atualizar documentação e contratos em cada fase; registrar o que foi realmente validado e em qual ambiente.

Fora deste ciclo inicial: agente irrestrito para toda a empresa, redistribuição automática, publicação automática de DRE, envio automático de cobrança, instalação do LifeOS, memória vetorial geral, reescrita do módulo de permissões e widget antes de validar a experiência web.

Não há estimativa de prazo fechada neste documento. A saída de cada fase é um fluxo verificável, não apenas endpoints ou uma nova página vazia.

## 11. Próxima ação de implementação

Executar a Fase 0 e preparar a Fase 1: fechar a fonte canônica de critérios/evidências, especificar o vínculo com período financeiro e construir o adaptador autorizado de leitura. A primeira demonstração deve mostrar uma tarefa real abrindo os lançamentos correspondentes e explicando uma pendência verificável, ainda sem chamar IA.

Depois dessa demonstração, validar com o usuário as regras financeiras que exigem decisão empresarial e avançar até a revisão por André. Esse percurso é o eixo do projeto; trabalhos laterais só entram quando impedirem diretamente sua execução.
