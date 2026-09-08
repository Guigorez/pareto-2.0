# Inteligência de tarefas — revisão das fases 0 e 1

Data: 06/09/2026  
Status: implementação parcial; correções necessárias antes de considerar as fases concluídas.  
Natureza: revisão de código e execução direcionada de testes. Este documento não implementa as correções.

## 1. Conclusão

A entrega adicionou vínculos operacionais, leitura financeira, achados determinísticos e sincronização entre plano de foco e checklist. São fundamentos úteis para o módulo inteligente inspirado no LifeOS.

Entretanto, o relatório de implementação afirma garantias que ainda não estão completas no código: autorização de todos os caminhos de leitura, invalidação de revisão por alterações financeiras e fonte única de critérios em todos os fluxos.

Fechar as correções abaixo antes de homologar o piloto visual ou ampliar a assistência de IA. Preservar o foco do projeto: tarefa conectada a dados reais, orientação para execução, evidências e revisão humana. Não reabrir o redesenho geral de organização, menu ou permissões.

## 2. Evidências e limites da revisão

Documentos relacionados:

- `docs/PARETO_TASK_INTELLIGENCE_IMPLEMENTATION_PLAN.md`: plano principal.
- `docs/PARETO_TASK_INTELLIGENCE_FASE_0_1_RELATORIO.md`: relatório da implementação revisada.
- `O_QUE_FOI_FEITO.md`: síntese da entrega.

Comando executado dentro de `backend`, usando o ambiente virtual do projeto:

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_task_execution_context.py tests/test_task_deterministic_workflow.py tests/test_task_evidence_workflow.py tests/test_task_lifecycle_contract.py tests/test_task_approval_workflow.py tests/test_focus_copilot.py -q -p no:cacheprovider
```

Resultado: **13 passed, 10 warnings**, em 12,66 segundos.

Esses testes comprovam os cenários selecionados. Não equivalem à suíte completa nem comprovam o percurso autenticado no navegador. Não foram realizadas alterações no banco, chamadas pagas de IA ou publicação durante a revisão.

`alembic heads` retornou um único head local: `20260906190000`. Isso não comprova que a migration está aplicada no banco conectado, nem valida a continuidade com migrations presentes em versões anteriores do projeto.

Os caminhos abaixo são relativos à raiz do repositório. As constatações descrevem a versão inspecionada e devem ser rechecadas após alterações de outros agentes.

## 3. Achados e correções

### R01 — Listagem de vínculos sem autorização de leitura da tarefa

Prioridade: **P1 — corrigir antes de disponibilizar o endpoint**.

Local: `backend/app/modules/tasks/focus_router.py::list_resource_links` e `resource_service.py::list_resource_links`.

A rota passa empresa e tarefa ao serviço, sem resolver o ator ou verificar a visibilidade da tarefa. O serviço filtra por empresa e tarefa, mas não recebe o ator. Conhecer o ID de uma tarefa privada da mesma empresa permite solicitar seus vínculos, incluindo seletores e identificadores operacionais.

Correção:

- Resolver o ator autenticado e verificar visibilidade antes de retornar qualquer vínculo.
- Centralizar a checagem na fronteira apropriada do serviço para evitar consumidores desprotegidos.
- Retornar a mesma resposta de recurso não encontrado para tarefa inexistente e tarefa privada não autorizada.

Aceite: proprietário autorizado recebe os vínculos; outro usuário da mesma empresa não recebe dados da tarefa privada; usuário de outra empresa também não recebe dados. Cobrir a rota, não apenas o serviço.

### R02 — Detecção de revisão desatualizada não está conectada à submissão

Prioridade: **P1 — integridade da revisão**.

Local: `resource_service.py::get_task_execution_context`, `service.py::_approval_snapshot`, `submit_task_for_review` e `decide_task_approval`.

A projeção procura `operational_fingerprint` no snapshot da última revisão. O snapshot gerado pelo fluxo normal não grava esse campo. A comparação só acontece se o valor existir; portanto, alterações financeiras não ativam a proteção prometida nesse fluxo.

Além disso, a observação retornada pelo contexto é calculada na leitura. O endpoint de verificações chama a mesma função; isso não demonstra persistência de uma avaliação vinculada à submissão.

Correção:

- Capturar a avaliação operacional no envio, com vínculos, seletores, versões/fingerprints e regras usadas.
- Revalidar as fontes antes da decisão e impedir aprovação silenciosa de dados alterados.
- Preservar a submissão original e registrar necessidade de nova conferência.
- Tratar snapshots antigos sem fingerprint como não verificados, sem assumir que continuam atuais.
- Diferenciar impossibilidade de consultar uma fonte de alteração efetiva dos dados.
- Incluir mudanças de vínculos/seletores e dos campos relevantes no cálculo de validade.

Aceite: submeter pelo endpoint real, alterar um lançamento relevante e tentar aprovar. O sistema deve exigir reavaliação; o histórico original permanece íntegro. Repetir com remoção de vínculo e revogação de acesso.

### R03 — Migração de critérios depende da ordem de navegação

Prioridade: **P1 — integridade da conclusão**.

Local: `focus_service.py::get_task_focus_plan` e `service.py::assert_task_completion_ready`.

Os critérios antigos do JSON são migrados ao abrir o plano, quando o checklist retornado está vazio. O bloqueio de conclusão consulta o checklist normalizado, sem garantir previamente essa migração. Uma tarefa com critérios obrigatórios somente no JSON pode ser concluída por outro caminho antes de abrir o plano.

O fallback de subtarefas também precisa ser considerado: ele pode fazer a leitura retornar um checklist não vazio e impedir a importação dos critérios adicionais do plano.

Correção:

- Fazer backfill explícito e idempotente, ou garantir a normalização antes de qualquer decisão de conclusão.
- Definir como combinar critérios já normalizados, subtarefas e critérios antigos sem perder requisitos ou marcações.
- Preservar autoria e datas conhecidas. Não atribuir ao leitor a realização de um critério histórico.
- Não tratar falha de banco como migração bem-sucedida.

Aceite: criar tarefa com critério obrigatório pendente apenas no JSON e tentar concluir sem consultar o plano. A conclusão deve ser recusada. Cobrir também coexistência com checklist normalizado e subtarefas.

### R04 — Estado global de foco ainda pode projetar critérios antigos

Prioridade: **P2 — consistência entre superfícies**.

Local: `focus_service.py::get_focus_state` e `_focus_plan_response`.

O estado global chama `_focus_plan_response(focus_plan)` sem o checklist canônico. Nesse caso, a função usa o JSON salvo no plano. Alterar o checklist normalizado pode deixar o foco global divergente do editor e do contexto da tarefa.

Correção: todas as projeções públicas devem obter critérios da mesma fonte canônica. A representação antiga, se mantida temporariamente, não pode decidir o que o usuário vê como concluído.

Aceite: alterar um critério pela API de checklist e verificar a mesma marcação no plano, contexto da tarefa e estado global de foco, sem precisar salvar novamente o plano.

### R05 — Próxima ação não respeita todas as pré-condições

Prioridade: **P1 — contrato de execução incorreto**.

Local: `resource_service.py::get_task_execution_context`.

Diversos ramos definem `is_executable=True` diretamente para desbloquear, cumprir critério ou enviar revisão. A projeção não aplica todas as checagens de edição, dependências, evidências e estado terminal usadas nos comandos reais.

Isso não comprova que o backend permita uma escrita indevida, mas faz a interface prometer ações que podem ser recusadas. Ausência de achados também pode ocorrer por acesso negado, recurso inexistente ou falta de dados; esses casos não devem levar à conclusão de que está pronto para revisão.

Correção:

- Reutilizar políticas e pré-condições dos comandos existentes.
- Diferenciar navegar/consultar de alterar um lançamento ou uma tarefa.
- Tratar encerramento, espera por terceiros, revisão pendente, dependências e dados indisponíveis antes de escolher a próxima ação.
- Informar motivo de bloqueio sem revelar dados inacessíveis.

Aceite: usuário somente leitura não recebe alteração como executável; tarefa encerrada não recebe execução pendente; dependência/evidência obrigatória impede a recomendação prematura de envio.

### R06 — Adaptador financeiro reintroduz autorização por nome de cargo

Prioridade: **P1 — manter autorização canônica**.

Local: `backend/app/modules/tasks/adapters/finance_adapter.py::actor_can_view_finance`.

A função aceita nomes como `admin`, `finance`, `financial` e `gestor_financeiro` como alternativa às capacidades. Essa regra paralela contraria a migração de acesso e torna o adaptador dependente de como cada chamador monta o ator.

Correção: usar o contrato canônico de acesso financeiro, considerando vínculo ativo, empresa, escopos efetivos e administração técnica explícita. Conferir compatibilidade com concessões por equipe já aceitas no domínio; não inventar uma nova política de leitura no adaptador.

Aceite: nome de cargo isolado não concede acesso; concessão válida funciona; concessão revogada ou de outra empresa não funciona. Testar perfis reais do produto sem fixar pessoas no código.

### R07 — Seletores temporais permissivos e limite mensal incorreto

Prioridade: **P2 — confiabilidade dos dados consultados**.

Local: `resource_service.py::create_resource_link` e `finance_adapter.py::resolve_financial_period`.

Não há validação completa de intervalo e tipos. Valores não textuais podem passar pela criação e receber um padrão na resolução. O fim do período padrão é o primeiro dia do mês seguinte, enquanto a consulta usa comparação inclusiva `<=`; isso inclui um dia indevido.

Correção:

- Usar parâmetros tipados, intervalo válido e base temporal explícita.
- Escolher limites inclusivos com último dia correto ou intervalo com fim exclusivo, documentando o contrato.
- Rejeitar valores inválidos em vez de substituí-los silenciosamente.
- Definir se ausência de período exige entrada do usuário ou gera um período concreto persistido; evitar que uma tarefa antiga mude de mês silenciosamente.
- Limitar volume consultado conforme o uso do piloto, sem truncar resultados silenciosamente.

Aceite: cobrir virada de mês/ano, fevereiro bissexto, datas invertidas, tipo incorreto e início do mês seguinte. Dados fora do recorte não entram nos totais ou achados.

### R08 — Deep links ainda não completam a navegação proposta

Prioridade: **P2 — completar na fase visual**.

Local: `finance_adapter.py` e `frontend/src/app/financeiro/lancamentos/page.tsx`.

O adaptador gera links com período e `posting_id`, mas a página inspecionada não interpreta esses parâmetros para selecionar o lançamento e aplicar o recorte. Gerar a URL não equivale a entregar o atalho funcional.

Correção: definir e implementar parâmetros suportados, incluindo base temporal quando aplicável; abrir ou destacar o registro correto, respeitar autorização e oferecer retorno à tarefa. Parâmetros inválidos devem ter tratamento explícito.

Aceite: partir de um achado, abrir o lançamento correto, corrigir pela tela existente, retornar e verificar novamente a tarefa. Validar no navegador.

## 4. Ajustes adicionais de produto e documentação

- `MISSING_CATEGORY` é aplicado a qualquer lançamento sem categoria. Até validar as exceções empresariais, diferenciar campo ausente de inconsistência obrigatória; não impor uma regra contábil ainda não acordada.
- Os critérios obrigatórios do procedimento precisam ser protegidos ao sincronizar sugestões. Evitar que a simples classificação da origem como `ai` ou `manual` determine se um requisito empresarial pode desaparecer ou se tornar opcional.
- Confirmar a correspondência entre evidência do plano e evidência usada no bloqueio de conclusão. Separar a apresentação em três grupos não garante integração das fontes.
- Regenerar e conferir OpenAPI e tipos quando os contratos finais estiverem corrigidos.
- Atualizar o relatório e a síntese da entrega: trocar declarações de conclusão integral por estado parcial até comprovar os critérios abaixo.

## 5. Ordem recomendada de correção

1. R01 e R06: leitura privada e autorização financeira.
2. R03 e R04: normalização e projeção consistente dos critérios.
3. R02: observação persistida na revisão e revalidação dos dados.
4. R05 e R07: próxima ação confiável e recorte temporal correto.
5. Testes dirigidos para cada falha, contratos gerados e regressão dos fluxos afetados.
6. R08 e painel visual: demonstração de execução financeira, correção e revisão.

Não alterar dados de produção como parte de uma simples revisão. Backfill e migrations devem ser preparados, validados e executados no contexto da implementação correspondente.

## 6. Critérios de encerramento da correção

- [ ] A listagem de vínculos respeita privacidade da tarefa e empresa.
- [ ] O adaptador usa exclusivamente a política canônica de acesso.
- [ ] Critérios antigos são preservados e bloqueiam conclusão independentemente da navegação.
- [ ] Plano, contexto e foco global exibem o mesmo checklist.
- [ ] Submissão registra a avaliação operacional realmente revisada.
- [ ] Alterações relevantes exigem reavaliação antes de aprovar.
- [ ] Ações sugeridas concordam com permissões e pré-condições dos comandos.
- [ ] Ausência de acesso/dados não é interpretada como entrega regular.
- [ ] Seletores temporais são tipados e consultam exatamente o intervalo informado.
- [ ] Critérios e evidências obrigatórios não podem ser descartados por sincronização de sugestões.
- [ ] Contratos e documentação refletem o comportamento testado.
- [ ] Atalhos e percurso executor → revisor foram validados na fase visual.

## 7. Próximo marco do projeto

Após as correções, demonstrar uma tarefa de conferência financeira que consulta o período certo, mostra uma pendência real, abre o registro correspondente e permite verificar a correção antes da revisão de André. A pessoa executora é determinada pelas atribuições existentes; Camila continua sendo o cenário de validação previsto no plano.

Essa demonstração funciona sem IA. A assistência especializada entra depois, sobre fatos autorizados e verificáveis, com controle de consumo. O widget reutilizará os mesmos contratos quando a experiência web estiver validada.

## 8. Segunda revisão após a implementação das correções R01–R08

Data: 06/09/2026. Status: **houve avanço, mas a homologação integral ainda não é sustentada pelo código**. Esta seção complementa os achados históricos acima e registra a situação após a nova entrega.

A mesma seleção de seis arquivos de teste foi executada novamente: **20 passed, 16 warnings, em 5,37 segundos**. Não foi repetido o build do frontend nem realizado E2E autenticado nesta segunda revisão. O resultado de build fornecido pelo outro agente não comprova o funcionamento dos atalhos no navegador.

Melhorias verificadas: R01 agora verifica a visibilidade da tarefa; R02 passou a capturar a avaliação na submissão e compará-la na aprovação; R03 chama a normalização antes da conclusão; R04 passa o checklist para o foco global; R07 corrigiu o último dia do mês. Essas mudanças são úteis, mas há pendências e regressões abaixo.

### S01 — Dependências satisfeitas continuam bloqueando a orientação

Prioridade: P1. Local: `resource_service.py::get_task_execution_context`.

O filtro usa `d.get("satisfied")`, mas `_context_dependencies` retorna `is_satisfied`. Assim, toda dependência retornada é classificada como pendente, inclusive quando a predecessora está concluída.

Correção: alinhar o campo ao contrato e a política de bloqueio ao comando real. Não depender apenas de dependências visíveis para afirmar prontidão quando o backend considera outras; preservar a privacidade com um motivo genérico.

Aceite: predecessora pendente bloqueia; predecessora concluída libera; relação informativa segue a política definida; dependência inacessível não revela conteúdo e não permite uma falsa promessa de execução.

### S02 — Estado cancelado não é reconhecido

Prioridade: P2. Local: `resource_service.py::get_task_execution_context`.

A projeção testa `cancelled`; o ciclo de vida canônico usa `canceled`. Uma tarefa cancelada pode receber orientação para executar ou submeter revisão.

Correção: reutilizar estados canônicos. Aceite: tarefa com `status="canceled"` retorna estado encerrado e nenhuma ação de execução como disponível.

### S03 — Conferência parcial pode sustentar aprovação do período inteiro

Prioridade: P1. Local: `finance_adapter.py::resolve_financial_period` e captura/revalidação operacional.

A consulta carrega até 1.001 registros, mas totais e fingerprint usam somente os primeiros 1.000. O aviso `VOLUME_LIMIT_EXCEEDED` informa o corte, porém a aprovação compara esse fingerprint parcial sem exigir avaliação completa. Alterar um lançamento fora dos primeiros mil, sem mudar sua posição no recorte, pode deixar o hash inalterado.

Correção: tornar a incompletude parte explícita do contrato e impedir aprovação integral de avaliação parcial. Alternativamente, calcular totais e validade sobre todo o conjunto com processamento adequado, limitando apenas a apresentação de detalhes. O resumo não deve apresentar o tamanho da amostra como total do período.

Aceite: cenário com 1.002 registros; modificar o último e tentar aprovar. Exigir nova conferência ou recusar aprovação por avaliação incompleta. Conferir totais, indicação de parcialidade e ausência de perda silenciosa.

### S04 — Normalização confirma a transação dentro da validação

Prioridade: P1. Local: `service.py::ensure_task_criteria_normalized`.

Foi acrescentado `await db.commit()` na rotina chamada pelo bloqueio de conclusão. Esse commit confirma toda a sessão, incluindo alterações anteriores do chamador, e pode liberar locks antes de o comando terminar. Uma falha posterior não consegue desfazer o que já foi confirmado.

Correção: manter a transação sob controle da fronteira do comando. Usar flush para disponibilizar os itens à consulta; se a migração precisar persistir mesmo após uma conclusão recusada, projetar backfill ou transação específica sem confirmar o restante do comando.

Aceite: preparar uma alteração na mesma transação, executar a normalização e forçar falha posterior; verificar que não houve persistência parcial. Cobrir o comando real, não somente a chamada isolada do helper.

### S05 — Requisitos obrigatórios ainda podem virar opcionais

Prioridade: P1. Local: `focus_service.py::_sync_focus_criteria_to_checklist`.

A proteção contra remoção não impede `matched.required = required`. Um critério obrigatório identificado por ID ou título pode receber `required=false`, deixando de bloquear conclusão.

Correção: distinguir requisitos do procedimento de itens livremente editáveis. Sugestão de IA e edição comum não podem reduzir requisitos empresariais. Mudança legítima de procedimento deve ter comando e autorização definidos.

Aceite: aplicar uma proposta que tenta tornar opcional um requisito protegido; ele permanece obrigatório. Garantir também que a normalização não recrie indefinidamente itens antigos já migrados, renomeados ou removidos legitimamente.

### S06 — R06 ainda autoriza por texto de cargo

Prioridade: P1. Local: `finance_adapter.py::actor_can_view_finance` e construção de atores de submissão/revisão em `service.py`.

Foram removidos cargos financeiros textuais, mas `admin`, `administrator` e `administrador` ainda liberam acesso mesmo com `is_superuser=False` e sem acesso efetivo. O teste novo exige esse comportamento. O serviço também deriva `is_superuser` de `actor_role` ao montar o ator para consultar fontes.

Isso não demonstra que uma chamada pública permita falsificar o cargo: a fronteira pode normalizá-lo. Ainda assim, o adaptador mantém a segunda regra de autoridade que R06 deveria eliminar.

Correção: transportar identidade e concessões canônicas pelo serviço, sem reconstruir administração a partir de rótulos. Ajustar o teste para verificar a regra do produto, incluindo administrador explícito e cargo textual sem concessão.

### S07 — Atalhos ainda não preservam o recorte e o retorno completos

Prioridade: P2. Local: adaptador financeiro e `frontend/src/app/financeiro/lancamentos/page.tsx`.

A página usa `start_date` para selecionar um mês inteiro e procura o lançamento dentro de `monthPostings`. Não aplica o `end_date` e a base temporal do vínculo. Um recorte por competência ou pagamento pode apontar um registro fora do mês de vencimento carregado, sem abrir o detalhe. Links de lançamento avulso não definem o mês.

O banner depende de `from_task_id`, mas os links gerados pelo adaptador não incluem esse parâmetro. Não foi localizado o preenchimento desse retorno no serviço de contexto inspecionado.

Correção: suportar o intervalo/base reais ou apresentar claramente o recorte diferente; buscar o registro por ID de forma autorizada quando necessário; montar o retorno na camada que conhece a tarefa. Consumir o parâmetro de abertura para evitar reabertura involuntária após fechar o modal.

Aceite: navegar por vínculo avulso antigo, período entre meses e período por competência; abrir o registro certo e voltar à tarefa. Verificar fechamento do modal e URL inválida no navegador.

### S08 — Evento de aprovação recusada é desfeito pelo rollback

Prioridade: P2. Local: `service.py::decide_task_approval`, rota de decisão e `core/database.py::get_tenant_session`.

O serviço adiciona `approval_blocked_data_stale`, faz flush e lança `TaskWorkflowConflict`. A rota converte a falha em resposta de conflito e a dependência faz rollback. Portanto, adicionar o evento nessa mesma transação não garante a auditoria persistida descrita no relatório.

Correção: usar o mecanismo de auditoria de falhas que sobreviva ao rollback, sem confirmar indevidamente a alteração empresarial recusada.

Aceite: chamada HTTP real recebe conflito; nova sessão encontra o evento de recusa; nenhuma aprovação ou mutação parcial foi gravada.

## 9. Encaminhamento após a segunda revisão

Priorizar S01, S03, S04, S05 e S06; fechar S02 e S08 no mesmo ciclo de correção. Completar S07 no percurso visual. Testes existentes devem permanecer aprovados, acrescidos dos cenários que reproduzem os achados; aumentar a quantidade de testes sem esses cenários não encerra a revisão.

Atualizar as declarações de “homologado” nos relatórios somente após comprovar esses resultados e o percurso real. A próxima entrega continua sendo a conferência financeira ponta a ponta; não é necessário redesenhar o módulo inteiro para corrigir essas falhas.

## 10. Terceira revisão — correções S01–S08

Data: 06/09/2026. Reexecução dos seis arquivos de teste selecionados: **27 passed, 23 warnings, em 12,88 segundos**. Esta seleção permanece distinta da suíte completa e da homologação visual. Não foi repetido o typecheck nesta revisão.

Avanços confirmados no código: campo `is_satisfied` alinhado, estado `canceled` reconhecido, cálculo financeiro sobre o conjunto integral e impedimento de aprovação parcial, retirada do commit da normalização, proteção contra rebaixamento direto de critérios, remoção do bypass textual no adaptador e propagação explícita de administração nas rotas de revisão. O teste de auditoria passou no ambiente SQLite utilizado pela entrega.

Esses itens não precisam de novo redesenho. As pendências restantes estão abaixo.

### T01 — Colisão de títulos pode apagar um requisito obrigatório na migração

Prioridade: P1. Local: `service.py::ensure_task_criteria_normalized`.

A normalização ignora o critério antigo se seu título já estiver em `existing_titles`, sem reconciliar a obrigatoriedade. Depois esvazia o JSON antigo. Se existir um item normalizado opcional e um critério antigo obrigatório pendente com o mesmo título, o requisito obrigatório desaparece e o gate pode permitir conclusão.

Correção: reconciliar identidade e propriedades dos itens antes de consumir o legado. Não usar igualdade de título como prova suficiente de equivalência. Definir tratamento conservador para divergência de obrigatoriedade e marcação; não inventar autoria ou data histórica.

Aceite: item relacional opcional e critério legado obrigatório pendente com o mesmo título; normalizar e tentar concluir. O requisito permanece obrigatório e bloqueia a conclusão. Cobrir também IDs distintos com títulos iguais e reexecução idempotente.

### T02 — Recorte financeiro e retorno à tarefa continuam incompletos

Prioridade: P2. S07 está parcialmente corrigido.

O frontend agora busca o lançamento avulso, mas `dateRange` ainda é sempre o mês completo derivado de `start_date`. Não aplica `end_date` nem `date_basis` do vínculo à lista/resumo. A abertura de um registro específico não comprova que a tela representa o período avaliado.

O retorno navega para `/tarefas?task_id=...`. Na página e no workspace inspecionados não foi encontrado consumo desse parâmetro para abrir a tarefa. Isso retorna ao módulo, mas não completa o retorno direto prometido pelo botão.

Correção: implementar o contrato completo do recorte ou indicar explicitamente o recorte diferente; consumir o identificador no destino e abrir a tarefa autorizada. Validar datas inválidas, registro inexistente, acesso negado e fechamento do modal.

Aceite visual: período entre meses por competência, abertura de lançamento por ID e retorno à mesma tarefa aberta, com nova conferência após correção.

### T03 — Falha de auditoria é silenciosamente descartada

Prioridade: P2. Local: `service.py::_record_autonomous_task_activity`.

A sessão separada resolve o rollback do caminho testado. Entretanto, `except Exception: pass` descarta qualquer erro de gravação sem sinalizar a perda; se `db.bind` não estiver disponível, a função também termina sem registro. Portanto, não afirmar garantia incondicional de persistência.

Correção: preservar a recusa da operação empresarial e tornar falhas de auditoria observáveis, sem dados sensíveis. Usar o mecanismo confiável de auditoria da aplicação ou estratégia explícita de recuperação. Confirmar o contexto de schema na sessão dedicada quando aplicável.

Aceite: injetar falha na gravação de auditoria e comprovar que a aprovação continua recusada e a perda gera sinal observável. Validar persistência por requisição HTTP e sessão independente em PostgreSQL de teste, sem modificar dados de produção.

## 11. Próximo passo após a terceira revisão

Corrigir T01 antes de encerrar a normalização. Concluir T02 no percurso visual da fase 2 e fechar T03 na validação operacional. O progresso permite iniciar o painel de execução em paralelo às correções locais, mas ainda não sustenta declarar o fluxo inteiro homologado. Não refazer o que já passou nos cenários de aceite; concentrar a próxima entrega nas três pendências e na demonstração financeira ponta a ponta.
