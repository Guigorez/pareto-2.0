# Pareto Aurora · revisão de prontidão do desktop

14 de dezembro de 2026 · Windows · 13 frentes de análise DeepSeek 4.1 Flash no OpenCode Go, com checagens independentes de compilação, componentes, contratos e esquema.

**Recomendação — homologar em ambiente isolado antes da distribuição.** A assinatura visual está reconhecível. A principal barreira para uso diário é o aplicativo dar sinais de sucesso, sincronização ou aprovação quando não há confirmação. A segunda é o descompasso entre o que foi desenhado, o que está no código e o que foi empacotado.

## 1. O que está comprovado

| Verificação | Evidência em 14/12 | Limite da evidência |
| --- | --- | --- |
| Referência visual | A comparação de arquivos confirmou 18 SVGs idênticos ao protótipo, nove cenas em duas iluminações. O arco de Metas tem testes de 64 marcas, meta excedida, zerada e leitura ausente. | A fidelidade dos arquivos não garante que cada tela use a arte adequada. |
| Menu e rotas | Os 23 caminhos distintos do menu, desconsiderando parâmetros, têm entrada no registro de abas. O registro tem 29 rotas estáticas, além dos padrões dinâmicos. | Não mede acesso por perfil, conteúdo, integração nem profundidade dos fluxos. |
| Exportação | Dos 38 arquivos de página em `frontend/src/app`, contando rotas dinâmicas pelo marcador `_`, 37 têm HTML em `frontend/out`. Falta `/aurora/inteligencia`. Nenhuma das 18 paisagens está ali. Uma exportação isolada do código atual produziu 38/38 e 18/18, com hashes iguais aos da fonte. | O teste usou uma cópia do frontend sem os arquivos privados de ambiente. Não substituiu o pacote existente nem validou login. |
| Executável | O EXE encontrado em `desktop-tauri/target/release` é de 08/12. O HTML exportado é de 09/12. A revisão das paisagens é de 14/12. | As datas indicam defasagem. O conteúdo do EXE instalado em outras máquinas é desconhecido. |
| Dados | PostgreSQL configurado no backend consultado com transação somente leitura e consulta restrita a catálogo e revisão. 113 tabelas base públicas. Presentes 18 colunas selecionadas em vendas, itens e compras usadas na Inteligência. Ausentes as nove relações Aurora esperadas. | Essa conexão não comprova qual banco uma instalação usa. Não foram lidos registros de negócio, aplicadas migrações nem iniciada a API contra esse banco. |

A maquete HTML em `prototipos/pareto-desktop` é independente. O aplicativo carrega a exportação Next.js no Tauri, com abas React e API HTTP. Não use a quantidade histórica de 1.081 capacidades em [MIGRACAO.md](MIGRACAO.md) como percentual de entrega. Ela descreve a comparação anterior com a maquete e inclui infraestrutura e sobreposições.

**Fontes** · `desktop-tauri/tauri.conf.json:6`, `desktop-tauri/src/tabs.rs:17`, `frontend/src/app/layout.tsx:99`, `frontend/src/features/desktop/workspace-routes.tsx:8`, `frontend/src/config/navigation.ts:63`, `prototipos/pareto-desktop/exportar-paisagens.mjs`.

## 2. Bloqueios de lançamento

### P0.1 · A distribuição precisa apontar para uma API operacional

O pacote local e a nova compilação de teste incluem `localhost:8000/api/v1`. A configuração de desenvolvimento também aponta para a porta 8000. O teste de saúde nessa porta recebeu conexão recusada. O servidor Rust usa `127.0.0.1:8788` quando `BIND_ADDR` não é definido. O Tauri registra informações da aplicação e diagnóstico HTTP, sem iniciar esse servidor. Um endereço local pode funcionar com uma API ou proxy provisionado em cada máquina. Esse provisionamento não ficou demonstrado.

O roteador Rust inclui colaboração e inteligência. A aplicação FastAPI examinada expôs **339 caminhos, nove de Romaneio e zero de Aurora** no OpenAPI gerado em memória. O arquivo OpenAPI da raiz e os tipos gerados não contêm esses dois grupos. Na simulação ASGI, a pré-verificação de origem para Vendas com cabeçalhos de sessão e empresa retornou 200 para desenvolvimento em 127.0.0.1 e 400 para as origens `http://tauri.localhost`, `https://tauri.localhost` e `tauri://localhost`. Isso verifica a configuração Python local. Não demonstra falha de um gateway publicado ou do Rust.

**Aceite** · Definir o destino do build e a responsabilidade de cada serviço. Validar a origem real do WebView2, o login, a troca de empresa, os anexos, a reconexão e a leitura de cada grupo de rotas. Mostrar indisponibilidade da API na entrada e impedir mensagens enganosas de sucesso. Gerar o contrato a partir das rotas de fato atendidas.

**Fontes** · `frontend/src/services/api.ts:11`, `frontend/scripts/build-desktop.mjs:17`, `desktop-tauri/src/lib.rs:57`, `backend-rust/src/main.rs:2095,2168`, `backend-rust/src/domains/mod.rs:38`, `backend/app/main.py:100,270`.

### P0.2 · O esquema atual ainda não sustenta toda a colaboração

A revisão gravada é `20261124100000`. O head do código local é `20261201160000`. Pela cadeia de dependências, três revisões ficam depois da marca do banco.

| Revisão em ordem de aplicação | O que já existe na conexão examinada | Ação recomendada |
| --- | --- | --- |
| 20261125150000 | `mcp_write_operations` existe. | Comparar colunas, chaves e índices antes de avançar. |
| 20261124150000 | `guilhermina_reports` e `nala_reports` existem. A revisão remove as duas. | Verificar dependentes, retenção, cópia restaurável e aprovação de descarte. |
| 20261201160000 | As três tabelas de Romaneio já existem. | Reconciliar estrutura e histórico. A presença das tabelas não prova que a revisão foi aplicada. |

**Não executar atualização nem marcar o banco como atualizado às cegas.** As revisões estão em ordem de dependência, que difere da ordem dos nomes. Os testes Python ainda exigem o head anterior.

O Rust tenta criar `aurora_channels`, `aurora_messages`, `aurora_docs`, `aurora_tasks`, `aurora_events`, `aurora_chart_snapshots`, `aurora_decisions`, `aurora_automations` e `aurora_saved_number_alerts` ao iniciar. As nove estavam ausentes no catálogo consultado. O processo apenas registra aviso se falhar. O histórico Alembic não provisiona essas relações. As tabelas anteriores de tarefas, agenda, aprovações e notificações continuam presentes.

**Aceite** · Versionar o esquema e definir um responsável pela sua evolução. Ensaiar banco novo e cópia de base existente, validar chaves, índices e contagens por empresa e restaurar a cópia de ensaio. Mapear responsáveis, prazos, histórico, anexos, permissões e vínculos das tarefas antigas. Definir uma origem canônica ou ponte de compatibilidade. Bloquear apenas os módulos sem esquema pronto e sinalizar a causa.

**Fontes** · `backend/alembic/versions/20261124150000_drop_guilhermina_and_nala_reports.py:23`, `backend/tests/test_migrations.py:13`, `backend-rust/src/main.rs:2147`, `backend-rust/src/domains/aurora_collab/schema.rs:55,159`, `backend-rust/src/domains/aurora_intelligence.rs:67,116`.

### P0.3 · O indicador de sincronização pode mentir

No componente real de Tarefas e Colaboração, com usuário e empresa sintéticos, o navegador exibiu **“Ao vivo” e conversas de exemplo mesmo com todas as requisições de API bloqueadas**. Também manteve exemplos com respostas vazias. Na primeira execução, o armazenamento local nasce com exemplos. A função de busca por canal pode preencher uma promessa com `fulfilled: false`. A verificação externa considera o simples término da promessa um sinal de rede. Coleções remotas vazias preservam exemplos locais.

O fluxo escreve no navegador antes de obter confirmação. O estado `dirty` interrompe a sincronização posterior. A chave persistida só contém a empresa e aceita `global`. Fixar mensagem dispara POST, enquanto o Rust espera PATCH. A decisão de um gráfico fica no estado local. A leitura de documentos espera itens estruturados de checklist que a tabela não guarda como campo próprio.

**Aceite** · Isolar demonstrações. Empresa vazia inicia vazia. Sem resposta, mostrar “Sem conexão” ou “Salvo neste dispositivo”. Distinguir mudanças pendentes, rejeitadas e confirmadas por item. Confirmar o ID do servidor, resolver conflitos, limpar pendências reconhecidas e provar que mensagem, leitura, fixação, checklist, tarefa e decisão sobrevivem a reinício e aparecem em outro cliente sem duplicação.

**Fontes** · `frontend/src/features/aurora-work/use-aurora-work.ts:55,233,905,1096,1199,1240,1275,1346,1690,1852,2128`, `frontend/src/features/aurora-work/CollaborationHub.tsx:183`, `backend-rust/src/domains/aurora_collab/handlers.rs:41,58,333,868`.

### P0.4 · Empresa e resultado das ações precisam ser inequívocos

- **Empresa e acesso.** O shell considera usuário e carregamento de permissões, sem exigir empresa resolvida em todos os casos. A navegação por aba aceita caminhos do catálogo. A visibilidade do menu sozinha não demonstra a autorização do servidor. Testar link direto, restauração, troca de conta e duas empresas com permissões distintas. Nenhum dado anterior deve aparecer durante a troca. Ver `frontend/src/features/desktop/desktop-workspace.tsx:237`, `workspace-routes.tsx:76` e `frontend/src/context/UserContext.tsx:306`.
- **Financeiro.** A DRE trata empresa ausente como Novoon, usa fontes embutidas no modo híbrido e pode indicar “Aprovado” por mês e ano sem registro. Patrimônio tem contas iniciais e chaves locais sem empresa. Exigir origem por período, vazio real, confirmação de fechamento e persistência segregada. Ver `frontend/src/app/financeiro/dre/page.tsx:163,203,238,395,410`, `frontend/src/types/finance.ts:211` e `frontend/src/hooks/use-patrimonio.ts:173,203`.
- **Perfil.** O sucesso de troca de senha vem de um temporizador. Retirar a ação até a confirmação real pelo provedor ou ligá-la ao fluxo oficial. Ver `frontend/src/components/modules/config/ProfileSettings.tsx:131–147`.
- **Estoque e postagem.** Nova entrada começa com 500 unidades. Há dados fixos de remetente e destinatário no formulário de Correios. Começar sem quantidade e carregar dados do contrato da empresa ativa, com revisão antes do envio. Ver `frontend/src/app/vendas/inventario/[sku]/ProductDetailClient.tsx:372,395` e `frontend/src/features/operacoes/correios/correios-workspace.tsx:64–130`.

## 3. Coerência da interface e fluxos por área

**Preservar** · Moldura escura, paisagens de dia e noite, títulos serifados, mostrador de Metas e recolhimento do banner durante conferências. A prioridade visual é recuperar espaço para trabalhar, manter o contexto ao mudar de módulo e tornar cada ação compreensível.

### Duas reproduções com componentes do produto

1. Carregar `frontend/src/app/tarefas/page.tsx` com o `ModuleLayout`, tema claro, contexto sintético e API bloqueada. A 1.110 px, o título e a frase do banner se repetem acima do quadro. Sem rede, a tela ainda mostra sete tarefas abertas de exemplo. Em Colaboração, o selo aparece como “Ao vivo”. [Tarefas](evidencias-2026-12-14/tarefas1110.png) · [Canais](evidencias-2026-12-14/canais1110.png).
2. Manter a janela com 1.366 px e limitar o espaço do módulo a 450 px em tema escuro. O quadro tenta exibir quatro colunas. Em Canais, a área principal ficou com 176 px para um conteúdo de 319 px. O botão de envio ficou parcialmente fora do painel. [Quadro comprimido](evidencias-2026-12-14/tarefas450.png) · [Envio cortado](evidencias-2026-12-14/canais450.png).

As capturas são de componentes React executados isoladamente no Edge com dados fictícios. O teste variou a largura do módulo dentro da janela para reproduzir a condição do painel. Não equivale a uma captura do EXE. Os mesmos componentes também foram exercitados a 350 e 550 px dentro da janela e a 360, 516, 760 e 1.110 px de viewport.

**Correção recomendada** · Aplicar consultas de contêiner ao corpo do módulo. Deixar o seletor de canal recolhível e a área de envio sempre acessível. Oferecer uma coluna, lista ou rolagem horizontal deliberada no quadro. Manter o título no banner e preservar as ações na barra. Quando o banner recolher, trazer o título compacto para a barra. Ver `frontend/src/features/aurora-work/AuroraTasksWorkspace.tsx:249,263,370`, `CollaborationHub.tsx:1265` e `frontend/src/app/financeiro/page.tsx:371–381`.

### Lista de conclusão por módulo

As lacunas abaixo vêm da leitura de caminhos de código, exceto os casos reproduzidos acima. Os caminhos da coluna final são relativos a `frontend/src/`. Priorizar os riscos da seção 2 antes de ampliar recursos.

| Área | O que falta e como aceitar | Referência |
| --- | --- | --- |
| Início e abas | O hub existe, mas `/home` resolve para Vendas. Definir entrada intencional e acesso ao hub. Testar 12 abas, Ctrl+Tab, retorno do foco e duas fichas de SKU com títulos distinguíveis. Conferir se a barra fixa respeita cada painel. | `features/desktop/workspace-state.ts:11`, `features/desktop/workspace-routes.tsx:49,84`, `features/desktop/desktop-workspace.tsx:56,326` |
| Tarefas, Meu dia, agenda e Canais | Colaboração fica dentro de Tarefas. Levar o canal, a mensagem e a conversa para o endereço da aba. Recuperar Caixa de entrada com lidas, salvas e menções. Preservar a origem de tarefas e eventos no servidor. | `app/tarefas/page.tsx:13`, `features/aurora-work/CollaborationHub.tsx:1662`, `features/aurora-work/use-aurora-work.ts:1859` |
| Vendas e Margem | O atalho passa SKU, a página de destino inicia sem consumi-lo. Abrir com o produto certo e conferir custo, crédito e preço. Restituir seleção de métrica e visualização do gráfico de Vendas. | `components/modules/sales/SalesProductsTable.tsx:430`, `app/vendas/viabilidade-margem/page.tsx:53`, `app/vendas/page.tsx:283` |
| Metas e S&OP | O volume semanal é distribuído automaticamente. Permitir editar a distribuição e reconciliar com o mês ao reabrir. S&OP já separa descarte e “Salvar como Metas Oficiais”. Antes da publicação, resumir período e alterações. | `components/modules/sales/goals/LunetaTable.tsx:759,866`, `components/modules/sales/sop/SOPTable.tsx:1655` |
| Marketing | O planejamento exibe intervalo e grava na semana. Explicitar semana e rateio em filtros de um dia ou de 30 dias. O calendário lista eventos estáticos de 2026. Indicar datas provisórias e permitir iniciar um plano a partir de um evento. | `components/modules/sales/AdsWeeklyPlanner.tsx:105`, `components/modules/marketing/MarketplaceCalendar.tsx:12` |
| Operações e pós-venda | O histórico infere o motivo pela variação de saldo. Mostrar como variação estimada até existir movimento com documento, tipo e saldo. Rastrear devolução do romaneio até assistência e estoque, sem redigitar o SKU. | `app/vendas/inventario/[sku]/ProductDetailClient.tsx:149–210`, `features/operacoes/romaneio/romaneio-detail-drawer.tsx:236` |
| Compras e importações | Já há clientes de documentos e APIs de previsão. Conectar anexos da operação, parcelas e semana do caixa. Diferenciar templates locais de premissas compartilhadas. Uniformizar os cabeçalhos de catálogo, fábricas e planejamento. | `api/purchase.ts:759`, `app/compras/planejamento/page.tsx:1035`, `components/modules/purchases/OperationFinanceiro.tsx:53` |
| Caixa e DRE | Após corrigir fontes e aprovação, recuperar a agenda semanal com parcelas, origem, vencimento e link ao lançamento. Conferir totais com o caixa do mesmo período. | `app/financeiro/page.tsx:474,547`, `app/financeiro/dre/page.tsx:395` |
| Administração | Distinguir preferências da pessoa e da empresa. Dar retorno verificável de salvamento, mostrar integrações ativas e estado de sincronização. Validar permissões antes da edição. | `app/configuracoes/page.tsx:71`, `context/UserContext.tsx:178–206` |
| Inteligência | A página combina textos fixos de demonstração com consultas e gravação de alerta. Rotular cada recurso pela origem efetiva, separar “vazio” de “exemplo”, confirmar o alerta em outra sessão. Decidir visibilidade no menu beta e conectar os atalhos anunciados nos módulos. | `app/aurora/inteligencia/page.tsx:162,228,322`, `features/aurora-intelligence/use-aurora-intelligence.ts:197,460`, `config/navigation.ts:346` |

### Conferência de planilhas

**Antes da distribuição, separar arquivo recebido, prévia, aplicação e desfazer.** Cada importador deve dizer o que já gravou. Quando a reversão integral não existir, mostrar o efeito e o caminho de correção antes da confirmação.

| Fluxo | Situação observada | Teste de aceite |
| --- | --- | --- |
| Shopee Ads | Há prévia e conferência de token na implementação Python. Campos zerados podem ocultar linhas ignoradas. | Conferir lidas, aplicadas, ignoradas e rejeitadas. Reprocessar o mesmo arquivo e alterar o estado entre as etapas. |
| Mercado Livre e TikTok Ads | Vincular produto durante a prévia já chama atualização do cadastro. Os diálogos enviam política de atualização sem token de prévia. O Rust do TikTok só valida o token quando recebido. | Cancelar sem alteração implícita de catálogo. Diante de mudança concorrente exigir nova conferência. |
| Extratos de marketplaces | Ao selecionar o arquivo, a tela envia e guarda o lote. A consolidação é uma ação posterior. Excluir lote não comprova reversão dos efeitos já aplicados. | Distinguir lote armazenado de lançamento conciliado. Cancelar, repetir e comparar os efeitos por venda e centavo. |
| Romaneio e LisaLog | Romaneio tem importação direta. Há diferença entre os formatos oferecidos e o parser Python. Conferência de etiquetas e extrato de frete são fluxos diferentes. | Testar arquivo inválido, duplicado, dois arquivos com pedidos em comum, nova tentativa e retorno à mesma linha. Separar importação, validação, postagem e aplicação de frete. |

**Fontes** · `backend/app/modules/sales/ads_import_service.py:264,299`, `frontend/src/components/modules/marketing/MercadoLivreAdsImportDialog.tsx:288,311`, `TikTokAdsImportDialog.tsx:246,268`, `backend-rust/src/domains/intelligence/ads/tiktok_import.rs:151,169`, `frontend/src/app/financeiro/marketplaces/page.tsx:173,229`, `backend/app/modules/finance/marketplace/services.py:568`, `backend/app/modules/romaneio/parser.py:99` e [plano de planilhas](PLANILHAS.md).

## 4. Sequência de entrega

1. **Conexão e banco.** Publicar um candidato em homologação com versão e endereço de API inequívocos. Reconciliar banco, esquema Aurora e contratos. Medir disponibilidade por módulo.
2. **Confiabilidade.** Separar demonstração, cache e servidor. Remover sucessos simulados. Fazer um percurso com duas pessoas e duas empresas, alternando perfil, perda de rede, reabertura e acesso em outra máquina.
3. **Trabalho diário.** Corrigir fechamento, estoque, postagem e importadores. Conferir uma tarefa legada e uma nova até a conclusão. Testar planilha duplicada e rejeitada com dados artificiais.
4. **Acabamento.** Corrigir painéis estreitos e cabeçalhos, recuperar contexto e ações faltantes. Testar 1.024 × 680, 1.366 × 820 e 1.920 × 1.080, zoom de 125%, claro e escuro, teclado, foco e movimento reduzido. Validar a primeira pintura da janela escura, transições e retorno do foco após fechar diálogos.
5. **Distribuição.** Automatizar exportação desktop antes do Tauri, comparar rotas e hashes, conferir assinatura e instalação limpa, atualização e retorno à versão anterior. Testar o EXE em máquina sem servidor de desenvolvimento. Distribuir primeiro a um piloto. Funcionalidades futuras de colaboração avançada ficam fora desse aceite.

## 5. Validação executada

| Verificação | Resultado |
| --- | --- |
| Exportação isolada `npm run build:desktop` | Concluída. Aviso de convenção de middleware obsoleta. |
| Frontend | 194 testes passaram. Typecheck aprovado. ESLint apontou um erro em `frontend/next.config.js:65` e 278 avisos. |
| Arte | `node exportar-paisagens.mjs --check` confirmou as 18 imagens. |
| Rust | `cargo test --locked --offline` reportou 145 aprovados e um ignorado, incluindo 27 testes Aurora. Três testes da biblioteca Tauri passaram. Testes condicionados a banco descartável podem retornar sem executar a integração. |
| Python | `uv run --no-sync pytest -q` com endereço isolado sem banco real teve 663 aprovados, cinco falhas e cinco pulados. Na repetição dos cinco, presença de Compras passou. Permaneceram duas expectativas antigas do head Alembic, sincronização de Compras com data inválida e upload sem autenticação retornando 503 em vez de 401. O último resultado depende do ambiente isolado e precisa de reteste com banco de teste. |
| Ruff | Dois imports não utilizados em `backend/app/modules/romaneio/service.py:69` e `backend/tests/test_romaneio.py:143`. |
| ASGI e PostgreSQL | Contrato e origens testados em memória. Banco consultado apenas para metadados, sem mudanças. |

Não foi executada a experiência autenticada integral em um instalador novo, nem validada produção. O diagnóstico distingue observação executada, revisão de código e aceite proposto. A prioridade P0 é uma recomendação de lançamento desta auditoria.
