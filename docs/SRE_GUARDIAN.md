# Pareto SRE Guardian

O SRE Guardian separa observação determinística de correção com IA. O GitHub
Actions monitora produção sem consumir créditos de modelo. O Jules é o agente
corretivo preferencial; o Antigravity atua como ponte local e alternativa de
execução, sempre usando exclusivamente a quota do Google AI Pro.

## Fluxo

1. `.github/workflows/sre_observer.yml` roda a cada quatro horas e depois do CI da
   branch `main`.
2. `scripts/sre_observer.py` consulta `/health`, o último CI e grupos não
   resolvidos vistos nas últimas 24 horas no Sentry.
3. Toda execução gera `report.md` e `report.json` no resumo/artefato do workflow.
4. Quando o conjunto de incidentes muda, o workflow cria ou atualiza a Issue
   `[SRE] Pareto incident inbox`, marcada com `sre-guardian` e `antigravity`.
5. O Jules Scheduled Task (ou o Antigravity como alternativa local) tria essa
   Issue em ambiente isolado e, quando houver correção segura e verificável,
   abre um PR. Nunca faz merge ou deploy.

O coletor não envia prompts nem chama APIs de IA. Dados do Sentry são limitados a
metadados de grupos e passam por sanitização básica; stack traces completos e
eventos de usuário não são copiados para o GitHub.

## Estado atual

Em 31 de agosto de 2026, a ativação de produção e a configuração do agente
corretivo foram concluídas:

- Projeto Sentry `pareto-backend` criado na organização `guigorez` com FastAPI,
  Error Monitoring, Logs e Tracing.
- Integração interna `Pareto SRE Observer` criada com Issue & Event em modo
  Read (`event:read`).
- GitHub Actions possui `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` e `SENTRY_PROJECT`.
- Render possui `SENTRY_DSN` no serviço backend de produção.
- `backend/app/main.py` usa `enable_logs=True` desde o commit `f1bf0d9`.
- Deploy corrigido concluído com sucesso; `/health` respondeu HTTP 200.
- Sentry recebeu trace/span e logs de aplicação, incluindo `api.started`.
- A execução `Pareto SRE Observer #4` concluiu com sucesso, gerou o artefato e
  confirmou health e Sentry como `ok`, sem abrir Issue SRE.
- O estado geral dessa execução ficou `critical` apenas porque ela avaliou o CI
  anterior da `main`, que falhou no frontend com 78 erros e 502 warnings de lint;
  os jobs `hygiene` e `backend` passaram. Isso era independente da ativação do
  Sentry.
- O CI do frontend foi corrigido e publicado na `main` pelo commit `80038b1`.
  As validações locais `npm run lint` (0 erros) e `npm run typecheck` passaram;
- O GitHub confirmou o CI e o observador após essa correção: CI #16, CI #17,
  CI #18 e CI #19 passaram; o `Pareto SRE Observer #7`, #8 e #9 terminaram
  `healthy`. A rodada mais recente confirmou health HTTP 200, Sentry sem
  grupos não resolvidos, CI `success` e nenhum annotation.
- A branch limpa `codex/jules-sync` foi publicada no GitHub a partir do
  `origin/main` no commit `9d215a6`, sem incluir alterações locais não
  commitadas.
- O repositório `Guigorez/pareto-2.0` foi conectado ao Jules e a Scheduled Task
  corretiva foi criada para todos os dias às `09:00 GMT-3`, usando
  `codex/jules-sync` e o prompt de `docs/jules/PARETO_SRE_SCHEDULE_PROMPT.md`.
- A tarefa do Jules não executa merge nem deploy e não foi disparada
  imediatamente após a criação.

Os valores do token e da DSN ficam apenas nos respectivos cofres de secrets e
não são registrados neste documento.

## Configuração do GitHub

Em **Settings > Secrets and variables > Actions**, crie os seguintes repository
secrets:

- `SENTRY_AUTH_TOKEN`: token de integração do Sentry somente leitura, com
  `event:read`.
- `SENTRY_ORG`: slug da organização no Sentry.
- `SENTRY_PROJECT`: slug do projeto backend no Sentry.

Opcionalmente, crie a repository variable `SRE_BACKEND_URL`. Sem ela, o coletor
usa `https://pareto-backend-3c4k.onrender.com`.

O health check tolera até 60 segundos para acomodar cold starts do Render. Uma
resposta lenta isolada fica registrada, mas não abre incidente; indisponibilidade
ou resposta inválida abrem. A consulta do Sentry pode ser personalizada com a
repository variable `SRE_SENTRY_QUERY` no futuro.

O `GITHUB_TOKEN` é fornecido automaticamente pelo Actions e possui somente
`actions:read`, `contents:read` e `issues:write` neste workflow.

O observador já está ativo na nuvem: roda a cada quatro horas e também depois
do CI da `main`. Portanto, não é necessário configurar outra automação nem usar
IA para manter a observação funcionando. A validação pós-correção foi
confirmada pelos workflows #7, #8 e #9; uma execução manual de **Pareto SRE
Observer > Run workflow** permanece opcional.

O Jules já está configurado como agente corretivo. Ainda é necessário configurar
no computador principal a ponte local que atualiza a branch `codex/jules-sync`.
Essa ponte depende do Antigravity, do Git e da autenticação local do GitHub.

## Ponte local para o Jules

O Jules trabalha sobre o conteúdo publicado no GitHub; ele não enxerga mudanças
que permanecem apenas no disco local. Para eliminar esse esquecimento, o
Antigravity deve executar uma tarefa diária cinco minutos antes do Jules,
às `08:55 GMT-3`:

1. Executar `python scripts/jules_checkpoint.py --push --branch codex/jules-sync`.
2. Criar um checkpoint usando índice Git temporário, sem mudar a branch ativa.
3. Recusar secrets, arquivos de credencial, branch `main` e operações destrutivas.
4. Publicar somente a branch `codex/jules-sync`.

O prompt do checkpoint está em
`docs/antigravity/PARETO_JULES_CHECKPOINT_PROMPT.md`. A Scheduled Task do Jules
usa essa branch como origem e o prompt em
`docs/jules/PARETO_SRE_SCHEDULE_PROMPT.md`. A margem de cinco minutos foi
escolhida; o Jules deve confirmar que o checkpoint foi publicado antes de
trabalhar.

Essa ponte não publica em `main`, não faz merge e não dispara correção de código.
Ela existe apenas para backup e para manter o contexto do Jules sincronizado.

## Configuração do Antigravity 2.0

Antes de criar a tarefa:

1. Confirme que o projeto `Pareto` aponta para este repositório.
2. Autentique o GitHub CLI (`gh auth status`) com permissão para criar branches e
   PRs neste repositório.
3. Mantenha desativado qualquer fallback para compra/uso de créditos adicionais.
   A tarefa deve parar quando a quota do Google AI Pro acabar.
4. Use o preset de segurança mais restrito que permita worktrees, `git`, `gh` e
   os comandos de verificação do projeto.

Crie uma tarefa diária às 08:55, cinco minutos antes do Jules. Scheduled Tasks
usam Flash; por isso esta rotina deve apenas publicar o checkpoint com o script
de sincronização e parar diante de secrets, divergências ou erros.

Copie o conteúdo de `docs/antigravity/PARETO_JULES_CHECKPOINT_PROMPT.md` para o
campo **Prompt** da tarefa.

No Antigravity CLI, a configuração equivalente para impedir fallback para
créditos adicionais é:

```json
{
  "useG1Credits": false
}
```

## Política de autonomia

Permitido sem aprovação adicional:

- ler a Issue SRE e links associados;
- reproduzir falhas em ambiente local;
- criar worktree/branch `antigravity/sre-*`;
- editar código dentro do worktree;
- executar lint, testes, typecheck e build;
- abrir um PR em modo draft com evidências.

Sempre exige revisão humana:

- merge e deploy;
- migrations ou alterações destrutivas de banco;
- autenticação, autorização e gestão de secrets;
- cobrança, integrações financeiras ou exclusão de dados;
- mudanças sem teste/reprodução confiável.

## Execução local do observador

Sem publicar Issue:

```powershell
python scripts/sre_observer.py --dry-run --output-dir tmp/sre-output
```

Os dados do Sentry são opcionais localmente. Sem os três valores, o relatório
marca a integração como `not_configured` e continua com health check.
