# Pareto 3.0 — Plano de implantação da primeira leva

> Plano executivo subordinado ao [Centro de operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md). Este arquivo detalha o trabalho; decisões, mudanças, evidências e estados do programa são registrados no centro. Ler ambos antes de executar um pacote.

- Data: **07/09/2026**.
- Estado: **PLANO CONSOLIDADO DOCUMENTALMENTE**, após revisão do coordenador e pareceres independentes; implementação não iniciada. Políticas e escolhas marcadas como propostas no centro não foram aprovadas pelo simples fechamento deste plano.
- Coordenação: Codex na conversa de planejamento com Matheus; documenta, atribui pacotes e avalia, sem escrever código de aplicação.
- Implementação: executor informado por Matheus, Gemini 3.8 Flash; executa diretamente um pacote por vez, sem subdelegação automática. A restrição de não escrever aplicação é do coordenador, não do implementador.
- Premissa: preservar o 2.0 operacional enquanto a fundação 3.0 entra por cortes reversíveis.
- Não há prazo de calendário fechado. Sequência é definida por dependências e critérios de saída.

## 1. Resultado desta leva

Entregar uma primeira cadeia operacional consistente:

**Uma alteração na disponibilidade de uma importação recalcula o estoque futuro, revisa a orientação de ADS e atualiza um caso vinculado ao trabalho dos responsáveis, com fontes, versões e acompanhamento.**

Esse corte deve funcionar sem LLM. Um texto de IA, se acoplado posteriormente, consumirá o mesmo resultado validado.

A leva inclui também correções imediatas de confiança e uma fundação consultiva de reembolsos. Reembolso não será tratado como cancelamento genérico, pagamento confirmado ou perda realizada sem origem verificável.

**Limite de tamanho:** L1-03 e L1-04 entregam qualificação, contratos e adapters de leitura. Não precisam reconstruir o motor de forecast nem o ciclo financeiro/físico de pós-venda. Integração real sem fonte/política confirmada permanece explicitamente indisponível. O núcleo pode ser aceito tecnicamente com cenários identificados; não se declara forecast ou reembolso homologado por isso.

### Exemplo de demonstração (dados sintéticos)

1. Produto com 100 unidades disponíveis e demanda diária de 10; uma reposição de 500 estava prevista antes da falta.
2. A disponibilidade vendável da reposição muda para 40 dias após a data de referência.
3. A projeção mostra a lacuna de abastecimento no intervalo apropriado à convenção temporal documentada, em vez de apresentar 60 dias contínuos de cobertura.
4. O caso de risco do produto é criado/atualizado uma única vez. Repetir o evento não duplica caso, tarefa ou efeitos.
5. Uma orientação de crescimento anterior perde validade. ADS explica a restrição e a fonte alterada.
6. Uma tarefa pode ser vinculada ao caso usando o workflow e as permissões existentes. A atribuição automática só ocorre quando existe regra aprovada; caso contrário, o sistema expõe encaminhamento pendente.
7. O usuário consulta as evidências e o responsável registra andamento. Nova mudança de data atualiza a situação e a versão.

**Demonstração associada de reembolso:** um sinal do mesmo SKU aparece com seu estado correto; ausência dessa fonte não vira taxa zero nem declaração de margem final saudável. É aceite do adapter L1-04, não exigência de reconstruir todo o pós-venda para demonstrar o atraso.

O exemplo é critério de comportamento, não política real de demanda, prazo, estoque ou ADS.

## 2. O que entra e o que fica para depois

| Entra nesta leva | Fica fora desta leva |
|---|---|
| Inventário de fontes, cálculos, regras e readiness de runtime | Reescrita geral do monorepo ou troca de linguagem |
| Correções Home/notificações que hoje podem transmitir falsa normalidade | Home 3.0 completa; só projeto de experiência posterior |
| Contrato oficial de entradas futuras e disponibilidade projetada | Integração nova com armador/despachante ou rastreamento externo |
| Forecast: qualificação, semântica e consumo de uma execução válida | Treinamento/fine-tuning, publicação universal ou compra automática |
| Reembolso: mapa, contrato, normalização e visão consultiva mínima | Execução de pagamento, contestação externa automática e módulo completo de pós-venda |
| Evento de mudança de disponibilidade, caso deduplicado e retomada | Catálogo de todos os eventos da empresa e motor visual de workflows |
| Vínculo caso/tarefa e evidências de encaminhamento | Aprendizado automático de rotinas e cobrança por hábitos inferidos |
| Orientação determinística contextual mínima em ADS | Reescrita de todos os copilotos e hierarquia ampla de subagentes |
| Contrato para futuras respostas de IA e avaliação de consistência | Chat global, MCP, novas conexões externas, pet e loja virtual |
| Testes de integração, isolamento, falha/retomada e piloto consultivo | Redesign geral de navegação e reconstrução completa dos extratores |

Correções de semântica/segurança diretamente necessárias ao corte entram. Demais achados viram backlog, sem ampliação silenciosa de pacote.

## 3. Sequência e pontos de decisão

```mermaid
flowchart TD
    P00["L1-00 Inventário e contratos"] --> P01["L1-01 Confiança da interface"]
    P00 --> P02["L1-02 Disponibilidade futura oficial"]
    P00 --> P03["L1-03 Contrato e readiness forecast"]
    P00 --> P04["L1-04 Contrato e adapter reembolso"]
    P02 --> P05["L1-05 Caso operacional e tarefas"]
    P02 --> P06["L1-06 Orientação contextual em ADS"]
    P03 --> P06
    P04 --> P06
    P05 --> P06
    P01 --> P07["L1-07 Integração e piloto"]
    P06 --> P07
    P03 -.-> GF["GF Qualificação forecast real"]
    P04 -.-> GR["GR Conciliação reembolso real"]
```

- **G0 — escopo verificável:** L1-00 aceito pelo coordenador; definições bloqueantes confirmadas por dono de negócio ou explicitamente tratadas como indisponíveis.
- **G1 — fontes e cálculos:** L1-02/03/04 aceitos no seu escopo mínimo de contratos/adapters e casos de referência. A qualificação pode concluir que um provider/fonte está indisponível. Nenhuma recomendação comercial pode presumir que o forecast está qualificado ou que reembolso ausente equivale a zero.
- **G2 — operação resiliente:** L1-05 e L1-06 demonstram o corte completo, inclusive repetição, falha e alteração concorrente.
- **G3 — pronto localmente:** verificações do pacote e integração aprovadas; sem pendências críticas ocultas; documentação atualizada.
- **G4 — piloto no ambiente alvo:** dados e usuários definidos, rollout reversível, observação e validação autenticada. Publicação e autorização externa devem ser verificadas no contexto da sessão; este plano não é evidência de deploy ocorrido.

Gates complementares registrados separadamente: **GF** (qualidade do forecast real por segmento/horizonte) e **GR** (reembolso real reconciliado com a fonte/financeiro). Podem continuar pendentes sem impedir diagnóstico determinístico de dados insuficientes no núcleo; impedem as afirmações e ações que dependam dessas fontes. Não usar essa separação para rotular a integração indisponível como concluída.

O núcleo de projeção pode ser implementado com cenários sintéticos antes de haver previsão produtiva qualificada. Isso não autoriza exibir uma previsão substituta como se fosse a oficial.

## 4. Contratos mínimos a fechar em L1-00

São requisitos semânticos, não nomes definitivos de classes ou tabelas.

| Contrato | Conteúdo e condições mínimas |
|---|---|
| Contexto de leitura | Empresa/escopo autorizado, data de referência e fuso, versão, período, fontes e última sincronização bem-sucedida, completude e erros |
| Entrada de estoque | SKU canônico/variante, operação/item, quantidade restante, etapa, data e tipo de marco, previsão versus realizado, origem/versão, elegibilidade de disponibilidade |
| Projeção de disponibilidade | Horizonte, granularidade e convenção de datas, estoque inicial elegível, saídas e entradas datadas, lacunas de cobertura, cenários e limites de confiança; previsão semanal não implica precisão diária sem distribuição explicitamente justificada |
| Previsão | Run/modelo/versão, corte dos dados, alvo previsto, horizonte/frequência, valores, qualidade e incerteza quando válida; estado indisponível/expirado explícito |
| Reembolso | Empresa, pedido/item/identificador de origem, solicitação, decisão, movimentos financeiros, retorno físico e recuperação em dimensões distintas; parcialidade; moeda e proveniência |
| Sinal/decisão | Evidências, regras/versões, motivo, ação elegível, restrições, data de geração, validade, dependências e razão de invalidação |
| Caso operacional | Empresa, identidade de deduplicação, causa, entidades afetadas, estado, responsável/encaminhamento, prazo quando conhecido, evidências e tarefa vinculada |
| Evento persistente | Origem/empresa/entidade/versão, ocorrido/recebido, correlação/causalidade, estado de processamento e chave de idempotência |

Não há percentual de confiança decidido por prompt. Não há soma entre previsão e realizado nem consolidação de valores de moedas diferentes sem conversão explícita. Falha de fonte e conjunto vazio válido têm respostas distintas.

## 5. Cartões de delegação

### L1-00 — Baseline, contratos e plano técnico fechado

- **Estado inicial:** PRONTO_PARA_DELEGAR após revisão documental deste plano.
- **Responsável:** agente de diagnóstico/arquitetura; revisão pelo coordenador.
- **Tipo:** leitura e documentação; nenhum código de aplicação.
- **Dependências:** centro e este plano lidos; revisão do checkout atual.
- **Objetivo:** transformar os achados estáticos em mapa verificável de caminhos ativos e fechar os contratos necessários ao corte.
- **Áreas:** `backend/app/main.py`, routers/services de purchase/inventory/forecasting/refunds/sales/tasks; `frontend` de Home/ADS/S&OP; cron/auditoria/permissões; documentos existentes.
- **Entregáveis:** `docs/PARETO_3_0_L1_BASELINE.md` com fontes/cálculos/consumidores, caminhos ativos, referências e definições; especificação dos contratos; decisões técnicas curtas sobre persistência/worker e compatibilidade.
- **Verificações obrigatórias:** montagem real de refunds e efeito existente na DRE; preservação dos estados Shopee; elegibilidade de etapas de compra; unidades/SKU; F07–F15/F21; reuso de `InventoryPolicy.inbound_by_period`; situação do hardening de forecast; permissões/tenancy dos caminhos novos; infraestrutura já disponível.
- **Critérios de aceite:** cada dado do exemplo aponta para fonte e dono; cada mudança tem consumidor afetado; campos ausentes têm comportamento definido; nenhum percentual/prazo presumido; decisões Q01–Q04 que bloqueiam o pacote seguinte listadas explicitamente.
- **Fora do escopo:** implementação, acesso desnecessário a dados sensíveis, novas credenciais, mudanças de produção.
- **Avaliação:** coordenador confronta especificação com código; aceita, devolve ou agrupa perguntas de negócio. Somente trabalho independente de respostas pode avançar.

### L1-01 — Estados honestos na Home e nas notificações

- **Estado:** ACEITO_LOCAL (implementação concluída e verificada conforme LOG-013 do centro).
- **Dependência:** L1-00 para confirmar caminhos ativos; independente da implementação da projeção.
- **Responsável:** agente de interface; contrato/API de notificações sob coordenação quando necessário.
- **Áreas:** `frontend/src/app/home/page.tsx`, `frontend/src/components/layout/NotificationMenu.tsx`, hooks/APIs estritamente necessários; backend de notificações somente se atribuído explicitamente.
- **Objetivo:** impedir que erro ou dado ausente pareça normalidade; tornar ações claras e persistentes conforme sua finalidade.
- **Entregáveis:** remover fallback demonstrativo da experiência real; estados distintos de carga/erro/vazio/desatualizado; mensagens derivadas de fatos; revisão do comportamento limpar/silenciar/marcar lidas/configurar.
- **Critérios de aceite:** falha de estoque não afirma ausência de ruptura; falha de notificações não diz tudo limpo; gráfico real não usa valores inventados; nenhuma promessa fixa de madrugada saudável/tempo real; ação malsucedida informa falha e recupera estado; controles sem função são implementados ou removidos conforme escopo.
- **Cenários:** fonte vazia válida, falha inicial, dado anterior com falha de atualização, nenhuma permissão, troca de empresa e ação que falha.
- **Validação:** verificações existentes aplicáveis + teste de fluxo quando o tratamento de falha exigir; inspeção desktop/mobile/teclado. Não exigir novos testes que só espelhem rótulos.
- **Exclusões:** Home nova, novos indicadores ou sistema completo de preferências de notificação.
- **Reversão:** diff isolado; não reintroduzir dados fictícios como plano de recuperação.

### L1-02 — Fonte oficial de disponibilidade e projeção temporal

- **Despacho atual (LOG-014):** seguir [briefing da parte dois](PARETO_3_0_L1_02_BRIEFING.md). Matheus pediu execução pelo Gemini e revisão posterior conjunta de L1-01/L1-02. Correção R02 será incorporada ao contrato de estoque e implementação deste pacote, sem novo diagnóstico geral. Núcleo e adapters de leitura podem avançar com indisponibilidade explícita; integração real dependente de Q01 permanece pendente. O briefing delimita a etapa autorizada e não representa aceite integral do baseline.
- **Dependência:** contrato L1-00 e decisão Q01; pode desenvolver núcleo com fixtures enquanto fonte real é confirmada.
- **Responsável:** agente de backend de suprimentos.
- **Áreas:** serviços de compras/estoque, contrato novo de projeção e adapters de contexto Luneta/Nala delimitados pelo baseline.
- **Objetivo:** distribuir entradas pelas datas corretas e eliminar as simplificações F07–F10 no caminho piloto.
- **Entregáveis:** consulta oficial de entradas elegíveis, normalização SKU/unidade, projeção temporal e adapters dos consumidores definidos; documentação das fórmulas e convenções; contrato API/tipos quando necessário.
- **Reuso obrigatório a avaliar:** `forecasting/decision_engine.py` já recebe entradas por período e calcula disponibilidade cumulativa. Conectar fontes oficiais ao motor existente quando adequado; qualquer segundo motor exige demonstração da insuficiência do atual e estratégia para não duplicar conceitos.
- **Casos de aceite:** atraso atravessa a data de falta; duas entradas em datas distintas; recebimento parcial; reserva/bloqueio; compra cancelada/rascunho; previsão ausente; produto sem histórico; fornecedor/variante diferentes; alteração de etapa; carga recebida sem dupla contagem.
- **Condições:** data da aduana não vira disponibilidade implicitamente; `qty`/`quantity` e chave nome/SKU não divergem; exceção de consulta não vira pipeline vazio válido; dia de entrada/saída e fuso explicitados.
- **Compatibilidade:** introduzir adapter/contrato controlado e migrar consumidores do corte; mapear fórmulas legadas remanescentes sem apagar premissas de cenários aprovados.
- **Exclusões:** nova otimização de containers, nova inteligência generativa, mudança global de estoque no ERP.
- **Validação:** testes unitários de invariantes e integração de fontes; isolamento entre empresas e visibilidade; compare antes/depois nos casos de referência.

### L1-03 — Forecast qualificado para consumo consultivo

- **Dependência:** L1-00; alinha interface com L1-02. Não precisa aguardar interface ADS.
- **Responsável:** agente de forecasting.
- **Áreas:** providers/schemas/series/decision_engine/router e laboratório/testes já existentes, somente onde necessário.
- **Objetivo:** entregar contrato consultável de previsão com origem, validade e incerteza honesta, preservando o motor atual.
- **Entregáveis obrigatórios limitados:** diagnóstico de readiness; correção/abstenção quando quantis faltam; adapter de execução válida ou indisponibilidade; fixtures e integração contratual com a projeção do corte. Inventariar o impacto em `ForecastResult` e consumidores, que atualmente exigem quantis, antes de alterar esse contrato.
- **Entregável GF condicionado a dados/ambiente:** relatório reproduzível de amostra escolhida. Otimização/calibração ampla e liberação por segmentos são pacotes posteriores se extrapolarem o corte; registrar GF pendente, sem falsificar prontidão.
- **Semântica:** separar venda observada, demanda latente estimada, falta de observação, zero real e ruptura; definir tratamento de cancelamento/reembolso/retorno por alvo e por item.
- **Critérios de aceite:** ausência de checkpoint nunca é anunciada como execução TimesFM; nenhuma distribuição fabricada por multiplicação percentual; execução vencida ou dados incompletos têm estado explícito; cortes históricos não usam informação futura; comparação inclui referência simples e erro por segmento/horizonte; nenhuma melhoria universal alegada a partir do piloto.
- **Dados:** fixtures primeiro; amostra real somente autorizada e disponível. Não copiar relatórios antigos como resultado desta entrega.
- **Porta de integração:** se não qualificado, ADS recebe indisponível e não uma recomendação confiante. Projeção pode demonstrar funcionamento com demanda de cenário explicitamente identificada, mas o gate de forecast produtivo permanece aberto.
- **Exclusões:** compra/preço/orçamento automáticos, fine-tuning, substituição obrigatória por TimesFM e infraestrutura de GPU sem justificativa.
- **Validação:** reconciliação dos gates de `FORECASTING_ENGINE_HARDENING_PLAN.md` e testes relevantes. Para GF, artefato de benchmark com dataset/ambiente/configuração identificados; critérios quantitativos fechados após baseline e antes da aceitação de GF, nunca ajustados depois só para passar. Diagnóstico honesto de indisponibilidade pode satisfazer o contrato local, mas não GF.

### L1-04 — Reembolsos: contrato e leitura consultiva confiável

- **Dependência:** L1-00 e Q03 para fonte real. Trabalha em paralelo ao núcleo de suprimentos com contratos congelados.
- **Responsável:** agente de financeiro/pós-venda.
- **Áreas:** refunds, marketplace, modelos de venda e integração de leitura de margem; mudanças de router/migration só após inventário e atribuição.
- **Objetivo:** tornar reembolso um sinal rastreável no corte, sem confundir solicitação, decisão e realização.
- **Entregáveis obrigatórios limitados:** contrato de leitura que distingue estados financeiros/físicos; normalização por empresa/pedido/item/origem; adapter consultivo dos campos existentes com estados desconhecidos explícitos; fixtures de conciliação; indicador de completude; vínculo consumível pelo contexto ADS. Preservar evidências de status descartadas no caminho de ingestão atribuído, sem refazer todos os parsers.
- **Não confundir com reconstrução:** esta leva não exige implementar integralmente novos workflows de pagamento, retorno, recuperação e todas as migrations de Pós-venda. Lacunas são inventariadas e expostas; ampliação vira pacote posterior.
- **Corte mínimo:** fonte disponível produz informação rastreável; fonte não integrada produz indisponível. Não ativar indiscriminadamente o router legado só porque existe arquivo.
- **Casos de aceite:** pedido com múltiplos itens; reembolso parcial; rejeitado; autorizado sem pagamento; desconto já incluído no repasse; retorno sem revenda imediata; recuperação parcial; reimportação do mesmo arquivo/evento; duas empresas com identificador de pedido semelhante.
- **Condições:** não deduzir duas vezes o mesmo reembolso; não chamar volume de solicitações de valor efetivamente pago; não converter ausência em zero; valores monetários com precisão e arredondamento definidos; acesso autorizado de ponta a ponta.
- **Compatibilidade concreta:** DRE já consulta Refund APPROVED por request_date apesar de o router não estar montado. Demonstrar efeito antes/depois; não alterar reconhecimento financeiro nem lançar novas deduções dentro de um adapter consultivo.
- **ADS:** apresentar fato e restrição de interpretação, sem alterar automaticamente margem oficial ou política comercial antes de definir fonte e fórmula. O que já foi descontado no repasse precisa ser reconhecido no vínculo.
- **Exclusões:** pagamento real, disputa externa, criação de sistema contábil, redesign completo de pós-venda ou extrator novo generalista.
- **Validação:** testes de reconciliação de negócio com fixtures e origem identificada; amostra real, se disponível, revisada por financeiro (GR). Sem fonte representativa validada, pacote só pode ser aceito como contrato/adapter local, com GR pendente, não como integração homologada.

### L1-05 — Evento de atraso, caso persistente e vínculo com tarefa

- **Dependência:** L1-00 e L1-02; usa contratos de versões definidos em conjunto.
- **Responsável:** agente de workflow/integração.
- **Áreas:** mutação de datas de compras, persistência de eventos/casos, processamento, vínculo com tasks e auditoria existente.
- **Objetivo:** garantir reação recuperável à mudança de disponibilidade, agrupando impactos do mesmo problema.
- **Entregáveis:** emissão persistente consistente com a transação de negócio; processador retomável; deduplicação; invalidação de decisões dependentes; caso consultável; vínculo autorizado a tarefa; registro de estado e falhas.
- **Escolha técnica:** propor mecanismo mínimo operável no ambiente atual. Fila em memória/`BackgroundTasks` isolado não satisfaz durabilidade. Não introduzir plataforma distribuída ampla sem necessidade demonstrada.
- **Critérios de aceite:** reinício entre gravação e processamento não perde mudança; repetição não duplica efeitos; evento antigo não sobrescreve estado novo; falha de fonte não resolve caso; várias alterações do mesmo container atualizam causa/impactos; empresa/ator respeitados; consumo ocorre somente após persistência válida.
- **Tarefas:** reutilizar checklist, evidências, revisão, dependências e responsabilidades já existentes; não criar workflow paralelo de aprovação. Encaminhamento sem dono configurado fica visível como pendente; não inventar usuário responsável.
- **Encerramento:** leitura/ack não fecha caso; decisão ou condição resolvida deve ter evidência e revalidação. Suspensão por dado indisponível é diferente de resolução.
- **Exclusões:** todos os eventos financeiros, cobranças externas e rotinas inferidas por IA. A estrutura deve comportá-los depois sem implementá-los agora.
- **Validação:** testes de falha/retomada, concorrência/idempotência e integridade transacional; observabilidade de fila/erro suficiente para suporte.

### L1-06 — Primeiro ciclo de orientação em ADS

- **Dependência:** L1-02/03/04/05 no escopo mínimo de contratos/adapters; GF/GR podem estar pendentes com abstenção explícita. Q02 bloqueia regras comerciais não confirmadas; não bloqueia mostrar evidências e solicitar revisão de uma lacuna de abastecimento.
- **Responsável:** agente de integração frontend/backend; escrita coordenada para evitar colisões.
- **Áreas:** serviço de contexto/sinais ADS, componente de insights e acesso ao caso/tarefa; adapters de IA existentes apenas para impedir contradição no corte.
- **Objetivo:** apresentar uma orientação verificável sobre disponibilidade e efeitos de reembolso, com próximo passo e acompanhamento.
- **Entregáveis:** contrato compartilhado de sinal/decisão; apresentação por SKU/canal/período; evidências consultáveis; estado investigar/decidir/acompanhar; invalidação de orientação antiga; vínculo com caso/tarefa.
- **Comportamento mínimo:** cenário de ruptura antes da reposição explica a restrição; fonte atrasada ou forecast indisponível exige verificação; reembolso incompleto impede afirmar margem final consolidada; múltiplos sinais relacionados são agrupados.
- **Critérios de aceite:** frontend e contexto IA usam o mesmo resultado; nenhuma regra paralela ACOS/TACOS; nenhuma causa inventada para CTR/conversão; nenhuma ordem de aumentar/reduzir orçamento baseada só em estoque futuro somado; ação e evidência preservam empresa e permissões.
- **IA:** LLM não é obrigatório nesta leva. Se houver texto explicativo, ele não altera números/regras e falha não impede acesso ao sinal. Orçamento de chamadas e avaliação são necessários antes de habilitar geração recorrente.
- **Exclusões:** alteração automática de campanhas/preços, hierarquia geral de agentes, novo chat e explicação causal sem evidência.
- **Validação:** demonstração do caso de atraso e do caso de reembolso; estados de erro/insuficiência; teste de fluxo web/teclado/mobile; sem depender de chamada de LLM ao vivo para provar regra de negócio.

### L1-07 — Integração, revisão independente e piloto

- **Dependência:** pacotes necessários ao corte aceitos localmente; centro atualizado.
- **Responsável:** agente avaliador independente; coordenação decide aceitação e rollout.
- **Objetivo:** demonstrar a leva como operação integrada e explicitar o que ainda não está pronto.
- **Entregáveis:** `docs/PARETO_3_0_L1_VALIDACAO.md`, matriz de cenários/evidências, revisão de contratos/diff/migrations, plano de ativação e reversão, relatório de piloto quando executado.
- **Verificações:** conjunto de cenários da seção 6; caminhos de leitura e escrita autorizados; API/tipos; compatibilidade das páginas existentes; observabilidade e retomada; nenhuma regressão relevante de valores oficiais.
- **Publicação:** preparar artefatos, configurações e instruções revisáveis primeiro. Confirmar autorização/contexto para ações externas. Não declarar publicado por existir build ou PR.
- **Piloto:** empresa/SKUs/usuários e janelas de observação definidos; habilitação restrita; comparar modo anterior e novo com versões explícitas; colher divergências e feedback. Sem critérios quantitativos fechados e evidência suficiente, não declarar qualidade validada.
- **Saída:** coordenador registra ACEITO_LOCAL, VALIDADO_ALVO ou RETRABALHO conforme evidências. A documentação deve permitir outra pessoa reproduzir a avaliação.

## 6. Matriz de aceite transversal

| ID | Cenário | Resultado esperado |
|---|---|---|
| AT01 | Fonte de estoque/receita/notificação indisponível | Estado de falha/insuficiência; nenhum dado fictício ou normalidade automática |
| AT02 | Reposição chega depois de acabar o estoque | Lacuna temporal visível e calculada segundo convenção documentada |
| AT03 | Entrada parcial e restante atrasado | Só quantidades/data elegíveis entram; sem somar novamente o recebido |
| AT04 | Compra rascunho/cancelada ou data ausente | Elegibilidade correta; ausência explícita, sem prazo padrão disfarçado |
| AT05 | Identificadores SKU, variantes e empresas | Correspondência canônica; nenhuma mistura por nome ou empresa |
| AT06 | Forecast indisponível/antigo/sem quantis válidos | Abstenção ou cenário explícito; nenhum percentual fabricado de risco |
| AT07 | Associado L1-03/GF: backtest e alvo com ruptura/reembolso | Contrato local separa observado/estimado e declara o alvo; execução de benchmark real e ausência de informação futura são critérios de GF quando realizado |
| AT08 | Associado L1-04: reembolso parcial/rejeitado/autorizado/pago/recuperado | Fixture/adapter distingue valores e estados disponíveis ou desconhecidos; não exige construir todos os workflows |
| AT09 | Associado L1-04/GR: reembolso refletido no repasse e reimportação | Fixture/adapter não duplica nem deduz sem autorização; reconciliação de fonte real é critério de GR quando realizado |
| AT10 | Mesma alteração entregue várias vezes | Um caso/efeito por identidade; evidência de idempotência |
| AT11 | Reinício e processamento fora de ordem | Retomada; estado novo preservado; falha observável |
| AT12 | Mudança invalida recomendação antiga | Origem e razão da invalidação visíveis; revalidação antes da ação |
| AT13 | Usuário sem acesso e troca de empresa | Nenhum vazamento em consulta/cache/contexto/ação; negar escrita no backend |
| AT14 | Caso com tarefa e aprovação existente | Sem duplicar workflow; lido/assumido/concluído/resolvido distinguidos |
| AT15 | Ausência de dono/política/fonte financeira | Pendência explicitada; nenhuma atribuição, taxa ou regra inventada |
| AT16 | Mesmo SKU na página, serviço e contexto IA | Mesma fonte/versão/fórmula para o conceito declarado |
| AT17 | LLM falha ou contradiz restrição, se houver LLM habilitado | Sinal determinístico permanece útil; saída não autoriza ação inválida. Sem LLM nesta leva, registrar não aplicável com justificativa |
| AT18 | Mudança de código com rollback/compatibilidade | Desativar corte sem perder histórico ou restaurar falsa certeza |

## 7. Regras práticas para os agentes

### Briefing a copiar em cada delegação

```text
Você é o executor deste pacote: faça o trabalho diretamente, sem criar subagentes.
Leia AGENTS.md, a seção 0 do centro, o cartão do pacote e suas referências/instruções locais.
Pacote: [ID]. Base: [SHA/estado]. Objetivo e limites: [cartão].
Áreas autorizadas para escrita: [lista]. Áreas compartilhadas: [dono/coordenação].
Contratos aplicáveis e dependências: [referências e estado de aceite; não assumir congelamento].
Implemente somente o pacote. Não publique, não pague e não contate terceiros fora da autorização recebida.
Preserve trabalho alheio; não reverta o checkout para obter uma base limpa.
Não edite o centro em paralelo: envie relatório para o coordenador consolidar.
Antes de concluir, entregue diff/arquivos, testes/evidências, casos de negócio, migração/reversão e limitações.
Não declare validação produtiva com base em teste local; não altere critérios para acomodar falhas.
```

### Organização pelo coordenador — não é uma instrução de subdelegação

- L1-00 vem primeiro. L1-01 pode avançar enquanto L1-02/03/04 são preparados após os contratos.
- O executor trabalha diretamente no pacote recebido. Só Matheus pode solicitar subdelegação para esse trabalho; disponibilidade de ferramentas ou slots não é motivo para abrir agentes.
- L1-02 e L1-03 não editam o mesmo adapter/contrato simultaneamente; atribuir dono ou serializar.
- Migrations: sequência única coordenada. OpenAPI/tipos gerados: integração serial sobre base atual.
- L1-05 altera tasks/purchase apenas após reserva dos arquivos; L1-06 recebe a integração estabilizada.
- Avaliador não aceita automaticamente o relatório do implementador; confere critérios e evidências.
- Nenhuma tarefa de implementação foi despachada durante a criação destes documentos.

## 8. Verificação técnica e rollout

Seguir [ARCHITECTURE.md](ARCHITECTURE.md) e comandos do [README](../README.md). O agente deve verificar o ambiente atual, sem herdar o diagnóstico histórico de `.venv` quebrada como fato presente.

1. Rodar verificações direcionadas ao pacote, registrando comando, ambiente, resultado e falhas preexistentes.
2. Para contrato alterado: atualizar OpenAPI e tipos e validar os consumidores.
3. Na integração: executar os checks requeridos do projeto (`python scripts/project.py check`, ou os componentes definidos pelo repositório/ambiente) e registrar qualquer impossibilidade real; não dizer que passou sem execução.
4. Verificar migrations/compatibilidade em banco de teste, incluindo PostgreSQL quando necessário ao comportamento de produção. Nenhuma execução de migration produtiva faz parte da redação do plano.
5. Separar flags/ativação quando houver coexistência de cálculos; manter histórico e versão. A fallback seguro é estado indisponível/legado identificado, não dado inventado.
6. Preparar ativação restrita e reversão. Registrar revisão exata do código efetivamente implantado quando houver implantação.
7. Validar o ambiente alvo com usuários autorizados e documentar o resultado. Não confundir teste de fixture com conciliação real.

## 9. Critérios de não avanço

- Contrato não diferencia falha de fonte e zero válido.
- Disponibilidade futura depende de soma sem datas ou identidade por nome de produto.
- Reembolso não tem fonte/estado, ou sua dedução pode acontecer duas vezes.
- Forecast publica probabilidade sem distribuição válida ou benchmark sem proveniência.
- Caso/tarefa pode duplicar por retry ou perder alteração em reinício.
- Interface e IA aplicam regras comerciais conflitantes no corte.
- Permissões, isolamento ou revalidação de ação não demonstrados.
- Critério de aceite depende de parâmetro de negócio que foi inventado pelo agente.
- Entrega só funciona em cenário feliz ou esconde pendência crítica em comentário final.

## 10. Encerramento e passagem para a próxima leva

O coordenador só encerra a leva quando a matriz de aceite do escopo estiver demonstrada e a condição local/alvo corretamente registrada. Os critérios associados AT07–09 são avaliados no contrato/adapter local e nos gates GF/GR correspondentes, sem expandir o núcleo para uma reconstrução integral. Se o piloto externo do núcleo não foi possível, G4 permanece pendente, mesmo com código aceito localmente.

GF/GR ficam identificados em separado: a aceitação de uma leitura que informa indisponibilidade não significa aceitação do forecast real ou conciliação real. O núcleo deve exibir essas limitações no produto e o centro deve atribuir os trabalhos restantes.

O relatório final deve responder:

1. Qual definição e fonte passaram a ser oficiais?
2. Quais consumidores foram migrados e quais ainda usam cálculo legado?
3. Como atraso, dado ausente e reembolso alteram a orientação?
4. O que acontece em falha, repetição e mudança concorrente?
5. Qual forecast está qualificado, em qual amostra/horizonte, e quais limites permanecem?
6. Quais decisões a pessoa consegue tomar/encaminhar e como são acompanhadas?
7. Quais evidências sustentam a aceitação e qual revisão está no ambiente alvo?

O desenho da Home 3.0 e o planejamento de outras frentes podem avançar com contratos locais estáveis e limitações registradas, mesmo enquanto uma validação externa estiver pendente. A liberação de recursos dependentes exige os gates relevantes; trabalho de desenho não equivale a homologação. Levas posteriores continuam propostas no centro de operações.
