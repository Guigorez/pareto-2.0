# Escritas da tela de equipes

O Rust atende `POST /api/v1/teams` e `POST /api/v1/teams/`, além de `DELETE /api/v1/teams/{team_id}`. Os dois GETs existentes (`/teams` e `/teams/`) continuam montados. A autorização de escrita usa a verificação administrativa de empresa já adotada pelo diretório de Organização; a criação e remoção gravam `audit_events` na mesma transação da alteração.

O FastAPI redireciona `POST /teams` para `/teams/` com HTTP 307. O Rust atende o alias diretamente. O runner registra essa diferença e verifica a resposta idempotente no alias Rust.

## Diferenças de escopo observadas

- O handler Python procura `Team.name` globalmente e, ao encontrá-lo, cria `team_companies` para a empresa atual. O Rust retorna HTTP 409 quando a equipe homônima já está vinculada a outra empresa. Essa escolha evita conceder acesso a uma equipe alheia por colisão de nome. Repetir a criação dentro da empresa que já possui o vínculo permanece idempotente.
- O handler Python exclui `team_members` e a equipe sem verificar outros vínculos empresariais. O Rust remove primeiro apenas `team_companies` da empresa ativa. Se restar outra empresa, mantém `teams`, `team_members` e os vínculos legados e remove apenas `organization_team_memberships` da empresa que perdeu o vínculo. Sem outras empresas, remove as projeções e a equipe.
- Na fixture com as chaves estrangeiras atuais, o DELETE Python de uma equipe recém-criada retorna HTTP 500 porque mantém a referência de `team_companies` a `teams`. A repetição também retorna 500. O Rust apaga o vínculo na mesma transação e retorna HTTP 200. A repetição retorna HTTP 404.
- A resposta de criação para uma equipe já existente e vinculada continua com `member_count: 0`, conforme o handler Python. Criações novas retornam HTTP 200, preservando o status legado.

O runner [`run_organization_teams_write_http_parity.py`](run_organization_teams_write_http_parity.py) compara os dois backends em bancos PostgreSQL 18 descartáveis, assina JWTs contra JWKS local e aceita `--rust-bin`. A fixture é sintética e inclui uma equipe ligada a duas empresas para verificar a salvaguarda de exclusão.
