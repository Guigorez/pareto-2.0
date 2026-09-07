# Pareto 3.0 — Avaliação do L1-00 e pedido de revisão

- Data: 07/09/2026. Responsável: coordenador desta conversa.
- Resultado: **RETRABALHO documental; contratos ainda não aceitos para implementação.**
- Referências: [centro](../PARETO_3_0_CENTRO_DE_OPERACOES.md), [cartão L1-00 e plano](PARETO_3_0_LEVA_01.md), [entrega avaliada](PARETO_3_0_L1_BASELINE.md).
- Base: checkout `4db068e`; baseline não commitado, SHA-256 `98626FC368BBE28C0F69FD214678C00FAE90B902763EAB5A0F3AAC9A7CD11C8E`. Linhas abaixo referem-se a essa versão.
- Método: inspeção estática pelo coordenador e revisão independente de `revisar_fundacao_v3`. Nenhum teste de aplicação, consulta a dados produtivos ou implementação nesta avaliação.

## Parecer

O inventário contém achados úteis, incluindo o reuso de `InventoryPolicy.inbound_by_period`, o consumo de Refund pela DRE, a perda de evidências no processador Shopee e os estados enganosos da interface. Preservar e precisar esses achados; não reiniciar o diagnóstico.

A especificação ainda não cumpre os critérios do L1-00: ausência precisa ter representação concreta, fontes devem sustentar os adapters e nenhum prazo ou percentual pode ser presumido. O aceite anterior registrado em LOG-007 fica substituído pela reavaliação LOG-008, com o histórico preservado. Verificação de whitespace não demonstra integridade semântica de contratos.

## Correções obrigatórias

### R01 — Separar propostas de políticas aprovadas

**Evidência:** baseline:425 fixa expiração do forecast em sete dias; :531 recomenda aumento de preço de 5% a 10%; :543 fixa validade de 24h a 48h. Q01–Q02 (:695–711) propõem D+2, aduana +10 dias, ACOS 8%, TACOS 4,5%, margem 13% e maturação de três dias. Embora a seção Q rotule propostas, os contratos também prescrevem parâmetros e não definem abstenção suficiente enquanto faltam políticas.

**Revisão exigida:** remover esses números como padrões operacionais; documentar parâmetros sem valor, fonte, responsável, versão e comportamento enquanto pendentes. Números podem aparecer em fixtures explicitamente sintéticas. Q04 deve manter a empresa do piloto em aberto: a alegação de catálogo completo da empresa 1 (:723) precisa de evidência ou ser retirada. Não solicitar ao usuário que homologue arbitramentos técnicos para concluir o diagnóstico.

### R02 — Tornar ausência e precisão temporal representáveis

**Evidência:** contratos 1–3 (:279–416) exigem última sincronização, quantidades recebidas e datas previstas mesmo quando essas informações não existem. A projeção exige booleanos/números de ruptura e perda, sem resultado insuficiente. A regra :414 declara ruptura por todo o horizonte com estoque zero, sem considerar demanda zero ou desconhecida. Granularidades semanal/mensal convivem com dias exatos de ruptura sem convenção intraperíodo.

**Revisão exigida:** definir resultados disponíveis, parciais e indisponíveis com campos compatíveis; propagar essa distinção pelos oito contratos. Especificar unidade, fonte e transformação de cada quantidade; separar estoque físico, reservado, bloqueado e vendável conforme dados comprovados. Diferenciar disponibilidade futura prevista da já realizada. Definir ordem de entradas/saídas, limites dos períodos, horizonte insuficiente e restrições de desagregação. Recebimento histórico desconhecido não pode virar zero por migration/default. SKU canônico não deve ser definido apenas como texto sem caracteres especiais: documentar mapeamento e tratamento de colisões.

**Exemplos exigidos:** falha de fonte; nenhum recebimento informado; consulta vazia válida; demanda zero; demanda desconhecida; recebimento parcial; entrada no meio de período semanal. Não é necessário escrever testes de aplicação no L1-00.

### R03 — Corrigir o contrato consultivo de reembolso e sua fonte

**Evidência de fonte:** a proposta :717 pretende consultar colunas originais em `marketplace_sales_uploads`. Entretanto, [models.py](../backend/app/modules/finance/marketplace/models.py):11–65 define metadados/resumos e registros normalizados; [services.py](../backend/app/modules/finance/marketplace/services.py):288–327 persiste esses campos, sem os dois campos originais citados. O fluxo inspecionado não comprova retenção do arquivo bruto para recuperá-los.

**Evidência semântica:** o contrato :467–521 mistura solicitação, aprovação, contestação e liquidação em um enum; exige valores financeiros e estado físico conhecidos; não representa movimentos parciais/recuperações de modo suficiente. As regras :519–520 prescrevem reconhecimento na DRE e alteração de `Inventory.quantity`. O código atual [dre_service.py](../backend/app/modules/finance/dre_service.py):334–342 consulta `APPROVED` por `request_date`; essa observação não estabelece, sozinha, a política contábil correta.

**Revisão exigida:** apresentar matriz campo → fonte realmente persistida → disponibilidade/limite. Onde não houver fonte, retornar ausência e registrar eventual preservação em novas ingestões ou reimportação como trabalho a avaliar, sem prometer recuperação histórica. Separar solicitação/decisão, movimentos financeiros, devolução física e recuperação; admitir dados desconhecidos e parcialidade, com identificadores de movimento e origem. Documentar precisão monetária e prevenção de dupla dedução. Não impor nova competência contábil nem escrita em estoque/DRE neste adapter. A perda de uma coluna Shopee é comprovável; a perda financeira total não pode ser inferida sem conciliar a semântica dos totais da origem.

### R04 — Reconciliar corretamente o hardening e o forecast

**Evidência:** baseline:198–200 chama Gate 2 de benchmark. No [plano de hardening](FORECASTING_ENGINE_HARDENING_PLAN.md), Gate 2 é estoque/compras; Gate 3 é backtesting; Gate 4 é providers. A seção 8 registra trabalho anterior que precisa ser reconciliado. O [relatório de benchmark](BENCHMARK_PARETO_VS_TIMESFM_MASTER_REPORT.md):4–20 descreve 20 SKUs reais, de uma empresa, com estimativa de demanda latente; classificá-lo simplesmente como dados sintéticos é incorreto. A flag e a capability citadas no baseline existem no código, mas não bastam para auditar todos os gates.

**Revisão exigida:** mapear requisito, código/teste/artefato existente, limite e pendência; separar evidência histórica de verificação executada agora. Não repetir trabalho já implementado nem herdar homologação. No contrato, representar provider indisponível sem exigir execução e previsão inexistentes. Explicar compatibilidade com o schema atual de quantis obrigatórios; não fabricar distribuição. Diferenciar os gates históricos de GF da leva atual. Qualificação de forecast não concede autorização para ações comerciais automáticas.

### R05 — Completar rastreabilidade e invalidação

**Evidência:** `ReadingContext` não inclui versão do snapshot; os contratos não o incorporam explicitamente. O fingerprint de decisão (:562–566) contempla estoque, compra e data ADS, mas não todas as dependências usadas, como política, execução do forecast e reembolso. O caso oferece uma entidade principal sem estabelecer vínculo entre causa e múltiplos itens afetados.

**Revisão exigida:** documentar composição dos contratos, versões e proveniência; matriz de dependências por decisão, incluindo estado ausente/indisponível; gatilhos de invalidação e resultados obsoletos. Definir identidade da causa, entidades afetadas, recorrência/reabertura do caso e vínculo idempotente com tarefas existentes. Demonstrar conceitualmente que duas mudanças da mesma importação não duplicam trabalho, e que duas causas distintas não se sobrescrevem.

### R06 — Especificar recuperação e isolamento sem ampliar L1-05

**Evidência:** evento :627–666 não explicita versão do agregado, versão do payload ou causalidade. O worker :677–681 busca `PENDING`, mas o contrato permite `FAILED` sem definir retorno à fila. `SKIP LOCKED` e outbox são mecanismos úteis, porém a descrição não resolve falha após efeito e antes de confirmação, nem ordem de versões. A proposta de substituir todas as rotinas financeiras/operacionais com `BackgroundTasks` amplia o corte.

**Revisão exigida:** limitar implementação ao evento de disponibilidade e seus efeitos previstos. Descrever transações/claims, recuperação de trabalho interrompido, tentativas, deduplicação atômica de efeitos e rejeição/reconciliação de versões antigas. Mapear sessão/tenant e autorização dos leitores, mutações e worker com fontes reais; `company_id` isoladamente não prova autorização. Registrar modo de execução, limitações operacionais e alternativas curtas para Q07 como proposta técnica. Não afirmar garantias já demonstradas por um desenho documental.

### R07 — Entregar mapa utilizável e corrigir estados de governança

**Evidência:** seção 6 (:735–755) declara a esteira desbloqueada e L1-00 concluído, enquanto o cabeçalho entrega o documento à avaliação. O inventário de achados não substitui completamente a matriz de dados/fonte/dono/consumidor exigida no cartão.

**Revisão exigida:** manter o documento entregue para revisão até novo aceite. Acrescentar matriz compacta do exemplo da leva: dado, fonte ativa/campo, dono do domínio, cálculo, consumidor, ausência, pacote responsável e dependência Q. Onde rota ou campo ainda não existe, marcar como proposto. Preservar os achados comprovados e registrar correções de afirmações anteriores. Não congelar contratos nem liberar pacotes por conta própria.

## Briefing para devolver ao agente

> Revise apenas `docs/PARETO_3_0_L1_BASELINE.md`, atendendo R01–R07 desta avaliação. Leia novamente o centro, o plano L1 e o cartão L1-00. Preserve o diagnóstico verificável e corrija as lacunas apontadas com referências ao código. Entregue, no próprio baseline, uma tabela R01–R07 → correção → seção/evidência → pendência residual. Não escreva aplicação, migration, dependências ou regras comerciais. Não edite o centro nem marque aceite; envie o relatório ao coordenador. Q01–Q04 podem permanecer abertas com comportamento explícito de indisponibilidade, sem inventar padrões para fechá-las.

## Critério para nova avaliação e próximo passo

1. R01–R07 respondidos com evidências e sem contradições entre tipos, regras e pendências.
2. Casos documentais de ausência, temporalidade, reembolso parcial e falha/reprocessamento representáveis nos contratos.
3. Fontes existentes separadas das propostas, permissões e consumidores identificados, escopo de cada pacote preservado.
4. Links/whitespace verificados; relatório distingue revisão documental de testes e produção.

Após o aceite do L1-00 revisado, **a primeira implementação recomendada continua sendo L1-01: estados honestos da Home e notificações**. L1-02 segue a dependência de Q01 para a fonte real; núcleo com fixtures permanece previsto no plano. Este parecer não delega implementação nem altera políticas de negócio.

Risco desta entrega documental: outro executor consumir o aceite anterior ou o baseline ainda sem revisão. Mitigação: centro aponta para este parecer; baseline original preservado para rastreabilidade. Não há migração; qualquer revisão de decisão deve ser registrada em nova entrada no centro, mantendo o histórico.

## Segunda avaliação — revisão recebida em 07/09/2026

Baseline revisado: SHA-256 `94898AEAF8293B6313E9C3F69D0820FE993685C72FCF0450A36B7F0EEBA0BA46`, checkout `4db068e`. O LOG-010 registra aceite integral por outro executor. A conferência do coordenador desta conversa reconhece avanços, mas **não confirma atendimento integral de R01–R07**.

### Pendências residuais para o agente de diagnóstico

1. **R02 — ausência ainda convertida em zero.** Contrato 5.2 usa `remaining_quantity = ordered_quantity - (received_quantity ?? 0)`; contrato 5.3 calcula vendável com `(blocked ?? 0)`. Exemplos 1, 2 e 5 atribuem zero ao estoque indisponível, assumem todo recebimento desconhecido como pendente e atribuem saída zero à demanda desconhecida. Corrigir tipos, fórmulas e exemplos em conjunto; distinguir quantidade desconhecida de não aplicável comprovado. Não basta manter o campo original nulo se o cálculo subsequente presume zero. Falha de estoque também não é `INSUFFICIENT_HORIZON`.
2. **R02 — exemplo temporal inconsistente.** No exemplo 7, estoque inicial 20 e consumo de 10 por dia atendem segunda e terça. Chegada na abertura da quarta não gera um dia de demanda perdida na terça. Declarar momento da chegada, ordem dos fluxos e distribuição intraperíodo; recalcular o exemplo de acordo com a convenção, sem inferir precisão diária a partir do agregado semanal.
3. **R03 — reembolso parcial e desconhecido incompletos.** `already_deducted_in_payout` continua booleano obrigatório; recuperação exige quantidades numéricas e enum sem `UNKNOWN`. Um único bloco financeiro por sinal não define identificação de item/movimento nem sequência de estornos parciais/recuperações. Representar evidência ausente, múltiplos movimentos e deduplicação, sem exigir construir o módulo completo. Lista vazia em fonte incompleta não comprova taxa de reembolso zero; explicitar completude, período e denominador no exemplo 3.
4. **R06 — retomada ainda não fecha o ciclo.** Seção 6.2 deixa falha em `FAILED`, mas a busca considera apenas `PENDING` ou `CLAIMED` expirado. Definir reentrada/backoff e limites. Explicitar transação dos efeitos/ack e proteção contra worker antigo após expiração do lease; comparação de versão deve ser atômica e por origem/agregado correto. `SET search_path` não demonstra isolamento absoluto: mapear origem confiável do schema, ciclo da sessão e autorização do processamento. Distinguir desenho proposto de garantia validada.
5. **R04 — atribuição histórica errada.** A revisão chama a amostra de AnimoShop (tabela R04 e seção 3.3). O relatório citado identifica **Novoon, empresa 2**, com 20 SKUs reais. Corrigir essa atribuição; não é impedimento para o pacote de interface.

Complemento da revisão independente: `backend/app/core/company.py` admite schema `public`, e `backend/app/modules/inventory/models.py` identifica estoque por empresa. Portanto, explicitar filtros por `company_id` e validação de vínculos tarefa/caso nas leituras/mutações, inclusive com IDs de negócio iguais entre empresas. O schema complementa esses controles; não os substitui. Registrar também o checkpoint por agregado e a regra de reabertura de casos resolvidos.

### Decisão de sequência delimitada — LOG-011

**L1-00: ACEITE PARCIAL do diagnóstico; contratos de backend em RETRABALHO. L1-01: PRONTO PARA ENCAMINHAMENTO.** A dependência geral de aceite integral do baseline fica flexibilizada somente para L1-01, cujos caminhos e defeitos foram conferidos diretamente: Home, hooks de vendas/estoque, API de Home, NotificationMenu e router de notificações. Essa correção independente não consome os novos contratos com pendências e não precisa esperar a matemática de reposição ou o worker.

O [briefing L1-01](PARETO_3_0_L1_01_BRIEFING.md) delimita os arquivos, ações e evidências. Demais liberações não são concedidas por esta exceção; contratos pendentes devem ser corrigidos antes dos pacotes consumidores. O histórico da primeira avaliação e do LOG-010 é preservado, com esta decisão posterior prevalecendo no centro.

Nenhum implementador foi despachado por esta avaliação. Próximo passo: Matheus encaminhar o briefing ao seu agente; agente de diagnóstico corrigir somente as pendências documentais acima. Não houve código de aplicação, teste de runtime ou validação produtiva pelo coordenador nesta rodada.

Verificação documental desta rodada: links locais e blocos Markdown do centro, avaliação e briefing conferidos; whitespace dos dois documentos de entrega e `git diff --check` aprovados. `git status` confirmou apenas documentação no diff; hash do baseline permaneceu inalterado durante a revisão. Resultados vinculados ao LOG-011.
