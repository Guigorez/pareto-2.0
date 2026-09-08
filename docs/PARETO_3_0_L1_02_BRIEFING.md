# Pareto 3.0 — Parte dois: disponibilidade futura (L1-02)

**Executor:** Gemini 3.8 Flash. Execute diretamente, sem subagentes. Entregue implementação e verificações; o Codex avaliará L1-01 e L1-02 depois das entregas, conforme pedido de Matheus. Não aprove os próprios pacotes.

**Leitura:** [AGENTS.md](../AGENTS.md), seção 0 e Q01 do [centro](../PARETO_3_0_CENTRO_DE_OPERACOES.md), cartão L1-02 do [plano](PARETO_3_0_LEVA_01.md). Este briefing resolve a orientação de execução enquanto o baseline ainda contém inconsistências R02. Não replique suas fórmulas com `?? 0` para valores desconhecidos.

## Resultado esperado

Uma consulta interna de disponibilidade por empresa e SKU, com entradas datadas e projeção temporal determinística, pronta para ser consumida por outros módulos. O mesmo dado deve ter a mesma interpretação em todos os consumidores. Nesta entrega técnica, fontes sem a definição de disponibilidade vendável Q01 retornam estado parcial/indisponível; cenários sintéticos validam o motor sem serem apresentados como previsão oficial.

O L1-02 completo inclui a integração qualificada com fontes e consumidores. Se Q01 continuar aberta, declare essa integração pendente no relatório; não classifique o pacote inteiro como concluído só porque o núcleo e as fixtures passaram.

## Arquivos e limites

- Inspecione `backend/app/modules/purchase/models.py`, os serviços de compras/estoque, `backend/app/modules/inventory/models.py`, `backend/app/modules/forecasting/decision_engine.py` e seus testes existentes.
- Pode criar contratos, serviço de projeção e adapters internos em compras/estoque, com testes em `backend/tests/`. Escolha nomes conforme a organização existente e liste-os no relatório.
- Pode ajustar o motor temporal existente para compartilhar funções puras necessárias ao cálculo, preservando a API e os resultados já cobertos de `recommend_purchase`.
- Pode preparar adapters internos para Luneta/Nala, com testes de contrato; não ativar a substituição de recomendações reais enquanto faltar a fonte/política indispensável. Registre quais consumidores permanecem legados.
- Documente a semântica final em `docs/PARETO_3_0_L1_02_CONTRATO.md`, de forma curta, com exemplos verificáveis e fontes. A correção R02 do domínio de estoque fica consolidada nesse contrato para avaliação; não reescreva o baseline inteiro nem o centro.
- Preserve L1-01 e todas as alterações alheias. Não edite frontend, modelos/tabelas existentes, migrations, dependências, endpoints públicos, OpenAPI/tipos gerados ou infraestrutura nesta etapa. Eventos, tarefas, ADS, refunds e qualificação do forecast pertencem aos outros pacotes.

## Execute nesta ordem

### 1. Feche o contrato mínimo no código

Modele empresa, identidade canônica de SKU/variante, unidade, referência temporal/fuso, horizonte, fontes/versões, estado de leitura e motivos de indisponibilidade. Diferencie sucesso com dados, vazio válido, parcial, dado desconhecido e falha da fonte. Não é necessário criar uma plataforma genérica de contratos.

- Quantidade restante só é calculável quando total e recebido são conhecidos, na mesma unidade e conciliados. Recebido desconhecido não significa zero recebido.
- Bloqueado desconhecido não significa zero bloqueado. Mantenha a posição física/reservada comprovada separada da afirmação de estoque vendável. Zero e não aplicável precisam de origem verificável.
- Campos de estoque, entradas ou demanda ausentes não recebem números fictícios para satisfazer o schema. Resultados dependentes ficam nulos/indisponíveis com motivo próprio; falha de ERP não é horizonte insuficiente.
- Preserve SKU e variante por identificadores/mapeamentos comprovados. Não normalize retirando caracteres nem agregue por nome. Exponha colisão ou vínculo não encontrado.
- Separe marco previsto/realizado e elegibilidade futura de mercadoria já incorporada ao estoque. Recebido físico não prova estoque vendável.

### 2. Implemente a leitura das fontes existentes

Use classes ORM concretas e relações reais. Cada consulta e vínculo deve respeitar empresa autorizada; schema compartilhado exige também filtros por empresa. Valide entradas antes de calcular.

Retorne os marcos existentes de compras com sua semântica comprovada. Sem Q01, não derive disponibilidade de `date_aduana`, não trate `date_entregue` automaticamente como estoque vendável e não acrescente buffers. Quantidades/data sem fonte devem permanecer desconhecidas. Draft, cancelamento e etapas não mapeadas não podem ser silenciosamente promovidos a entrada confirmada; registre por que um item não foi qualificado.

Não crie `received_quantity=0` em registros históricos. Sem compras qualificadas, diferencie consulta completa realmente vazia de registros existentes porém insuficientes para projetar. Falha SQL deve chegar como erro/indisponibilidade, não lista vazia.

### 3. Implemente a projeção e avalie o reuso

O motor atual já usa `InventoryPolicy.inbound_by_period` e disponibilidade cumulativa em `recommend_purchase`. Reutilize o cálculo comum quando adequado. Essa função também exige distribuição de forecast e calcula compras: **não fabrique quantis nem políticas de compra para calcular uma trajetória determinística**. Se necessário, extraia a função temporal compartilhada com testes de regressão. Explique qualquer cálculo novo que não possa ser reutilizado.

Documente e teste a convenção técnica: referência do estoque inicial, início/fim dos períodos e momento de inclusão das entradas. Para fixtures diárias, use entradas no início do dia, antes da demanda do dia; isso é uma convenção do cenário, não uma inferência sobre horário real de recebimento.

Demanda semanal/mensal não gera precisão diária sem distribuição explícita. Saldo acumulado teórico não é automaticamente estoque físico negativo, venda perdida ou pedido em atraso: identifique a métrica e suas limitações. Sem política/modelo pertinente, perda financeira e vendas perdidas não são apuradas.

Detecte intervalo sem cobertura antes da reposição, entradas além do horizonte e insuficiência dos dados. Demanda conhecida zero não gera demanda não atendida; demanda desconhecida não vira zero. Repetir a consulta com as mesmas entradas deve produzir o mesmo resultado de cálculo.

### 4. Verifique os casos de negócio

Use testes reais do serviço e adapters com fixtures identificadas, sem depender de LLM ou pesos do TimesFM:

| Caso | Evidência esperada |
|---|---|
| 100 unidades, demanda 10/dia, reposição 500 na abertura do dia 40 | Cobertura inicial atende dias 1–10; déficit de cobertura antes da entrada nos dias 11–39. Não afirmar cobertura contínua por soma antecipada da carga |
| 20 unidades na segunda, demanda 10/dia, entrada na abertura da quarta | Segunda e terça atendidas; não inventar um dia de demanda perdida na terça |
| Duas entradas em datas diferentes; alteração de data | Cada entrada afeta somente o período correto; recalcular muda a trajetória |
| Total 1.000, recebido 400 comprovado e conciliado | Saldo de entrada 600; quantidade já incorporada não é contada duas vezes |
| Recebido, bloqueio, estoque ou demanda desconhecidos | Resultado dependente indisponível; nenhum zero ou total presumido |
| Consulta vazia válida versus falha SQL | Estados diferentes e propagados ao adapter consumidor |
| Sem demanda versus demanda zero | Falta de referência não é estabilidade; zero conhecido não gera perda presumida |
| Fonte só tem aduana, draft/cancelado, etapa ambígua | Nenhuma entrada qualificada por inferência; motivo rastreável |
| Mesmo SKU/ID em duas empresas; variantes distintas | Nenhuma mistura de fontes ou quantidades |
| Horizonte curto e previsão semanal sem distribuição diária | Limite explícito; sem data diária ou cauda inventada |

Execute os testes direcionados de projeção/adapters e a suíte existente de `test_forecasting_decision_engine.py` se houver alteração no motor, além das verificações de lint/tipos aplicáveis no backend. Registre comandos e resultados reais. Não amplie para suites sem relação nem declare ambiente validado por fixtures.

## Entrega para revisão conjunta

Relatório curto: arquivos alterados; contrato e convenção; funções reaproveitadas; fontes disponíveis/pendentes; testes executados; limitações e reversão do diff. Destaque separadamente a integração real que depende de Q01. Não modifique ou aprove L1-01: apenas preserve seu diff para o Codex revisar ambos depois. Não comece L1-03.
