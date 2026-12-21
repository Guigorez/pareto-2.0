# Pareto atual e Aurora — trabalho

Leitura estática do checkout em 13/12/2026. A unidade de comparação é uma ação, uma condição observável ou um efeito do servidor. A Home é o resumo de trabalho e indicadores. O painel analítico de Vendas entra apenas nas ligações com esse resumo e na retrospectiva.

Fluxos sem ressalva têm implementação no código indicado. A disponibilidade depende da montagem, das permissões e da empresa. “Legado” identifica mecanismos anteriores sem uso encontrado na tela atual. “Pendente” identifica uma operação incompleta. Componentes sem entrada confirmada aparecem com essa ressalva. As referências apontam para o início ou trecho relevante da implementação.

**Espelhado** indica gesto equivalente na maquete local. **Parcial** indica diferenças de contexto, campos ou efeito. **Ausente** indica que não localizei gesto correspondente nas superfícies examinadas. **Infra** identifica contrato ou processamento de suporte. **Incerto** indica evidência insuficiente. Nenhuma classificação valida produção.

| ID | Área | Fluxo atual | Evidência no Pareto | Aurora | Ajuste mínimo |
| --- | --- | --- | --- | --- | --- |
| TRA-001 | Home | Reiniciar o resumo ao trocar usuário ou empresa | `frontend/src/app/home/page.tsx:8` | Parcial | Isolar o estado por sessão |
| TRA-002 | Home | Classificar tarefas por prazo, urgência, revisão e bloqueio | `frontend/src/features/home/home-model.ts:87` | Parcial | Reproduzir precedência |
| TRA-003 | Home | Destacar contas vencidas e próximas com valor quando conhecido | `frontend/src/features/home/home-model.ts:108` | Ausente | Inserir pendências financeiras |
| TRA-004 | Home | Evitar repetir entidades já representadas ao incorporar avisos | `frontend/src/features/home/home-model.ts:123` | Ausente | Deduplicar por tipo e ID |
| TRA-005 | Home | Expandir e recolher justificativa de prioridade | `frontend/src/features/home/home-overview.tsx:56` | Ausente | Adicionar detalhes por situação |
| TRA-006 | Home | Abrir origem quando houver destino | `frontend/src/features/home/home-overview.tsx:67` | Parcial | Resolver link por entidade |
| TRA-007 | Home | Expandir além das três primeiras situações | `frontend/src/features/home/home-overview.tsx:144` | Ausente | Expor lista completa |
| TRA-008 | Home | Concluir tarefa permitida na linha | `frontend/src/features/home/home-overview.tsx:74` | Espelhado | Respeitar permissão e envio em curso |
| TRA-009 | Home | Abrir tarefa pelo título | `frontend/src/features/home/home-overview.tsx:77` | Espelhado | Preservar task_id |
| TRA-010 | Home | Consultar até dois bloqueios e motivo ou terceiro | `frontend/src/features/home/home-overview.tsx:152` | Parcial | Mostrar motivo na Home |
| TRA-011 | Home | Ir ao espaço de tarefas | `frontend/src/features/home/home-overview.tsx:153` | Espelhado | Preservar retorno |
| TRA-012 | Home | Consultar vendas acumuladas e abrir Vendas | `frontend/src/features/home/home-overview.tsx:161` | Parcial | Fixar período mensal |
| TRA-013 | Home | Distinguir margem da DRE com tributos estimados | `frontend/src/features/home/home-overview.tsx:162` | Ausente | Identificar regime e indisponibilidade |
| TRA-014 | Home | Abrir lançamentos a pagar dos próximos sete dias | `frontend/src/features/home/home-overview.tsx:163` | Parcial | Transportar filtros de vencimento |
| TRA-015 | Home | Repetir apenas a consulta com erro | `frontend/src/features/home/home-overview.tsx:93` | Ausente | Oferecer recuperação por fonte |
| TRA-016 | Home | Atualizar resumo enquanto nenhuma fonte está buscando | `frontend/src/features/home/home-overview.tsx:169` | Ausente | Bloquear duplo disparo |
| TRA-017 | Home | Legado, reordenar widgets pelo hook de layout | `frontend/src/components/modules/home/useHomeLayout.ts:17` | Ausente | Confirmar consumidor antes de migrar |
| TRA-018 | Home | Legado, alternar visibilidade de widget | `frontend/src/components/modules/home/useHomeLayout.ts:36` | Ausente | Definir se haverá personalização |
| TRA-019 | Home | Ler preferência de layout por contexto | `backend/app/modules/home/router.py:239` | Infra | Separar da Home atual |
| TRA-020 | Home | Persistir configuração de widgets | `backend/app/modules/home/router.py:335` | Infra | Validar esquema |
| TRA-021 | Home | Restaurar preferências padrão | `backend/app/modules/home/router.py:395` | Infra | Oferecer redefinição se adotado |
| TRA-022 | Desktop | Abrir Home no shell web | `frontend/src/features/desktop/workspace-routes.tsx:26` | Espelhado | Manter destino |
| TRA-023 | Desktop | Carregar tarefas, calendário e Meu Dia pelas páginas web | `frontend/src/features/desktop/workspace-routes.tsx:34` | Espelhado | Compartilhar estado entre abas |
| TRA-024 | Desktop | Ctrl+Tab e Ctrl+Shift+Tab percorrem abas Tauri | `desktop-tauri/src/tab-content.js:25` | Incerto | Conferir ordem e foco |
| TRA-025 | Desktop | Ctrl+T abre aba | `desktop-tauri/src/tab-content.js:26` | Incerto | Resolver conflito com edição |
| TRA-026 | Desktop | Ctrl+W fecha aba ativa | `desktop-tauri/src/tab-content.js:27` | Incerto | Preservar rascunhos |
| TRA-027 | Desktop | Shift+F10 ou tecla de contexto abre menu | `desktop-tauri/src/tab-content.js:169` | Incerto | Garantir navegação por teclado |
| TRA-028 | Desktop | Abrir janela nativa online e invalidar contexto ao fechar | `pareto-rust/desktop/src/online.rs:339` | Infra | Cancelar operações pendentes |
| TRA-029 | Desktop | Exigir sessão ativa e empresa selecionada | `pareto-rust/api/src/trabalho.rs:20` | Infra | Verificar geração da sessão |
| TRA-030 | Desktop | Cliente Rust aceita multipart genérico com nome e bytes | `pareto-rust/api/src/trabalho.rs:48` | Infra | Não inferir anexo de chat |
| TRA-031 | Desktop | Windows nativo resume resposta da Home | `pareto-rust/desktop/src/trabalho/mod.rs:157` | Parcial | Alinhar campos ao resumo web |
| TRA-032 | Desktop | Consultar página selecionada na janela Trabalho | `pareto-rust/desktop/src/trabalho/mod.rs:424` | Parcial | Manter filtros por página |
| TRA-033 | Desktop | Consultar detalhe da seleção | `pareto-rust/desktop/src/trabalho/mod.rs:485` | Espelhado | Usar identidade estável |
| TRA-034 | Desktop | Incluir seleção no plano diário nativo | `pareto-rust/desktop/src/trabalho/mod.rs:541` | Ausente | Separar inclusão de criação |
| TRA-035 | Desktop | Criar quadro no cliente Windows | `pareto-rust/desktop/src/trabalho/mod.rs:587` | Ausente | Adicionar formulário |
| TRA-036 | Desktop | Selecionar quadro específico | `pareto-rust/desktop/src/trabalho/mod.rs:632` | Parcial | Separar quadro de área |
| TRA-037 | Desktop | Mover seleção entre etapas | `pareto-rust/desktop/src/trabalho/mod.rs:663` | Espelhado | Validar coluna de destino |
| TRA-038 | Desktop | Trocar foco por comando nativo | `pareto-rust/desktop/src/trabalho/mod.rs:755` | Parcial | Distinguir troca de encerramento |
| TRA-039 | Desktop | Gravar formulário nativo de tarefa ou evento | `pareto-rust/desktop/src/trabalho/mod.rs:761` | Parcial | Conservar diferenças de payload |
| TRA-040 | Desktop | Concluir seleção no cliente Windows | `pareto-rust/desktop/src/trabalho/mod.rs:806` | Espelhado | Tratar conflitos |
| TRA-041 | Tarefas | Criar somente com tasks.create ou superusuário | `frontend/src/features/work-management/work-management-workspace.tsx:148` | Parcial | Condicionar comando |
| TRA-042 | Tarefas | Gerir quadros com tasks.boards_manage | `frontend/src/features/work-management/work-management-workspace.tsx:149` | Ausente | Expor criação autorizada |
| TRA-043 | Tarefas | Gerir etiquetas com tasks.tags_manage | `frontend/src/features/work-management/work-management-workspace.tsx:150` | Ausente | Expor cadastro autorizado |
| TRA-044 | Tarefas | Restringir edição conforme item e escopo | `frontend/src/features/work-management/work-management-workspace.tsx:159` | Parcial | Prever detalhe somente leitura |
| TRA-045 | Tarefas | Iniciar criação em etapa escolhida | `frontend/src/features/work-management/work-management-workspace.tsx:202` | Espelhado | Reter etapa |
| TRA-046 | Tarefas | Resolver abertura direta pelo ID entre itens carregados | `frontend/src/features/work-management/work-management-workspace.tsx:234` | Parcial | Tratar item invisível |
| TRA-047 | Tarefas | Mover item após checar edição | `frontend/src/features/work-management/work-management-workspace.tsx:244` | Espelhado | Reverter rejeição |
| TRA-048 | Tarefas | Contabilizar itens por estado | `frontend/src/features/work-management/work-management-workspace.tsx:184` | Parcial | Recontar após filtros |
| TRA-049 | Tarefas | Buscar trabalho por texto | `frontend/src/features/work-management/work-management-workspace.tsx:321` | Espelhado | Normalizar busca |
| TRA-050 | Tarefas | Filtrar por visibilidade | `frontend/src/features/work-management/work-management-workspace.tsx:92` | Parcial | Separar equipe de área |
| TRA-051 | Tarefas | Filtrar prioridade | `frontend/src/features/work-management/work-management-workspace.tsx:93` | Ausente | Adicionar seletor |
| TRA-052 | Tarefas | Ocultar concluídas | `frontend/src/features/work-management/work-management-workspace.tsx:95` | Ausente | Adicionar alternância |
| TRA-053 | Tarefas | Restringir às minhas atribuições | `frontend/src/features/work-management/work-management-workspace.tsx:96` | Espelhado | Usar IDs do ator |
| TRA-054 | Tarefas | Filtrar por etiqueta | `frontend/src/features/work-management/work-management-workspace.tsx:85` | Ausente | Combinar com demais filtros |
| TRA-055 | Tarefas | Alternar quadro, lista e tabela | `frontend/src/features/work-management/work-management-workspace.tsx:445` | Espelhado | Preservar seleção |
| TRA-056 | Tarefas | Informar título | `frontend/src/features/work-management/work-item-editor.tsx:458` | Espelhado | Rejeitar vazio |
| TRA-057 | Tarefas | Editar descrição | `frontend/src/features/work-management/work-item-editor.tsx:475` | Espelhado | Preservar quebras |
| TRA-058 | Tarefas | Atribuir a si próprio | `frontend/src/features/work-management/work-item-editor.tsx:178` | Parcial | Resolver usuário atual |
| TRA-059 | Tarefas | Atribuir múltiplas pessoas | `frontend/src/features/work-management/work-item-editor.tsx:184` | Parcial | Permitir multisseleção |
| TRA-060 | Tarefas | Vincular supervisor | `frontend/src/features/work-management/work-item-editor.tsx:181` | Ausente | Carregar diretório autorizado |
| TRA-061 | Tarefas | Consultar responsabilidades | `backend/app/modules/tasks/router.py:218` | Infra | Associar ao escopo |
| TRA-062 | Tarefas | Escolher prioridade no editor | `frontend/src/features/work-management/work-item-editor.tsx:559` | Ausente | Adicionar níveis do catálogo |
| TRA-063 | Tarefas | Selecionar equipe | `frontend/src/features/work-management/work-item-editor.tsx:597` | Parcial | Validar acesso |
| TRA-064 | Tarefas | Selecionar responsabilidade | `frontend/src/features/work-management/work-item-editor.tsx:620` | Ausente | Preservar ID |
| TRA-065 | Tarefas | Enviar versão esperada nas mudanças de checklist | `frontend/src/features/work-management/work-item-editor.tsx:523` | Infra | Tratar edição concorrente |
| TRA-066 | Tarefas | Informar vencimento | `frontend/src/features/work-management/work-item-editor.tsx:709` | Espelhado | Separar prazo de horário |
| TRA-067 | Tarefas | Adicionar etiqueta com Enter ou vírgula | `frontend/src/features/work-management/work-item-editor.tsx:733` | Ausente | Reproduzir validação |
| TRA-068 | Tarefas | Remover etiqueta do item | `frontend/src/features/work-management/work-item-editor.tsx:764` | Ausente | Manter definição global |
| TRA-069 | Tarefas | Alternar etiqueta cadastrada | `frontend/src/features/work-management/work-item-editor.tsx:784` | Ausente | Exibir catálogo |
| TRA-070 | Tarefas | Exigir evidência para entrega | `frontend/src/features/work-management/work-item-editor.tsx:206` | Ausente | Sinalizar obrigação |
| TRA-071 | Tarefas | Identificar terceiro aguardado | `frontend/src/features/work-management/work-item-editor.tsx:207` | Ausente | Exibir entidade |
| TRA-072 | Tarefas | Informar evidência textual | `frontend/src/features/work-management/work-item-editor.tsx:208` | Ausente | Manter campo próprio |
| TRA-073 | Tarefas | Registrar URL de evidência | `frontend/src/features/work-management/work-item-editor.tsx:209` | Ausente | Distinguir de upload |
| TRA-074 | Tarefas | Registrar protocolo | `frontend/src/features/work-management/work-item-editor.tsx:210` | Ausente | Manter referência |
| TRA-075 | Tarefas | Bloquear com motivo | `frontend/src/features/work-management/work-item-editor.tsx:943` | Ausente | Exigir justificativa |
| TRA-076 | Tarefas | Desbloquear trabalho | `frontend/src/features/work-management/work-item-editor.tsx:915` | Ausente | Restaurar estado aplicável |
| TRA-077 | Tarefas | Submeter para revisão | `frontend/src/features/work-management/work-item-editor.tsx:999` | Ausente | Exibir pendência |
| TRA-078 | Tarefas | Aprovar quando autorizado | `frontend/src/features/work-management/work-item-editor.tsx:1012` | Ausente | Validar aprovador |
| TRA-079 | Tarefas | Solicitar alterações | `frontend/src/features/work-management/work-item-editor.tsx:1023` | Ausente | Registrar decisão |
| TRA-080 | Tarefas | Reabrir pelo fluxo de aprovação | `frontend/src/features/work-management/work-item-editor.tsx:1036` | Ausente | Distinguir de mover cartão |
| TRA-081 | Tarefas | Excluir tarefa pelo editor | `frontend/src/features/work-management/work-item-editor.tsx:1092` | Ausente | Confirmar exclusão |
| TRA-082 | Tarefas | Cancelar edição | `frontend/src/features/work-management/work-item-editor.tsx:1104` | Espelhado | Descartar rascunho local |
| TRA-083 | Tarefas | Bloquear edição por lock | `backend/app/modules/tasks/router.py:603` | Infra | Separar de impedimento operacional |
| TRA-084 | Tarefas | Liberar lock | `backend/app/modules/tasks/router.py:629` | Infra | Verificar titularidade |
| TRA-085 | Tarefas | Restaurar tarefa excluída | `backend/app/modules/tasks/router.py:690` | Infra | Oferecer recuperação autorizada |
| TRA-086 | Tarefas | Criar coluna | `backend/app/modules/tasks/router.py:1098` | Infra | Mapear estado |
| TRA-087 | Tarefas | Atualizar coluna | `backend/app/modules/tasks/router.py:1126` | Infra | Conservar identidade |
| TRA-088 | Tarefas | Excluir coluna | `backend/app/modules/tasks/router.py:1167` | Infra | Tratar referências |
| TRA-089 | Aceite e supervisão | Adicionar critério pelo botão ou Enter | `frontend/src/features/work-management/task-checklist-panel.tsx:95` | Espelhado | Manter atalho |
| TRA-090 | Aceite e supervisão | Marcar ou desmarcar critério | `frontend/src/features/work-management/task-checklist-panel.tsx:86` | Espelhado | Respeitar edição |
| TRA-091 | Aceite e supervisão | Remover critério | `frontend/src/features/work-management/task-checklist-panel.tsx:90` | Ausente | Expor remoção |
| TRA-092 | Aceite e supervisão | Consultar dependências | `backend/app/modules/tasks/router.py:852` | Infra | Mostrar predecessoras |
| TRA-093 | Aceite e supervisão | Adicionar dependência | `backend/app/modules/tasks/router.py:890` | Infra | Impedir ciclos |
| TRA-094 | Aceite e supervisão | Remover dependência | `backend/app/modules/tasks/router.py:926` | Infra | Reavaliar impedimentos |
| TRA-095 | Aceite e supervisão | Rust verifica ciclo de dependências | `backend-rust/src/domains/work/task_details.rs:523` | Infra | Cobrir ciclos indiretos |
| TRA-096 | Aceite e supervisão | Rust sincroniza subtarefas legadas | `backend-rust/src/domains/work/task_details.rs:228` | Infra | Evitar duplicação |
| TRA-097 | Aceite e supervisão | Rust avalia conflitos antes da conclusão | `backend-rust/src/domains/work/tasks.rs:883` | Infra | Mostrar motivo da recusa |
| TRA-098 | Aceite e supervisão | Consultar fila com atribuição, aprovação ou superusuário | `frontend/src/features/work-management/work-management-workspace.tsx:151` | Ausente | Filtrar por concessão |
| TRA-099 | Aceite e supervisão | Abrir item a partir da supervisão | `frontend/src/features/work-management/supervision-queue.tsx:66` | Parcial | Manter contexto da fila |
| TRA-100 | Aceite e supervisão | Consultar sugestões de redistribuição | `frontend/src/features/work-management/work-management-workspace.tsx:153` | Ausente | Apresentar recomendação sem transferência automática |
| TRA-101 | Meu Dia | Retroceder um dia | `frontend/src/features/work-management/my-day-workspace.tsx:367` | Espelhado | Manter data |
| TRA-102 | Meu Dia | Avançar um dia | `frontend/src/features/work-management/my-day-workspace.tsx:374` | Espelhado | Sincronizar agenda |
| TRA-103 | Meu Dia | Tentar novamente após erro de estado | `frontend/src/features/work-management/my-day-workspace.tsx:393` | Ausente | Preservar dia |
| TRA-104 | Meu Dia | Adicionar tarefa candidata ao plano | `frontend/src/features/work-management/my-day-workspace.tsx:590` | Ausente | Evitar duplicata |
| TRA-105 | Meu Dia | Capturar título e descrição no fim do plano | `frontend/src/features/work-management/my-day-workspace.tsx:337` | Parcial | Gravar posição |
| TRA-106 | Meu Dia | Arrastar compromisso para reordenar o dia | `frontend/src/features/work-management/my-day-workspace.tsx:126` | Ausente | Persistir ordem diária |
| TRA-107 | Meu Dia | Agendar intervalo da tarefa | `frontend/src/features/work-management/my-day-workspace.tsx:172` | Parcial | Separar início e fim |
| TRA-108 | Meu Dia | Retirar do plano sem apagar tarefa | `frontend/src/features/work-management/my-day-workspace.tsx:194` | Ausente | Oferecer retirada |
| TRA-109 | Meu Dia | Iniciar foco pela linha | `frontend/src/features/work-management/my-day-workspace.tsx:183` | Espelhado | Indicar tarefa ativa |
| TRA-110 | Meu Dia | Concluir compromisso | `frontend/src/features/work-management/my-day-workspace.tsx:141` | Espelhado | Atualizar totais |
| TRA-111 | Meu Dia | Rever entregas concluídas | `frontend/src/features/work-management/my-day-workspace.tsx:464` | Parcial | Separar histórico diário |
| TRA-112 | Meu Dia | Abrir editor a partir do dia | `frontend/src/features/work-management/my-day-workspace.tsx:507` | Espelhado | Retornar à data |
| TRA-113 | Foco e produtividade | Recuperar estado diário e sessão corrente | `backend/app/modules/tasks/focus_service.py:630` | Parcial | Restaurar sessão |
| TRA-114 | Foco e produtividade | Iniciar sessão de trabalho | `backend/app/modules/tasks/focus_service.py:945` | Parcial | Usar relógio da sessão |
| TRA-115 | Foco e produtividade | Pausar sessão | `backend/app/modules/tasks/focus_service.py:1053` | Parcial | Preservar tempo acumulado |
| TRA-116 | Foco e produtividade | Trocar tarefa em foco | `backend/app/modules/tasks/focus_router.py:283` | Parcial | Encerrar intervalo anterior |
| TRA-117 | Foco e produtividade | Concluir foco segundo regras da tarefa | `backend/app/modules/tasks/focus_service.py:1093` | Parcial | Exibir impedimentos |
| TRA-118 | Foco e produtividade | Expandir ou recolher barra global | `frontend/src/features/work-management/global-focus-bar.tsx:177` | Parcial | Manter acesso fora de Meu Dia |
| TRA-119 | Foco e produtividade | Pausar pela barra | `frontend/src/features/work-management/global-focus-bar.tsx:192` | Parcial | Sincronizar demais superfícies |
| TRA-120 | Foco e produtividade | Confirmar conclusão de entrega em diálogo | `frontend/src/features/work-management/global-focus-bar.tsx:238` | Parcial | Acrescentar confirmação |
| TRA-121 | Foco e produtividade | Alternar critério durante foco | `frontend/src/features/work-management/global-focus-bar.tsx:300` | Espelhado | Sincronizar checklist |
| TRA-122 | Foco e produtividade | Descrever resultado esperado | `frontend/src/features/work-management/focus-plan-editor.tsx:104` | Ausente | Acrescentar objetivo ao foco |
| TRA-123 | Foco e produtividade | Escrever a próxima ação | `frontend/src/features/work-management/focus-plan-editor.tsx:115` | Ausente | Separar da sugestão automática |
| TRA-124 | Foco e produtividade | Incluir critério no plano | `frontend/src/features/work-management/focus-plan-editor.tsx:142` | Espelhado | Identificar critério |
| TRA-125 | Foco e produtividade | Retirar critério do plano | `frontend/src/features/work-management/focus-plan-editor.tsx:166` | Ausente | Atualizar checklist |
| TRA-126 | Foco e produtividade | Anotar artefato ou decisão como evidência | `frontend/src/features/work-management/focus-plan-editor.tsx:185` | Ausente | Preservar dados do plano |
| TRA-127 | Foco e produtividade | Remover evidência do plano | `frontend/src/features/work-management/focus-plan-editor.tsx:199` | Ausente | Restringir alteração |
| TRA-128 | Foco e produtividade | Salvar plano de foco | `frontend/src/features/work-management/focus-plan-editor.tsx:213` | Ausente | Exibir erro de validação |
| TRA-129 | Foco e produtividade | Sincronizar critérios com checklist | `backend/app/modules/tasks/focus_service.py:408` | Infra | Manter IDs |
| TRA-130 | Foco e produtividade | Consultar atividade de uma tarefa | `backend/app/modules/tasks/focus_service.py:1281` | Infra | Expor histórico |
| TRA-131 | Foco e produtividade | Componente de atividade filtra foco e bloqueios, montagem incerta | `frontend/src/features/work-management/activity-feed.tsx:55` | Incerto | Confirmar entrada |
| TRA-132 | Foco e produtividade | Consultar feed de atividades | `backend/app/modules/tasks/focus_service.py:1520` | Infra | Filtrar pelo ator autorizado |
| TRA-133 | Widget | Componente compacto sem montagem confirmada | `frontend/src/features/work-management/widget-workspace.tsx:58` | Incerto | Definir ponto de entrada |
| TRA-134 | Widget | Atualizar relógio local a cada segundo | `frontend/src/features/work-management/widget-workspace.tsx:82` | Parcial | Reconciliar tempo com servidor |
| TRA-135 | Widget | Repetir carregamento após falha | `frontend/src/features/work-management/widget-workspace.tsx:136` | Ausente | Prever estado de erro |
| TRA-136 | Widget | Pausar foco no widget | `frontend/src/features/work-management/widget-workspace.tsx:168` | Parcial | Compartilhar sessão |
| TRA-137 | Widget | Concluir entrega ativa no widget | `frontend/src/features/work-management/widget-workspace.tsx:171` | Parcial | Propagar resultado |
| TRA-138 | Widget | Reavaliar verificações operacionais no widget | `frontend/src/features/work-management/widget-workspace.tsx:189` | Ausente | Expor atualização |
| TRA-139 | Widget | Concluir outra tarefa da lista compacta | `frontend/src/features/work-management/widget-workspace.tsx:237` | Parcial | Manter ID correto |
| TRA-140 | Widget | Iniciar foco de item da lista | `frontend/src/features/work-management/widget-workspace.tsx:252` | Parcial | Desabilitar enquanto ocupado |
| TRA-141 | Widget | Capturar tarefa pelo formulário compacto | `frontend/src/features/work-management/widget-workspace.tsx:260` | Parcial | Incluir no plano |
| TRA-142 | Calendário | Unificar itens conforme escopo e equipe | `backend/app/modules/tasks/focus_service.py:1579` | Parcial | Aplicar visibilidade antes de compor |
| TRA-143 | Calendário | Escolher visualização inicial conforme largura | `frontend/src/features/work-management/calendar-workspace.tsx:126` | Parcial | Validar tela estreita |
| TRA-144 | Calendário | Consultar intervalo da visualização | `frontend/src/features/work-management/calendar-workspace.tsx:204` | Parcial | Usar limites locais |
| TRA-145 | Calendário | Alternar categorias visíveis | `frontend/src/features/work-management/calendar-workspace.tsx:278` | Parcial | Permitir combinação |
| TRA-146 | Calendário | Detectar conflitos entre entradas com hora | `frontend/src/features/work-management/calendar-workspace.tsx:244` | Ausente | Destacar sobreposições |
| TRA-147 | Calendário | Navegar para período anterior ou seguinte | `frontend/src/features/work-management/calendar-workspace.tsx:284` | Espelhado | Preservar escala |
| TRA-148 | Calendário | Voltar a hoje | `frontend/src/features/work-management/calendar-workspace.tsx:300` | Espelhado | Usar data real |
| TRA-149 | Calendário | Separar itens de dia inteiro | `frontend/src/features/work-management/calendar-workspace.tsx:591` | Parcial | Criar faixa própria |
| TRA-150 | Calendário | Distribuir horários por dia | `frontend/src/features/work-management/calendar-workspace.tsx:645` | Espelhado | Validar limites |
| TRA-151 | Calendário | Inspecionar entradas do mês | `frontend/src/features/work-management/calendar-workspace.tsx:870` | Espelhado | Preservar seleção |
| TRA-152 | Calendário | Navegar mês no minicalendário | `frontend/src/features/work-management/calendar-workspace.tsx:1025` | Parcial | Separar navegação auxiliar |
| TRA-153 | Calendário | Sinalizar dias com eventos | `frontend/src/features/work-management/calendar-workspace.tsx:1068` | Parcial | Incluir marcador |
| TRA-154 | Calendário | Consultar próximos destaques | `frontend/src/features/work-management/calendar-workspace.tsx:440` | Parcial | Ordenar cronologicamente |
| TRA-155 | Calendário | Abrir tarefa relacionada se carregada | `frontend/src/features/work-management/calendar-workspace.tsx:399` | Espelhado | Resolver ausências |
| TRA-156 | Calendário | Criar evento com título obrigatório | `frontend/src/features/work-management/calendar-workspace.tsx:364` | Espelhado | Validar espaços |
| TRA-157 | Calendário | Recusar término anterior ou igual ao início | `frontend/src/features/work-management/calendar-workspace.tsx:371` | Parcial | Validar duração |
| TRA-158 | Calendário | Enviar descrição, tipo e plataforma | `frontend/src/features/work-management/calendar-workspace.tsx:381` | Parcial | Conservar campos no formulário |
| TRA-159 | Calendário | Redirecionar para autorização Microsoft quando desconectado | `frontend/src/features/work-management/calendar-workspace.tsx:329` | Ausente | Tratar URL ausente |
| TRA-160 | Calendário | Sincronizar Microsoft e atualizar estado | `frontend/src/features/work-management/calendar-workspace.tsx:341` | Ausente | Informar falha do Graph |
| TRA-161 | Calendário | Pendente, Google apenas recarrega agenda | `frontend/src/features/work-management/calendar-workspace.tsx:356` | Ausente | Rotular como atualização local |
| TRA-162 | Reunião | Abrir detalhes de evento | `frontend/src/features/work-management/calendar-workspace.tsx:808` | Espelhado | Preservar evento selecionado |
| TRA-163 | Reunião | Expandir descrição da reunião | `frontend/src/features/work-management/meeting-preview-card.tsx:398` | Ausente | Adicionar leitura integral |
| TRA-164 | Reunião | Entrar em sala por URL em outra janela | `frontend/src/features/work-management/meeting-preview-card.tsx:451` | Ausente | Validar presença do link |
| TRA-165 | Reunião | Copiar link pelo menu | `frontend/src/features/work-management/meeting-preview-card.tsx:471` | Ausente | Informar ausência de sala |
| TRA-166 | Reunião | Pendente, confirmação de presença local | `frontend/src/features/work-management/meeting-preview-card.tsx:152` | Ausente | Persistir resposta antes de confirmar |
| TRA-167 | Reunião | Controle de convite sem envio confirmado | `frontend/src/features/work-management/meeting-preview-card.tsx:387` | Parcial | Separar seleção de convite |
| TRA-168 | Reunião | Editar preenche formulário que cria evento | `frontend/src/features/work-management/calendar-workspace.tsx:1529` | Parcial | Usar atualização por ID |
| TRA-169 | Reunião | Excluir só avisa e recarrega no cliente web | `frontend/src/features/work-management/calendar-workspace.tsx:1538` | Parcial | Chamar exclusão antes do aviso |
| TRA-170 | Reunião | API atualiza evento existente | `backend/app/modules/tasks/router.py:1011` | Infra | Vincular ao editor |
| TRA-171 | Reunião | API remove evento | `backend/app/modules/tasks/router.py:1051` | Infra | Vincular ao menu |
| TRA-172 | Reunião | Rust atualiza evento | `backend-rust/src/domains/work/views/calendar_events.rs:300` | Infra | Conferir contrato de datas |
| TRA-173 | Reunião | Rust exclui evento | `backend-rust/src/domains/work/views/calendar_events.rs:388` | Infra | Comparar autorização |
| TRA-174 | Reunião | Endpoint próprio cria reunião Teams | `backend/app/modules/integrations/microsoft/router.py:170` | Infra | Separar de evento com plataforma |
| TRA-175 | Reunião | Sincronizar calendário Microsoft no servidor | `backend/app/modules/integrations/microsoft/router.py:123` | Infra | Verificar conexão |
| TRA-176 | Notificações | Contar não lidas no menu | `frontend/src/components/layout/NotificationMenu.tsx:99` | Espelhado | Manter total por usuário |
| TRA-177 | Notificações | Repetir busca com erro | `frontend/src/components/layout/NotificationMenu.tsx:191` | Ausente | Diferenciar vazio de falha |
| TRA-178 | Notificações | Marcar todas com atualização otimista | `frontend/src/components/layout/NotificationMenu.tsx:109` | Espelhado | Reverter falha |
| TRA-179 | Notificações | Marcar uma notificação lida via API | `backend/app/modules/notifications/router.py:75` | Infra | Conectar seleção da entrada |
| TRA-180 | Notificações | Criar notificação pelo contrato | `backend/app/modules/notifications/router.py:61` | Infra | Preservar destinatário |
| TRA-181 | Notificações | Rust oferece listagem de notificações | `backend-rust/src/domains/work/views.rs:79` | Infra | Comparar paginação |
| TRA-182 | Notificações | Rust oferece leitura em lote | `backend-rust/src/domains/work/views.rs:123` | Infra | Conferir escopo |
| TRA-183 | Retrospectiva de vendas | Consultar fechamento mensal via API | `backend/app/modules/sales/router.py:552` | Infra | Definir acesso no produto |
| TRA-184 | Retrospectiva de vendas | Resolver mês de referência | `backend/app/modules/sales/retrospective_service.py:128` | Infra | Exibir competência |
| TRA-185 | Retrospectiva de vendas | Calcular resumo do período | `backend/app/modules/sales/retrospective_service.py:285` | Infra | Identificar base de vendas |
| TRA-186 | Retrospectiva de vendas | Gerar mapa de calor | `backend/app/modules/sales/retrospective_service.py:355` | Infra | Informar natureza dos horários |
| TRA-187 | Retrospectiva de vendas | Derivar hora sintética por hash ponderado | `backend/app/modules/sales/retrospective_service.py:551` | Infra | Rotular estimativas |
| TRA-188 | Retrospectiva de vendas | Classificar pódio de produtos | `backend/app/modules/sales/retrospective_service.py:569` | Infra | Mostrar critério |
| TRA-189 | Retrospectiva de vendas | Decompor por canal | `backend/app/modules/sales/retrospective_service.py:693` | Infra | Expor distribuição |
| TRA-190 | Retrospectiva de vendas | Calcular recorte geográfico | `backend/app/modules/sales/retrospective_service.py:732` | Infra | Indicar cobertura |
| TRA-191 | Retrospectiva de vendas | Incorporar indicadores de anúncios | `backend/app/modules/sales/retrospective_service.py:772` | Infra | Mostrar indisponibilidade |
| TRA-192 | Retrospectiva de vendas | Consolidar pós-venda | `backend/app/modules/sales/retrospective_service.py:816` | Infra | Distinguir do faturamento |
| TRA-193 | Retrospectiva de vendas | Produzir avaliação do mês | `backend/app/modules/sales/retrospective_service.py:863` | Infra | Identificar regras |
| TRA-194 | Colaboração e chat de Compras | Abrir conversa no planejamento de uma operação | `frontend/src/app/compras/planejamento/page.tsx:1255` | Parcial | Vincular sala à operação |
| TRA-195 | Colaboração e chat de Compras | Carregar mensagens por operação | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:359` | Parcial | Isolar contexto |
| TRA-196 | Colaboração e chat de Compras | Carregar mensagens anteriores | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:469` | Ausente | Manter posição de leitura |
| TRA-197 | Colaboração e chat de Compras | Aplicar eventos recebidos à conversa | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:343` | Parcial | Conciliar por ID |
| TRA-198 | Colaboração e chat de Compras | Recarregar após reconexão | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:383` | Ausente | Reconciliar histórico |
| TRA-199 | Colaboração e chat de Compras | Conciliar instantâneo com mensagens locais | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:105` | Infra | Evitar duplicações |
| TRA-200 | Colaboração e chat de Compras | Obter sessão para tempo real | `backend/app/modules/purchase/routers/notes.py:273` | Infra | Restringir à operação |
| TRA-201 | Colaboração e chat de Compras | Receber eventos pelo WebSocket | `backend/app/modules/purchase/routers/notes.py:309` | Infra | Validar sessão |
| TRA-202 | Colaboração e chat de Compras | Consultar contagens de notas | `backend/app/modules/purchase/routers/notes.py:517` | Infra | Sincronizar indicadores |
| TRA-203 | Colaboração e chat de Compras | Carregar pessoas para menção | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:508` | Parcial | Restringir diretório |
| TRA-204 | Colaboração e chat de Compras | Distinguir nomes em tokens de menção | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:155` | Parcial | Resolver homônimos |
| TRA-205 | Colaboração e chat de Compras | Converter menções em IDs | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:165` | Infra | Não confiar só no nome |
| TRA-206 | Colaboração e chat de Compras | Selecionar pessoa sugerida | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:1155` | Parcial | Inserir token |
| TRA-207 | Colaboração e chat de Compras | Enviar mensagem textual | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:697` | Espelhado | Exibir falha de entrega |
| TRA-208 | Colaboração e chat de Compras | Enviar com Ctrl ou Cmd+Enter | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:1183` | Parcial | Manter teclado multilinha |
| TRA-209 | Colaboração e chat de Compras | Iniciar edição quando disponível | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:1086` | Ausente | Restringir autoria |
| TRA-210 | Colaboração e chat de Compras | Cancelar edição com Escape | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:1032` | Ausente | Restaurar conteúdo |
| TRA-211 | Colaboração e chat de Compras | Salvar edição com Enter sem Shift | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:1033` | Ausente | Preservar quebra com Shift |
| TRA-212 | Colaboração e chat de Compras | Copiar mensagem | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:663` | Ausente | Confirmar resultado |
| TRA-213 | Colaboração e chat de Compras | Confirmar exclusão da mensagem | `frontend/src/components/modules/purchases/OperationNotesSidebar.tsx:1234` | Ausente | Propagar remoção |
| TRA-214 | Colaboração e chat de Compras | Revalidar acesso durante a conexão | `backend/app/modules/purchase/routers/notes.py:368` | Infra | Interromper após revogação |
| TRA-215 | Colaboração e chat de Compras | Deduplicar envio por operação, autor e client_id | `backend/app/modules/purchase/routers/notes.py:572` | Infra | Manter chave em nova tentativa |
| TRA-216 | Colaboração e chat de Compras | Rejeitar reutilização da chave com conteúdo diferente | `backend/app/modules/purchase/routers/notes.py:592` | Infra | Exibir conflito |
| TRA-217 | Colaboração e chat de Compras | Validar destinatários na empresa | `backend/app/modules/purchase/routers/notes.py:595` | Infra | Ignorar IDs indevidos |
| TRA-218 | Colaboração e chat de Compras | Criar notificações de menção no envio | `backend/app/modules/purchase/routers/notes.py:623` | Infra | Atualizar caixa de entrada |
| TRA-219 | Colaboração e chat de Compras | Ao editar, notificar novas menções exceto autor | `backend/app/modules/purchase/routers/notes.py:809` | Infra | Não repetir avisos antigos |
| TRA-220 | Arquivos da operação | Listar documentos por operação | `backend/app/modules/purchase/routers/documents.py:129` | Infra | Separar de mensagens |
| TRA-221 | Arquivos da operação | Enviar arquivo tipado para a operação | `backend/app/modules/purchase/routers/documents.py:145` | Infra | Validar vínculo e tipo |
| TRA-222 | Arquivos da operação | Servir documento armazenado | `backend/app/modules/purchase/routers/documents.py:189` | Infra | Controlar acesso |
| TRA-223 | Arquivos da operação | Excluir documento pelo ID | `backend/app/modules/purchase/routers/documents.py:211` | Infra | Atualizar listagem |
| TRA-224 | Inteligência de trabalho | Derivar próxima ação do contexto | `backend/app/modules/tasks/focus_service.py:334` | Infra | Apresentar justificativa |
| TRA-225 | Inteligência de trabalho | Identificar riscos da tarefa | `backend/app/modules/tasks/focus_service.py:355` | Infra | Destacar bloqueios |
| TRA-226 | Inteligência de trabalho | Compor contexto autorizado da tarefa | `backend/app/modules/tasks/focus_service.py:1361` | Infra | Respeitar ações permitidas |
| TRA-227 | Inteligência de trabalho | Vincular recurso pelo formulário | `frontend/src/features/work-management/task-execution-panel.tsx:372` | Parcial | Usar referência estruturada |
| TRA-228 | Inteligência de trabalho | Remover vínculo operacional | `frontend/src/features/work-management/task-execution-panel.tsx:562` | Ausente | Recalcular contexto |
| TRA-229 | Inteligência de trabalho | Executar novamente verificações | `frontend/src/features/work-management/task-execution-panel.tsx:238` | Ausente | Indicar atualização |
| TRA-230 | Inteligência de trabalho | Navegar à próxima ação sugerida | `frontend/src/features/work-management/task-execution-panel.tsx:343` | Parcial | Resolver destino autorizado |
| TRA-231 | Inteligência de trabalho | Abrir origem de achado por link | `frontend/src/features/work-management/task-execution-panel.tsx:766` | Parcial | Manter retorno à tarefa |
| TRA-232 | Inteligência de trabalho | Resolver período financeiro vinculado | `backend/app/modules/tasks/adapters/finance_adapter.py:84` | Infra | Validar acesso financeiro |
| TRA-233 | Inteligência de trabalho | Resolver lançamento financeiro | `backend/app/modules/tasks/adapters/finance_adapter.py:310` | Infra | Tratar recurso indisponível |
| TRA-234 | Inteligência de trabalho | Resolver operação de compra | `backend/app/modules/tasks/adapters/procurement_adapter.py:39` | Infra | Verificar permissão de Compras |
| TRA-235 | Inteligência de trabalho | Capturar estado operacional da tarefa | `backend/app/modules/tasks/resource_service.py:253` | Infra | Registrar instante |
| TRA-236 | Inteligência de trabalho | Propor subtarefa para pendência financeira vencida | `backend/app/modules/tasks/resource_service.py:649` | Infra | Solicitar decisão |
| TRA-237 | Inteligência de trabalho | Propor critério de classificação contábil | `backend/app/modules/tasks/resource_service.py:649` | Infra | Revisar antes de incluir |
| TRA-238 | Inteligência de trabalho | Sugerir subtarefa de aprovação da compra | `backend/app/modules/tasks/resource_service.py:649` | Infra | Não aprovar automaticamente |
| TRA-239 | Inteligência de trabalho | Sugerir critério para custo de importação | `backend/app/modules/tasks/resource_service.py:649` | Infra | Exibir fundamento |
| TRA-240 | Inteligência de trabalho | Aplicar proposta explicitamente com parâmetros | `frontend/src/features/work-management/task-execution-panel.tsx:704` | Ausente | Exibir efeito e erro |
| TRA-241 | Inteligência de trabalho | Rust processa aplicação de proposta | `backend-rust/src/domains/work/execution_context.rs:323` | Infra | Conferir efeitos nos dois servidores |
| TRA-242 | Automação por bot | Consultar tarefas da empresa pelo serviço do bot | `backend/app/modules/bot_query/services/tasks_cases.py:118` | Infra | Limitar escopo |
| TRA-243 | Automação por bot | Criar tarefa a pedido do bot | `backend/app/modules/bot_query/services/tasks_cases.py:185` | Infra | Resolver responsáveis |
| TRA-244 | Automação por bot | Atualizar tarefa pelo bot | `backend/app/modules/bot_query/services/tasks_cases.py:288` | Infra | Verificar autorização |
| TRA-245 | Automação por bot | Registrar evidência e encaminhar revisão | `backend/app/modules/bot_query/services/tasks_cases.py:400` | Infra | Separar de aprovação |
| TRA-246 | Automação por bot | Consultar casos operacionais | `backend/app/modules/bot_query/services/tasks_cases.py:490` | Infra | Distinguir caso de tarefa |
| TRA-247 | Automação por bot | Abrir ou atualizar caso | `backend/app/modules/bot_query/services/tasks_cases.py:514` | Infra | Preservar vínculo |
| TRA-248 | Automação por bot | Resolver caso operacional | `backend/app/modules/bot_query/services/tasks_cases.py:716` | Infra | Registrar desfecho |
| TRA-249 | Automação por bot | Rust trata evidência e revisão pelo bot | `backend-rust/src/domains/intelligence/bot_query/tasks.rs:758` | Infra | Conferir regras de revisão |
| TRA-250 | Desktop | Alt+setas esquerda e direita percorrem histórico da aba | `frontend/src/features/desktop/desktop-workspace.tsx:253` | Incerto | Verificar histórico por aba |
| TRA-251 | Desktop | Redimensionar painéis com setas no separador | `frontend/src/features/desktop/desktop-workspace.tsx:321` | Ausente | Manter controle por teclado |
| TRA-252 | Tarefas | Recolher ou expandir coluna do quadro | `frontend/src/features/work-management/kanban-board.tsx:85` | Espelhado | Preservar estado ao filtrar |
| TRA-253 | Tarefas | Substituir quadro por lista em tela estreita | `frontend/src/features/work-management/work-management-workspace.tsx:137` | Incerto | Verificar redimensionamento |
| TRA-254 | Aceite | Buscar modelo ativo de checklist | `backend/app/modules/tasks/services/workflow.py:379` | Infra | Respeitar modelo vigente |
| TRA-255 | Aceite | Semear critérios iniciais quando aplicável | `backend/app/modules/tasks/services/workflow.py:405` | Infra | Evitar inserções duplicadas |
| TRA-256 | Aceite | Normalizar critérios legados | `backend/app/modules/tasks/services/workflow.py:903` | Infra | Preservar marcações |
| TRA-257 | Aceite | Recusar conclusão sem evidência exigida | `backend/app/modules/tasks/services/workflow.py:1115` | Ausente | Oferecer texto, URL ou protocolo |
| TRA-258 | Aceite | Recusar conclusão com critério obrigatório aberto | `backend/app/modules/tasks/services/workflow.py:1132` | Ausente | Listar itens pendentes |
| TRA-259 | Aceite | Verificar predecessoras não arquivadas antes de concluir | `backend/app/modules/tasks/services/workflow.py:1150` | Ausente | Identificar bloqueadoras |
| TRA-260 | Notificações | Acessar menu pelo cabeçalho | `frontend/src/components/layout/Header.tsx:175` | Parcial | Manter acesso global |
| TRA-261 | Colaboração | Validar acesso à operação antes da conversa | `backend/app/modules/purchase/routers/notes.py:168` | Infra | Restringir histórico |
| TRA-262 | Colaboração | Consultar diretório de usuários mencionáveis | `backend/app/modules/purchase/routers/notes.py:241` | Infra | Usar diretório autorizado |
| TRA-263 | Arquivos | Exportar prévia de proforma em XLSX no contexto de Compras | `frontend/src/components/modules/purchases/DocumentPreviewModal.tsx:1043` | Incerto | Distinguir exportação de envio no chat |

## Riscos e diferenças entre implementações

- **Acesso.** O shell web reutiliza as páginas Next em `frontend/src/features/desktop/workspace-routes.tsx:26`. A janela Windows injeta uma fonte autenticada em `pareto-rust/desktop/src/online.rs:328`. O resumo nativo, os formulários e os comandos dessa janela são próprios. Na troca de empresa, conferir também abas ocultas, requisições em curso, avisos e conversas. A matriz nativa ainda aponta pendência de teclado em `pareto-rust/MATRIZ_PARIDADE.md:9`.
- **Conclusão.** Os atalhos da Home, da tabela, de Meu Dia, do widget e do foco precisam lidar com recusa. A checagem em `backend/app/modules/tasks/services/workflow.py:1105` considera evidência, critérios obrigatórios e dependências. Comparar com `backend-rust/src/domains/work/tasks.rs:883`. Aprovação, impedimento operacional e bloqueio de edição têm comandos distintos. Mudar a etapa localmente pode ocultar essa diferença.
- **Agenda.** A prévia preenche o formulário em `frontend/src/features/work-management/calendar-workspace.tsx:1529`, mas o envio chama criação em `frontend/src/features/work-management/calendar-workspace.tsx:380`. Há risco de duplicação. A remoção em `frontend/src/features/work-management/calendar-workspace.tsx:1538` só exibe sucesso e recarrega. Os endpoints existem nos dois backends. O formulário não encaminha a lista de participantes no corpo mostrado. Selecionar Teams tampouco comprova criação de sala pelo endpoint dedicado.
- **Produtividade.** O dia agrega compromissos e concluídas. A barra global é montada em `frontend/src/components/layout/MainLayoutWrapper.tsx:114`. O tempo de sessão, a contagem regressiva de demonstração e as horas estimadas do mapa de vendas têm significados diferentes. A curva por hash em `backend/app/modules/sales/retrospective_service.py:551` não permite afirmar a hora observada de cada pedido.
- **Colaboração.** A conversa confirmada é a de Compras por operação. A reconexão, a validação de menções e a idempotência precisam sobreviver à troca de operação. O contrato de documentos em `frontend/src/api/purchase.ts:759` é separado das notas. Uma URL de evidência, um documento da operação, um cartão de recurso e um arquivo enviado pelo chat são objetos distintos.
- **Inteligência.** O painel aparece no editor de tarefa existente em `frontend/src/features/work-management/work-item-editor.tsx:525` e no plano em `frontend/src/features/work-management/focus-plan-editor.tsx:129`. A segunda montagem passa edição habilitada. Conferir sempre autorização no servidor. A geração determinística de propostas e o comando explícito de aplicação são etapas distintas. Não há base aqui para presumir execução periódica ou aprovação automática.

## Evidências do protótipo

- **Entrada e duração.** `prototipos/pareto-desktop/README.md:66` documenta os fragmentos `#dia`, `#kanban`, `#calendario` e `#entrada`. A referência é 11/12/2026. Recarregar ou fechar restaura exemplos conforme `prototipos/pareto-desktop/README.md:72`. Ctrl ou Cmd+K abre a busca em `prototipos/pareto-desktop/acoes.js:330`.
- **Painel.** `prototipos/pareto-desktop/painel.js:56` e `prototipos/pareto-desktop/painel.js:68` mostram resumo e linha de tarefa. Em `prototipos/pareto-desktop/acoes.js:249`, hoje/ontem e troca de métrica convivem com detalhe, conclusão e reabertura. A lista usa tarefas do dia da amostra.
- **Quadro.** `prototipos/pareto-desktop/trabalho/quadro.js:94` implementa arraste e destino. `prototipos/pareto-desktop/trabalho/quadro.js:138` liga pesquisa, vista, recolhimento, área, minhas tarefas e limpeza. O formulário em `prototipos/pareto-desktop/trabalho/tarefas.js:137` grava título, área, uma pessoa, data, hora e contexto. A mudança de etapa também está no menu em `prototipos/pareto-desktop/trabalho/tarefas.js:189`.
- **Dia e foco.** `prototipos/pareto-desktop/trabalho/dia.js:66` permite escolher trabalho, trocar seleção, abrir colega, definir 15, 25, 45 ou 50 minutos e marcar passos. `prototipos/pareto-desktop/acoes.js:289` trata pausa para café, extensão de cinco minutos, retorno, conclusão, interrupção, reinício e pausa. Esc mantém o relógio em andamento segundo `prototipos/pareto-desktop/README.md:68`.
- **Calendário.** `prototipos/pareto-desktop/trabalho/agenda.js:6` agrega fontes locais. Mês, semana e dia incluem campanhas, embarques e pagamentos semanais. Esses totais não indicam vencimentos individuais. `prototipos/pareto-desktop/trabalho/agenda.js:98` grava duração e membros no vetor local. `prototipos/pareto-desktop/trabalho/agenda.js:138` remove pelo índice.
- **Entrada.** `prototipos/pareto-desktop/trabalho/entrada.js:72` marca leitura, permite salvar, alternar leitura, responder, abrir original e criar tarefa a partir da mensagem ou reabrir a vinculada. `prototipos/pareto-desktop/acoes.js:233` marca todas. O retorno da tarefa à origem está em `prototipos/pareto-desktop/trabalho/tarefas.js:191`.
- **Conversas.** `prototipos/pareto-desktop/conversas.js:105` e `prototipos/pareto-desktop/conversas.js:123` cobrem composição e envio local. `prototipos/pareto-desktop/acoes.js:242` alterna painel, tamanho e aba. Em `prototipos/pareto-desktop/acoes.js:267` há vínculos predefinidos, menções, emoji e formatação. `prototipos/pareto-desktop/colaboracao/acoes.js:62` inclui membros, busca, respostas, localização, reações, salvos, fixação e documentos. As coleções e a busca no canal aparecem em `prototipos/pareto-desktop/colaboracao/canais.js:162`. Esses gestos adicionais da maquete não estabelecem uma capacidade equivalente no Pareto atual.

## Lacunas e limites

- Não localizei montagem do widget compacto ou do feed como tela autônoma, nem painel independente de produtividade pessoal. O hook de layout e a API de preferências não demonstram personalização acessível na Home atual. A rota monta `frontend/src/features/home/home-overview.tsx:98`.
- A retrospectiva identificada é comercial. Há serviço Python e contrato, mas não confirmei acesso atual a apresentação, exportação em PPTX ou retrospectiva individual. Arquivos marcados como removidos no checkout não foram contados como superfícies ativas.
- Não confirmei no produto atual canais gerais, correio, conversa privada independente, coedição de documentos ou upload binário diretamente no compositor de notas. A criação de tarefa a partir de mensagem está demonstrada na maquete. A entrega de notificações nativas do sistema operacional também permanece sem confirmação.
- As referências a Python e Rust documentam implementações encontradas. Não foi determinado qual servidor atende cada ambiente. Não houve execução de aplicativos, chamadas externas, leitura de planilhas ou dados privados, nem teste de persistência, concorrência, integração ou produção.
