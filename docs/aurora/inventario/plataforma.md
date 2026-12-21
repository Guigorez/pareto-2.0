# Plataforma do Pareto e cobertura da Aurora

Leitura estática do checkout. Cada linha descreve um gesto, contrato ou operação. Sem ressalva, há implementação identificada no código. “API” identifica contrato sem pressupor botão correspondente. “Condicional” depende de ambiente, permissão ou conexão. “Legado” indica caminho paralelo sem entrada confirmada no fluxo principal. “Pendente” assinala efeito simulado ou ainda por verificar.

**Espelhado** indica apenas o gesto na maquete. **Parcial** indica alcance ou etapas diferentes. **Ausente** indica que não localizei equivalente no recorte examinado. **Infra** identifica suporte técnico sem gesto obrigatório. **Incerto** registra limite da evidência. Os ajustes são propostas para eventual integração. Nenhuma classificação comprova implantação, persistência, autorização ou paridade de produção.

| ID | Área | Fluxo atual | Evidência no Pareto | Aurora | Ajuste mínimo |
| --- | --- | --- | --- | --- | --- |
| PLA-001 | Sessão | Entrar pelo Clerk com rota em hash e seguir para Vendas | `frontend/src/app/(auth)/login/page.tsx:6` | Ausente | Prever entrada e retorno autenticado |
| PLA-002 | Sessão | Redirecionar visitante sem sessão para login na web | `frontend/src/components/layout/MainLayoutWrapper.tsx:69` | Ausente | Distinguir sessão ausente de carregamento |
| PLA-003 | Sessão | Condicional · adaptar o provedor Clerk ao roteador desktop | `frontend/src/lib/clerk-desktop.tsx:11` | Infra | Validar retorno na exportação estática |
| PLA-004 | Sessão | Enviar empresa selecionada e token nas chamadas HTTP | `frontend/src/services/api.ts:50` | Infra | Reutilizar cliente autenticado |
| PLA-005 | Sessão | Validar token e emissor no servidor Python | `backend/app/core/auth_middleware.py:80` | Infra | Manter validação fora da janela |
| PLA-006 | Sessão | Encerrar sessão pelo provedor | `frontend/src/context/UserContext.tsx:153` | Ausente | Oferecer saída explícita |
| PLA-007 | Empresas | API · criar empresa | `backend/app/modules/admin/router_companies.py:15` | Ausente | Separar administração global |
| PLA-008 | Empresas | API · vincular usuário à empresa | `backend/app/modules/admin/router_companies.py:85` | Ausente | Mostrar vínculo e destino |
| PLA-009 | Empresas | API · listar empresas do usuário | `backend/app/modules/auth/router_companies.py:14` | Ausente | Alimentar seletor por sessão |
| PLA-010 | Empresas | Restaurar empresa válida ou escolher padrão da lista | `frontend/src/context/UserContext.tsx:275` | Ausente | Tratar preferência indisponível |
| PLA-011 | Empresas | Trocar empresa e recarregar a aplicação | `frontend/src/context/UserContext.tsx:321` | Ausente | Invalidar contexto de todas as abas |
| PLA-012 | Perfil | Abrir seção de configurações pelo parâmetro tab | `frontend/src/app/configuracoes/page.tsx:59` | Parcial | Mapear links antigos para as seções |
| PLA-013 | Perfil | Alterar nome e apelido nos metadados do perfil | `frontend/src/context/UserContext.tsx:166` | Parcial | Separar os dois campos |
| PLA-014 | Perfil | Recortar avatar antes do envio ao Clerk | `frontend/src/components/modules/config/ProfileSettings.tsx:87` | Ausente | Adicionar recorte e retorno de falha |
| PLA-015 | Perfil | Selecionar idioma do perfil | `frontend/src/components/modules/config/ProfileSettings.tsx:323` | Parcial | Distinguir idioma de formato regional |
| PLA-016 | Perfil | Escolher moeda preferida | `frontend/src/components/modules/config/ProfileSettings.tsx:339` | Espelhado | Persistir escolha por pessoa |
| PLA-017 | Perfil | Selecionar fuso horário | `frontend/src/components/modules/config/ProfileSettings.tsx:355` | Espelhado | Aplicar a datas reais |
| PLA-018 | Perfil | Pendente · validar confirmação e simular sucesso de troca de senha por temporizador | `frontend/src/components/modules/config/ProfileSettings.tsx:131` | Ausente | Conectar ao provedor antes de confirmar |
| PLA-019 | Identidade | Editar razão social e nome fantasia | `frontend/src/components/modules/config/GeneralSettings.tsx:197` | Espelhado | Persistir por empresa |
| PLA-020 | Identidade | Carregar logotipo e gravar imagem em base64 | `frontend/src/components/modules/config/GeneralSettings.tsx:236` | Ausente | Adicionar envio e prévia |
| PLA-021 | Identidade | Manter vários CNPJs com rótulos | `frontend/src/components/modules/config/GeneralSettings.tsx:383` | Parcial | Permitir adicionar e remover registros |
| PLA-022 | Identidade | Manter e-mails de contato identificados | `frontend/src/components/modules/config/GeneralSettings.tsx:394` | Parcial | Substituir campo único por lista |
| PLA-023 | Parâmetros | Configurar comissão e frete globais | `frontend/src/components/modules/config/ConfigSettings.tsx:436` | Parcial | Separar padrão global da taxa do canal |
| PLA-024 | Parâmetros | Definir logística fixa por pedido e variável por item | `frontend/src/components/modules/config/ConfigSettings.tsx:438` | Ausente | Expor as duas bases |
| PLA-025 | Parâmetros | Editar imposto geral e DIFAL de Pernambuco | `frontend/src/components/modules/config/ConfigSettings.tsx:440` | Parcial | Identificar incidência por estado |
| PLA-026 | Parâmetros | Definir percentual global de ADS | `frontend/src/components/modules/config/ConfigSettings.tsx:442` | Parcial | Mostrar origem do padrão |
| PLA-027 | Parâmetros | Salvar regras de comissão por marketplace | `frontend/src/components/modules/config/ConfigSettings.tsx:171` | Parcial | Representar regras além da simulação |
| PLA-028 | Parâmetros | Alternar cálculo automático | `frontend/src/components/modules/config/ConfigSettings.tsx:239` | Ausente | Expor estado gravado |
| PLA-029 | Parâmetros | Solicitar recálculo de impostos | `frontend/src/components/modules/config/ConfigSettings.tsx:254` | Ausente | Apresentar resultado da operação |
| PLA-030 | Parâmetros | Salvar pesos editados em lote | `frontend/src/components/modules/config/ConfigSettings.tsx:349` | Ausente | Validar linhas e indicar erros |
| PLA-031 | Parâmetros | Sincronizar pesos a partir do ERP | `frontend/src/components/modules/config/ConfigSettings.tsx:371` | Ausente | Mostrar resultado por produto |
| PLA-032 | Parâmetros | Ajustar volumes úteis dos seis tipos de contêiner | `frontend/src/components/modules/config/ImportacaoSettings.tsx:142` | Espelhado | Gravar valores da empresa |
| PLA-033 | Parâmetros | Configurar DIFAL, ICMS e PIS/COFINS da importação | `frontend/src/components/modules/config/ImportacaoSettings.tsx:49` | Ausente | Separar das taxas de venda |
| PLA-034 | Parâmetros | Parametrizar comissão e cupom Shopee na importação | `frontend/src/components/modules/config/ImportacaoSettings.tsx:70` | Ausente | Preservar chaves próprias |
| PLA-035 | Parâmetros | Definir base de frete interno e outros custos fixos | `frontend/src/components/modules/config/ImportacaoSettings.tsx:84` | Ausente | Exibir unidades e salvar |
| PLA-036 | Parâmetros | Alterar markup mínimo comercial | `frontend/src/components/modules/config/ModuleSettings.tsx:41` | Espelhado | Carregar valor vigente |
| PLA-037 | Parâmetros | Ajustar prazo de compras e estoque de segurança | `frontend/src/components/modules/config/ModuleSettings.tsx:56` | Espelhado | Manter dias e percentual distintos |
| PLA-038 | Parâmetros | API · consultar uma chave de configuração | `backend/app/modules/config/router.py:95` | Infra | Preservar escopo da empresa |
| PLA-039 | Parâmetros | API · gravar uma configuração com autorização | `backend/app/modules/config/router.py:114` | Infra | Exibir erro de permissão |
| PLA-040 | Parâmetros | API · gravar conjunto de configurações | `backend/app/modules/config/router.py:169` | Infra | Atualizar cache após gravação |
| PLA-041 | Parâmetros | Legado · componente de teste de conexão ERP fora das seis seções | `frontend/src/components/modules/config/DataModelsSettings.tsx:87` | Incerto | Confirmar destino antes de migrar |
| PLA-042 | Parâmetros | Legado · explorador de metadados sem entrada nessa página | `frontend/src/components/modules/config/DataModelsSettings.tsx:266` | Incerto | Verificar consumidor da rota de metadados |
| PLA-043 | Pessoas | API · consultar membro da sessão | `backend/app/modules/auth/router_members.py:46` | Ausente | Resolver identidade autenticada |
| PLA-044 | Pessoas | Consultar diretório de membros | `backend/app/modules/auth/router_members.py:66` | Espelhado | Substituir amostra por lista autorizada |
| PLA-045 | Pessoas | API · cadastrar membro | `backend/app/modules/auth/router_members.py:80` | Ausente | Adicionar cadastro com validação |
| PLA-046 | Pessoas | API · editar cadastro de membro | `backend/app/modules/auth/router_members.py:146` | Ausente | Distinguir edição administrativa do perfil |
| PLA-047 | Pessoas | API · excluir usuário e vínculos associados | `backend/app/modules/auth/router_members.py:226` | Ausente | Informar alcance antes de excluir |
| PLA-048 | Pessoas | API · obter panorama organizacional | `backend/app/modules/organization/router.py:105` | Parcial | Mostrar totais e vínculos efetivos |
| PLA-049 | Pessoas | Consultar minhas equipes | `backend/app/modules/auth/router_teams.py:34` | Parcial | Filtrar pelo usuário da sessão |
| PLA-050 | Pessoas | Listar equipes da empresa | `backend/app/modules/auth/router_teams.py:76` | Espelhado | Carregar equipes reais |
| PLA-051 | Pessoas | Criar equipe pelo formulário de gestão | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:558` | Espelhado | Tratar duplicidade e falhas |
| PLA-052 | Pessoas | API · excluir equipe | `backend/app/modules/auth/router_teams.py:173` | Ausente | Prever confirmação e impedimentos |
| PLA-053 | Pessoas | Criar equipes padrão em lote | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:775` | Ausente | Revisar itens faltantes |
| PLA-054 | Pessoas | Vincular pessoa à equipe com nível de autoridade | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:849` | Parcial | Incluir autoridade por vínculo |
| PLA-055 | Pessoas | Desvincular pessoa da equipe | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:867` | Espelhado | Confirmar efeito no acesso |
| PLA-056 | Pessoas | Legado · painel separado de equipes fora do seletor atual | `frontend/src/components/modules/config/TeamsSettings.tsx:18` | Incerto | Concentrar gestão no fluxo integrado |
| PLA-057 | Acessos | Guiar escolha de pessoa, equipe, responsabilidades e revisão | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:685` | Espelhado | Mostrar resultado de cada gravação |
| PLA-058 | Acessos | Criar função profissional no catálogo | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:713` | Parcial | Separar cadastro de atribuição |
| PLA-059 | Acessos | API · atualizar função profissional | `backend/app/modules/organization/router.py:162` | Ausente | Oferecer edição do cadastro |
| PLA-060 | Acessos | Vincular função existente à pessoa | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:832` | Parcial | Usar identificador do catálogo |
| PLA-061 | Acessos | API · listar capacidades disponíveis | `backend/app/modules/organization/router.py:80` | Parcial | Distinguir ações ilustradas das autorizáveis |
| PLA-062 | Acessos | Selecionar capacidades para configurar acesso | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:352` | Ausente | Expor seletor granular |
| PLA-063 | Acessos | API · listar papéis de acesso | `backend/app/modules/organization/router.py:421` | Ausente | Separar papéis de responsabilidades |
| PLA-064 | Acessos | API · criar papel de acesso | `backend/app/modules/organization/router.py:439` | Ausente | Definir capacidades do papel |
| PLA-065 | Acessos | API · alterar papel de acesso | `backend/app/modules/organization/router.py:476` | Ausente | Revisar impacto das mudanças |
| PLA-066 | Acessos | API · atribuir papel | `backend/app/modules/organization/router.py:789` | Ausente | Mostrar destinatário e vigência |
| PLA-067 | Acessos | Escolher modelo de responsabilidade | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:291` | Espelhado | Sincronizar catálogo de modelos |
| PLA-068 | Acessos | Criar responsabilidade personalizada | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:729` | Ausente | Expor formulário de cadastro |
| PLA-069 | Acessos | API · alterar responsabilidade | `backend/app/modules/organization/router.py:582` | Ausente | Mostrar alterações do catálogo |
| PLA-070 | Acessos | Criar catálogo recomendado faltante | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:750` | Ausente | Revisar diferenças antes de aplicar |
| PLA-071 | Acessos | Aplicar matriz recomendada de pessoas em lote | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:791` | Ausente | Mostrar pendências e resultados individuais |
| PLA-072 | Acessos | Atribuir responsabilidade a uma pessoa | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:877` | Parcial | Preservar opções de atribuição |
| PLA-073 | Acessos | Consultar modelo de checklist da responsabilidade | `backend/app/modules/organization/router.py:634` | Ausente | Carregar itens atuais |
| PLA-074 | Acessos | Adicionar e remover itens do modelo | `frontend/src/components/modules/config/ResponsibilityChecklistTemplateEditor.tsx:56` | Ausente | Preservar posições ao salvar |
| PLA-075 | Acessos | Marcar item obrigatório | `frontend/src/components/modules/config/ResponsibilityChecklistTemplateEditor.tsx:101` | Ausente | Exibir exigência na revisão |
| PLA-076 | Acessos | Criar ou substituir modelo de checklist | `backend/app/modules/organization/router.py:681` | Ausente | Salvar ordenação e regras |
| PLA-077 | Acessos | Consultar acesso efetivo próprio | `backend/app/modules/organization/router.py:1075` | Infra | Usar na montagem da navegação |
| PLA-078 | Acessos | Atualizar acesso efetivo de outra pessoa e consultar origens | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:1553` | Parcial | Exibir cálculo do servidor |
| PLA-079 | Acessos | Avaliar permissão de página e exceção de superusuário | `frontend/src/hooks/useRBAC.ts:165` | Infra | Aplicar antes de mostrar atalhos |
| PLA-080 | Acessos | Exigir capacidade no servidor | `backend/app/core/capability_guard.py:11` | Infra | Manter validação por operação |
| PLA-081 | Coberturas | Listar planos de cobertura | `backend/app/modules/organization/router.py:895` | Espelhado | Exibir estado e período reais |
| PLA-082 | Coberturas | Informar ausente e intervalo de cobertura | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:900` | Espelhado | Validar datas e fuso |
| PLA-083 | Coberturas | Distribuir responsabilidades entre substitutos por modalidade | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:917` | Parcial | Permitir várias linhas e modos |
| PLA-084 | Coberturas | Gerar prévia do plano | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:925` | Parcial | Identificar plano ainda inativo |
| PLA-085 | Coberturas | Ativar prévia criada em ação separada | `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:936` | Ausente | Exigir retorno de ativação |
| PLA-086 | Marketplace | Abrir regras avançadas de comissão e adicionar faixas | `frontend/src/components/modules/config/ConfigSettings.tsx:652` | Ausente | Incluir editor por canal |
| PLA-087 | Marketplace | Remover regra de comissão | `frontend/src/components/modules/config/ConfigSettings.tsx:704` | Ausente | Permitir revisar antes de salvar |
| PLA-088 | Marketplace | Restaurar tabela padrão de frete do Mercado Livre | `frontend/src/components/modules/config/ConfigSettings.tsx:840` | Ausente | Distinguir restauração de simulação |
| PLA-089 | Marketplace | Consultar matriz de frete por faixas | `frontend/src/components/modules/config/ConfigSettings.tsx:865` | Ausente | Manter cabeçalhos e unidades |
| PLA-090 | Auditoria | Associar contexto da requisição ao registro | `backend/app/modules/audit/service.py:20` | Infra | Propagar correlação entre serviços |
| PLA-091 | Auditoria | Registrar mudanças de configuração | `backend/app/modules/config/router.py:47` | Infra | Preservar diferenças sem expor segredos |
| PLA-092 | Auditoria | API · filtrar eventos por ator, ação, entidade, resultado e período | `backend/app/modules/audit/router.py:123` | Ausente | Criar consulta autorizada |
| PLA-093 | Auditoria | API · paginar eventos por identificador anterior | `backend/app/modules/audit/router.py:126` | Ausente | Manter filtros ao avançar |
| PLA-094 | Auditoria | API · abrir detalhe de evento | `backend/app/modules/audit/router.py:160` | Ausente | Expor mudanças permitidas |
| PLA-095 | Auditoria | API · recuperar eventos da mesma requisição | `backend/app/modules/audit/router.py:183` | Ausente | Ligar detalhe à sequência |
| PLA-096 | Console técnico | API · consultar métricas recentes de rotas da empresa com permissão | `backend/app/modules/observability/router.py:30` | Ausente | Manter acesso restrito |
| PLA-097 | Console técnico | Rust · agregar percentis por empresa no processo | `backend-rust/src/infra_http/observability.rs:654` | Infra | Indicar janela e origem da amostra |
| PLA-098 | Console técnico | Rust · emitir tempo de processamento HTTP | `backend-rust/src/infra_http.rs:96` | Infra | Preservar unidade do indicador |
| PLA-099 | Console técnico | Monitor separado · ler CPU e memória locais | `technical_monitor/server.py:173` | Ausente | Identificar máquina de origem |
| PLA-100 | Console técnico | Monitor separado · sondar saúde da API e disponibilidade da web | `technical_monitor/server.py:362` | Ausente | Diferenciar serviço de página |
| PLA-101 | Console técnico | Monitor separado · testar páginas configuradas | `technical_monitor/server.py:372` | Ausente | Exibir status e latência por destino |
| PLA-102 | Console técnico | Monitor separado · verificar portas locais | `technical_monitor/server.py:384` | Ausente | Separar ambiente local da nuvem |
| PLA-103 | Console técnico | Monitor separado · consultar execuções do observador e da sincronização | `technical_monitor/server.py:388` | Ausente | Indicar fonte e data |
| PLA-104 | Console técnico | Selecionar alvo para inspeção no monitor | `technical_monitor/static/index.html:628` | Ausente | Preservar detalhe por alvo |
| PLA-105 | Console técnico | Forçar nova fotografia das métricas | `technical_monitor/static/index.html:715` | Ausente | Distinguir cache de leitura nova |
| PLA-106 | Console técnico | Ajustar intervalo de atualização automática | `technical_monitor/static/index.html:731` | Ausente | Permitir pausa |
| PLA-107 | Console técnico | Consultar política de sincronização e link manual | `technical_monitor/server.py:413` | Ausente | Corrigir referência ao agendador |
| PLA-108 | Integrações | Condicional · reutilizar conexões ERP por credenciais | `backend/app/core/erp_gateway.py:61` | Infra | Manter conexões no servidor |
| PLA-109 | Integrações | API · obter metadados do ERP | `backend/app/modules/config/router.py:78` | Infra | Restringir visualização técnica |
| PLA-110 | Integrações | Condicional · solicitar URL de autorização Microsoft | `backend/app/modules/integrations/microsoft/router.py:31` | Ausente | Adicionar conexão de conta |
| PLA-111 | Integrações | Receber retorno OAuth Microsoft | `backend/app/modules/integrations/microsoft/router.py:43` | Infra | Validar retorno no navegador e desktop |
| PLA-112 | Integrações | Consultar estado da conexão Microsoft | `backend/app/modules/integrations/microsoft/router.py:93` | Ausente | Mostrar conta e reconexão |
| PLA-113 | Integrações | Sincronizar calendário Microsoft | `backend/app/modules/integrations/microsoft/router.py:124` | Ausente | Exibir resultado e falhas |
| PLA-114 | Integrações | Gerar reunião do Teams | `backend/app/modules/integrations/microsoft/router.py:171` | Ausente | Distinguir link real de evento local |
| PLA-115 | Integrações | Condicional · iniciar autorização do Mercado Livre | `backend/app/modules/mercado_livre/router.py:11` | Ausente | Separar conta conectada de taxas |
| PLA-116 | Integrações | Processar retorno do marketplace | `backend/app/modules/mercado_livre/router.py:20` | Infra | Associar retorno ao contexto correto |
| PLA-117 | Integrações | Condicional · distinguir escopos de leitura e escrita do bot | `backend/app/modules/bot_query/router.py:170` | Infra | Manter autorização por operação |
| PLA-118 | Integrações | Resolver ator da integração MCP | `backend/app/modules/bot_query/router.py:191` | Infra | Conservar autoria na auditoria |
| PLA-119 | Integrações | Listar empresas disponíveis para o bot | `backend/app/modules/bot_query/router.py:210` | Infra | Preservar limites da integração |
| PLA-120 | Integrações | Executar consulta pelo contrato do bot | `backend/app/modules/bot_query/router.py:220` | Infra | Manter contrato independente da busca visual |
| PLA-121 | Integrações | Exportar planilha de marketing pelo bot | `backend/app/modules/bot_query/router.py:622` | Infra | Preservar acesso controlado ao download |
| PLA-122 | Integrações | Criar ou atualizar caso pela integração | `backend/app/modules/bot_query/router.py:392` | Infra | Manter identificador externo |
| PLA-123 | Integrações | Resolver caso pela integração | `backend/app/modules/bot_query/router.py:418` | Infra | Registrar desfecho |
| PLA-124 | Rotinas de fundo | Condicional · configurar job Azure de sincronização delta | `.github/workflows/configure_azure_cron.yml:152` | Infra | Mostrar última execução confirmada |
| PLA-125 | Rotinas de fundo | Condicional · configurar reconciliação de dois meses | `.github/workflows/configure_azure_cron.yml:155` | Infra | Separar reconciliação de delta |
| PLA-126 | Rotinas de fundo | Disparar sincronização manual por workflow | `.github/workflows/erp_sync.yml:8` | Infra | Exibir origem manual |
| PLA-127 | Rotinas de fundo | Agendar coleta de sinais SRE a cada quatro horas | `.github/workflows/sre_observer.yml:6` | Infra | Vincular execução ao relatório |
| PLA-128 | Rotinas de fundo | Publicar relatório como artefato do workflow | `.github/workflows/sre_observer.yml:47` | Infra | Preservar referência do relatório |
| PLA-129 | Rotinas de fundo | Autenticar chamadas do agendador | `backend/app/modules/cron/router.py:23` | Infra | Manter credencial fora da interface |
| PLA-130 | Rotinas de fundo | Disparar sincronização de vendas | `backend/app/modules/cron/router.py:45` | Infra | Identificar tipo e execução |
| PLA-131 | Rotinas de fundo | Disparar sincronização de estoque | `backend/app/modules/cron/router.py:71` | Infra | Indicar última atualização |
| PLA-132 | Rotinas de fundo | Coordenar vendas e estoque numa chamada | `backend/app/modules/cron/router.py:91` | Infra | Separar resultados das etapas |
| PLA-133 | Rotinas de fundo | Reprocessar meses recentes | `backend/app/modules/cron/router.py:123` | Infra | Informar janela processada |
| PLA-134 | Rotinas de fundo | API técnica · consultar estado da sincronização | `backend/app/modules/cron/router.py:146` | Ausente | Exibir estado atual |
| PLA-135 | Rotinas de fundo | API técnica · consultar histórico de execuções | `backend/app/modules/cron/router.py:160` | Ausente | Exibir início, fim e resultado |
| PLA-136 | Rotinas de fundo | Reconstruir perfis de segurança de ADS | `backend/app/modules/cron/router.py:182` | Infra | Associar resultado à execução |
| PLA-137 | Rotinas de fundo | Disparar auditoria de saúde do estoque | `backend/app/modules/cron/router.py:207` | Infra | Indicar período analisado |
| PLA-138 | Rotinas de fundo | Disparar auditoria de acurácia da previsão paralela | `backend/app/modules/cron/router.py:226` | Infra | Distinguir avaliação de previsão vigente |
| PLA-139 | Rotinas de fundo | Controlar concorrência de sincronizações | `backend/app/core/sync_lock.py:34` | Infra | Distinguir bloqueio de erro |
| PLA-140 | Rotinas de fundo | Registrar início e fim de sincronização | `backend/app/core/sync_lock.py:103` | Infra | Propagar identificador da execução |
| PLA-141 | Rotinas de fundo | Atualizar progresso de trabalho assíncrono | `backend/app/core/jobs.py:109` | Infra | Representar etapas intermediárias |
| PLA-142 | Rotinas de fundo | Registrar falha de trabalho assíncrono | `backend/app/core/jobs.py:143` | Infra | Exibir motivo apropriado ao operador |
| PLA-143 | Rotinas de fundo | Emitir evento operacional na transação | `backend/app/modules/workflow/service.py:44` | Infra | Preservar vínculo com a alteração |
| PLA-144 | Rotinas de fundo | Processar eventos pendentes | `backend/app/modules/workflow/service.py:93` | Infra | Conferir gatilho antes de indicar periodicidade |
| PLA-145 | Rotinas de fundo | Distribuir eventos aos assinantes de um canal | `backend/app/core/realtime.py:91` | Infra | Tratar perda de conexão |
| PLA-146 | Web | Destacar destino ativo pela rota e parâmetros | `frontend/src/components/layout/Sidebar.tsx:446` | Espelhado | Manter seleção em links diretos |
| PLA-147 | Web | Recolher ou expandir menu lateral | `frontend/src/components/layout/Header.tsx:76` | Espelhado | Preservar preferência |
| PLA-148 | Web | Navegar pela trilha de empresa, seção e página na web | `frontend/src/components/layout/Header.tsx:86` | Ausente | Restaurar acesso à seção superior |
| PLA-149 | Web | Alternar tema claro e escuro | `frontend/src/components/layout/Header.tsx:166` | Espelhado | Persistir escolha |
| PLA-150 | Web | Abrir paleta pelo teclado | `frontend/src/providers/CommandPaletteProvider.tsx:23` | Espelhado | Preservar foco e fechamento |
| PLA-151 | Web | Filtrar páginas da paleta pelas permissões | `frontend/src/components/CommandPalette.tsx:455` | Parcial | Usar acesso efetivo |
| PLA-152 | Web | Buscar registros pela API global | `frontend/src/components/CommandPalette.tsx:358` | Parcial | Substituir índice de exemplos |
| PLA-153 | Web | Fixar ou desafixar página no perfil | `frontend/src/components/CommandPalette.tsx:419` | Ausente | Sincronizar com menu lateral |
| PLA-154 | Web | Recuperar páginas recentes do armazenamento local | `frontend/src/components/CommandPalette.tsx:1107` | Ausente | Filtrar por sessão e acesso |
| PLA-155 | Web | Condicional · restaurar cenário de demonstração inclusive por chave legada | `frontend/src/providers/SandboxProvider.tsx:85` | Ausente | Identificar cenário ativo |
| PLA-156 | Web | Condicional · renovar cotação USD/BRL a cada minuto | `frontend/src/components/layout/MarketSourcingHeaderTicker.tsx:58` | Ausente | Mostrar fonte e horário |
| PLA-157 | Web | Enviar sinais periódicos de presença e reagir à visibilidade | `frontend/src/context/PresenceContext.tsx:106` | Infra | Respeitar ciclo da janela |
| PLA-158 | Web | Tentar registrar saída ao descarregar a página | `frontend/src/context/PresenceContext.tsx:152` | Infra | Prever expiração sem aviso |
| PLA-159 | Web | Atualizar lista de pessoas online | `frontend/src/components/layout/OnlineUsersPresence.tsx:228` | Ausente | Separar presença de mesas ilustradas |
| PLA-160 | Web | Contar notificações não lidas no cabeçalho | `frontend/src/components/layout/NotificationMenu.tsx:99` | Parcial | Distinguir notificações da caixa de entrada |
| PLA-161 | Web | Marcar todas como lidas com atualização otimista | `frontend/src/components/layout/NotificationMenu.tsx:102` | Parcial | Reverter em falha da API |
| PLA-162 | Web | API · marcar uma notificação lida | `backend/app/modules/notifications/router.py:75` | Parcial | Usar identificador persistido |
| PLA-163 | Web móvel | Alternar entre início, vendas, Meu Dia e financeiro segundo permissões | `frontend/src/components/layout/MobileBottomNav.tsx:25` | Ausente | Prever barra inferior responsiva |
| PLA-164 | Web móvel | Expandir categorias no menu móvel | `frontend/src/components/layout/MobileSidebar.tsx:42` | Ausente | Adaptar alvos ao toque |
| PLA-165 | Web móvel | Abrir busca rápida pelo botão móvel | `frontend/src/components/layout/Header.tsx:155` | Ausente | Dispensar atalho físico |
| PLA-166 | Web móvel | Reservar área segura para navegação inferior | `frontend/src/components/layout/MainLayoutWrapper.tsx:109` | Ausente | Conferir conteúdo e teclado virtual |
| PLA-167 | Desktop | Condicional · gerar exportação estática para Tauri | `frontend/next.config.js:11` | Infra | Validar rotas empacotadas |
| PLA-168 | Desktop | Detectar ambiente nativo e usar layout web fora dele | `frontend/src/features/desktop/desktop-shell.tsx:22` | Infra | Manter alternativa web |
| PLA-169 | Desktop | Focalizar janela existente ao abrir segunda instância | `desktop-tauri/src/lib.rs:92` | Infra | Testar reativação |
| PLA-170 | Desktop | Abrir janela com uma WebView em Vendas e abas React | `desktop-tauri/src/tabs.rs:10` | Infra | Definir rota inicial autenticada |
| PLA-171 | Desktop | Ajustar WebView a redimensionamento e escala | `desktop-tauri/src/tabs.rs:24` | Infra | Testar mudança de monitor |
| PLA-172 | Desktop | Arrastar janela e usar controles durante login | `frontend/src/features/desktop/desktop-shell.tsx:27` | Ausente | Prever moldura de autenticação |
| PLA-173 | Desktop | Minimizar, maximizar e fechar janela | `frontend/src/features/desktop/window-controls.tsx:21` | Espelhado | Validar comandos no host escolhido |
| PLA-174 | Desktop | Selecionar aba pelo título da rota | `frontend/src/features/desktop/desktop-workspace.tsx:55` | Espelhado | Preservar estado da página |
| PLA-175 | Desktop | Fechar aba pelo menu | `frontend/src/features/desktop/desktop-workspace.tsx:82` | Espelhado | Definir comportamento da última aba |
| PLA-176 | Desktop | Reordenar abas por arraste | `frontend/src/features/desktop/desktop-workspace.tsx:41` | Ausente | Indicar posição de destino |
| PLA-177 | Desktop | Abrir link em nova aba pelo menu de contexto | `frontend/src/features/desktop/desktop-workspace.tsx:205` | Ausente | Preservar parâmetros |
| PLA-178 | Desktop | Abrir link em tela dividida | `frontend/src/features/desktop/desktop-workspace.tsx:206` | Ausente | Manter contexto independente |
| PLA-179 | Desktop | Trocar painéis de lado | `frontend/src/features/desktop/desktop-workspace.tsx:67` | Ausente | Preservar foco |
| PLA-180 | Desktop | Mover aba entre painéis | `frontend/src/features/desktop/desktop-workspace.tsx:69` | Ausente | Manter histórico da aba |
| PLA-181 | Desktop | Redimensionar divisão com ponteiro ou setas | `frontend/src/features/desktop/desktop-workspace.tsx:314` | Ausente | Preservar largura mínima |
| PLA-182 | Desktop | Maximizar painel ocultando o outro | `frontend/src/features/desktop/desktop-workspace.tsx:284` | Ausente | Restaurar divisão anterior |
| PLA-183 | Desktop | Criar e fechar abas com Ctrl+T e Ctrl+W | `frontend/src/features/desktop/desktop-workspace.tsx:246` | Ausente | Vincular ao painel ativo |
| PLA-184 | Desktop | Percorrer abas com Ctrl+Tab | `frontend/src/features/desktop/desktop-workspace.tsx:248` | Ausente | Respeitar ordem e sentido |
| PLA-185 | Desktop | Percorrer histórico da aba com Alt e setas | `frontend/src/features/desktop/desktop-workspace.tsx:253` | Ausente | Manter pilha por aba |
| PLA-186 | Desktop | Legado aparente · script de atalhos por mensagens nativas | `desktop-tauri/src/tab-content.js:25` | Incerto | Confirmar uso antes de portar |
| PLA-187 | Atualização | Atualizar dados invalidando consultas ativas no roteador desktop | `frontend/src/features/desktop/desktop-workspace.tsx:152` | Infra | Separar atualização de dados da versão |
| PLA-188 | Atualização | Consultar versão, sistema e arquitetura por comando nativo | `desktop-tauri/src/lib.rs:46` | Infra | Expor informações de suporte |
| PLA-189 | Atualização | Testar saúde da API pelo host Tauri | `desktop-tauri/src/lib.rs:57` | Infra | Distinguir indisponibilidade de versão antiga |
| PLA-190 | Atualização | Gerar instaladores Windows NSIS e MSI | `desktop-tauri/README.md:38` | Infra | Documentar entrega da versão |
| PLA-191 | Atualização | Pendente de confirmação · atualização automática do binário sem registro identificado no construtor | `desktop-tauri/src/lib.rs:91` | Incerto | Confirmar canal e mecanismo de distribuição |

## Riscos e diferenças entre implementações

- **Identidade e isolamento.** A seleção pelo navegador passa pelo cliente HTTP e o servidor resolve a empresa. Em Rust, conferir `backend-rust/src/domains/organization.rs:77`. A edição do perfil tenta atualizar metadados e imagem separadamente em `frontend/src/context/UserContext.tsx:158`. A confirmação de senha em `frontend/src/components/modules/config/ProfileSettings.tsx:141` só encerra um temporizador. A exclusão Python em `backend/app/modules/auth/router_members.py:241` alcança contas e vínculos de empresas, operação de alcance maior que retirar alguém de uma equipe.
- **Concessões parciais.** O assistente grava equipe e depois atribui responsabilidades em série em `frontend/src/components/modules/config/OrganizationAccessSettings.tsx:685`. Uma falha intermediária pede releitura antes de repetir. Conferir autoridade, período, origem das concessões e cobertura ativa no servidor. Uma data da simulação não representa por si só um intervalo com fuso.
- **Superfícies de API.** O FastAPI inclui os roteadores em `backend/app/main.py:242` e `backend/app/main.py:252`. O serviço Rust combina domínios e infraestrutura em `backend-rust/src/main.rs:2095`. O registro em `backend-rust/src/domains/mod.rs:31` liga organização e integrações. O registro de uma rota não atesta igualdade de resposta, escopo, efeitos ou tratamento de erro.
- **Organização em Rust.** Há criação e vínculo de empresas em `backend-rust/src/domains/organization/admin_companies_and_members.rs:24`, escrita de membros em `backend-rust/src/domains/organization/members_write.rs:22`, vínculos em `backend-rust/src/domains/organization/team_memberships.rs:22` e catálogo em `backend-rust/src/domains/organization/directory.rs:25`. O modelo de checklist tem rota em `backend-rust/src/domains/organization/checklist_templates.rs:22`. Prévia e ativação ficam em `backend-rust/src/domains/organization/coverage.rs:180` e `backend-rust/src/domains/organization/coverage.rs:287`. A atribuição direta de papel de `backend/app/modules/organization/router.py:789` também possui rota em `backend-rust/src/domains/organization/team_memberships.rs:31`.
- **Configuração e diagnóstico.** Em Rust, escrita unitária e em lote, auditoria e presença aparecem em `backend-rust/src/domains/organization.rs:56`, metadados em `backend-rust/src/domains/organization/erp_meta.rs:79` e recálculo em `backend-rust/src/domains/organization/recalculate_taxes.rs:49`. A visão protegida de métricas em `backend-rust/src/infra_http/observability.rs:541` cobre o processo. O monitor separado agrega sondagens em `technical_monitor/server.py:357`. Uma página acessível por HTTP não comprova sucesso de um fluxo autenticado.
- **Integrações e agenda.** As rotas Microsoft e Mercado Livre também aparecem em `backend-rust/src/domains/integrations/microsoft.rs:26` e `backend-rust/src/domains/integrations/mercado_livre_auth.rs:28`. Para rotinas, comparar `backend-rust/src/domains/integrations/cron.rs:23`, `backend-rust/src/domains/integrations/cron_extra.rs:26` e `backend-rust/src/domains/integrations/cron/ads_safety.rs:19` com `backend/app/core/scheduler.py:60`. O monitor ainda atribui a agenda ao GitHub Actions em `technical_monitor/server.py:413`. O workflow `.github/workflows/erp_sync.yml:4` aponta migração para Azure e mantém disparo manual. A configuração declarada não comprova jobs ativos.
- **Janela e atualização.** A seleção do shell depende da compilação em `frontend/src/app/layout.tsx:98` e da detecção em execução. A janela atual hospeda uma WebView com abas React. Restam scripts de abas em `frontend/public/desktop-tabs/tabs.js:21` e `desktop-tauri/src/tab-content.js:25`. Evitar duplicar atalhos. Exportação, instalador, recarga de consultas e atualização do executável são operações distintas.

## Evidências do protótipo

- `prototipos/pareto-desktop/README.md:3` delimita o cenário em memória. `prototipos/pareto-desktop/administracao/pessoas.js:42` e `prototipos/pareto-desktop/administracao/pessoas.js:61` mostram ficha e diretório. O escritório é ilustrativo conforme `prototipos/pareto-desktop/README.md:78`.
- `prototipos/pareto-desktop/administracao/acessos.js:57` edita equipe e integrantes. O catálogo em `prototipos/pareto-desktop/administracao/acessos.js:71` apresenta atividades. O guia em `prototipos/pareto-desktop/administracao/acessos.js:97` termina em aplicação local. A cobertura em `prototipos/pareto-desktop/administracao/acessos.js:143` reúne uma atividade, duas pessoas, datas e motivo. Retirar uma simulação não comprova revogação.
- Identidade e perfil usam `prototipos/pareto-desktop/administracao/ajustes.js:25` e `prototipos/pareto-desktop/administracao/ajustes.js:36`. O nome pessoal está bloqueado. A amostra permite apelido e prévia regional. Taxas, volumes e parâmetros aparecem em `prototipos/pareto-desktop/administracao/ajustes.js:100`, `prototipos/pareto-desktop/administracao/ajustes.js:119` e `prototipos/pareto-desktop/administracao/ajustes.js:145`. Comparar carga e ajustar cor são gestos próprios da maquete.
- A paleta em `prototipos/pareto-desktop/acoes.js:62` atende ao atalho em `prototipos/pareto-desktop/acoes.js:330`. A barra em `prototipos/pareto-desktop/app.js:48` e o despacho em `prototipos/pareto-desktop/acoes.js:206` cobrem janela, tema, menu e abas. O host em `prototipos/pareto-desktop/janela.rs:12` usa Wry. No HTML isolado, os comandos dependem da ponte nativa. A caixa em `prototipos/pareto-desktop/trabalho/entrada.js:52` ilustra contagem e leitura coletiva.

## Lacunas e limites

Ficam por verificar o destino de distribuição e atualização automática, a exposição de telas técnicas fora do menu atual, as permissões efetivas em cada backend e a recuperação de gravações parciais. A prioridade de integração é identificar sessão e empresa antes de carregar dados, conferir acessos antes de oferecer comandos e distinguir prévia de execução confirmada. Também faltam testes de navegação móvel, retorno OAuth, retomada de janela, concorrência entre abas e falha de rede.

O recorte de desktop é Tauri com o frontend compartilhado. O cliente separado em `pareto-rust/desktop/src/main.rs:1` fica fora dessa comparação. Tarefas, chat e widget entram apenas nas dependências transversais. A análise usou arquivos locais de código e documentação, sem executar clientes, serviços, workflows ou chamadas a contas externas.
