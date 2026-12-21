# Aurora · reconciliação do esquema (P0.2)

Referência: [AUDITORIA-DESKTOP-2026-12-14.md](../../docs/aurora/AUDITORIA-DESKTOP-2026-12-14.md) · P0.2.

## 1. O que mudou

A revisão versionada `20261214120000_add_aurora_collab_and_intelligence_schema`
(`down_revision = 20261201160000`) passa a provisionar as nove tabelas que o
Rust criava apenas em tempo de execução:

| Origem no Rust | Tabelas |
| --- | --- |
| `backend-rust/src/domains/aurora_collab/schema.rs` | `aurora_channels`, `aurora_messages`, `aurora_docs`, `aurora_tasks`, `aurora_events`, `aurora_chart_snapshots` |
| `backend-rust/src/domains/aurora_intelligence.rs` | `aurora_decisions`, `aurora_automations`, `aurora_saved_number_alerts` |

O DDL foi transcrito do Rust sem alterar o Rust: mesmas colunas, nulabilidade,
defaults, `UNIQUE (company_id, slug)`, chaves estrangeiras (`CASCADE` e
`SET NULL`) e os 15 índices, incluindo o índice parcial de mensagens fixadas
(`WHERE pinned`). Em PostgreSQL, `id` sai como `BIGSERIAL` e os carimbos como
`TIMESTAMP WITH TIME ZONE`; em SQLite — apenas fixture descartável — `id` usa
`INTEGER` para manter o autoincremento.

As tabelas continuam fora de `SQLModel.metadata` de propósito: o Rust é o dono
do runtime e a API Python não as consulta. Por isso, `alembic/env.py` ignora
essas tabelas em `include_object`, e o autogenerate deixa de propor
`DROP TABLE aurora_*`. O mesmo vale para os índices `aurora_*`.

## 2. Garantias da revisão

- **Reexecutável.** Se a tabela já existe (caso de um banco em que o `ensure()`
  do Rust rodou), ela não é recriada: as colunas e a nulabilidade são
  conferidas e só os índices ausentes são criados.
- **Falha explícita, sem destruição.** Tabela com layout diferente aborta o
  upgrade com `RuntimeError` citando as colunas divergentes. Nada é dropado,
  truncado ou reescrito no upgrade.
- **Downgrade não apaga dados.** O downgrade só remove tabelas vazias. Se
  houver qualquer linha, ele aborta e lista as tabelas com contagem.
- **Testes offline.** `backend/tests/test_aurora_schema_migrations.py` prova a
  paridade com o DDL Rust lendo os arquivos do Rust, e cobre upgrade duplo,
  guarda de compatibilidade, downgrade seguro e o guard de autogenerate.
  `backend/tests/test_migrations.py` cobre o caminho real de upgrade até o novo
  head. Tudo em SQLite descartável, sem banco real, rede ou variáveis de
  ambiente do operador.

## 3. Reconciliação de um banco existente

A revisão gravada no banco examinado era `20261124100000`, três revisões atrás
do head anterior. Entre elas está `20261124150000`, que **remove**
`guilhermina_reports` e `nala_reports`. A revisão nova não altera esse
histórico e não substitui a aprovação de descarte.

1. Tirar um ponto de restauração verificável (snapshot do provedor ou
   `pg_dump` completo) e registrar a revisão atual:
   `alembic current`.
2. Comparar as tabelas já existentes com o DDL antes de avançar:
   `mcp_write_operations` (colunas, PK composta, índices),
   `guilhermina_reports`/`nala_reports` (dependentes, retenção, cópia
   restaurável e aprovação) e as três tabelas de Romaneio.
3. Somente com a aprovação de descarte registrada, aplicar a cadeia com
   `backend/scripts/migrate.py` (ou `alembic upgrade head`).
4. Validar depois do upgrade: `alembic current` no head
   `20261214120000`; as nove tabelas e os índices listados em
   `test_aurora_schema_migrations.py`; contagens por empresa, por exemplo

   ```sql
   SELECT company_id, count(*) FROM aurora_channels GROUP BY company_id;
   SELECT company_id, count(*) FROM aurora_messages GROUP BY company_id;
   SELECT company_id, count(*) FROM aurora_tasks    GROUP BY company_id;
   ```

   e o startup do Rust sem aviso de criação de esquema.
5. Nunca marcar `alembic stamp head` em um banco com revisões pendentes: isso
   esconde a diferença entre a estrutura e o histórico, exatamente o problema
   que a auditoria apontou.

## 4. Pendências conhecidas

- **Bootstrap de banco vazio.** `backend/scripts/migrate.py` cria um banco
  novo a partir de `SQLModel.metadata` e faz `stamp head`; nenhuma revisão é
  reproduzida nesse caminho. Como as tabelas Aurora não estão no metadata do
  Python, um banco recém-bootstrapped não as recebe pelo Alembic — o `ensure()`
  do Rust continua sendo a rede de segurança. Corrigir isso exige alterar o
  bootstrap (fora do escopo desta entrega): ou registrar as nove tabelas no
  metadata de bootstrap, ou executar a etapa de esquema da revisão após o
  `create_all`.
- **Revisão destrutiva.** `20261124150000` continua removendo
  `guilhermina_reports` e `nala_reports`. Este trabalho não a executou nem a
  alterou; segue exigindo cópia restaurável e aprovação.
- **Tarefas legadas.** O aceite da auditoria pede mapear responsáveis, prazos,
  histórico, anexos, permissões e vínculos das tabelas antigas de tarefas,
  agenda, aprovações e notificações, e definir origem canônica ou ponte. Esta
  entrega apenas versiona o esquema Aurora; a migração de dados e a ponte de
  compatibilidade continuam abertas.
- **Ensaio em PostgreSQL.** A paridade foi validada em SQLite e o DDL
  PostgreSQL foi conferido na compilação do dialeto, não executado. O aceite
  ainda pede ensaio em banco novo e em cópia de base no PostgreSQL descartável,
  com restauração da cópia.
- **Modo offline do Alembic.** Assim como as revisões imediatamente anteriores,
  esta usa `sa.inspect` para ser reexecutável e não gera SQL com
  `alembic upgrade --sql`.
- **Propriedade definitiva.** O `ensure()` do Rust permanece como criação
  defensiva. Quando o Alembic for o único responsável em produção, o Rust pode
  parar de criar esquema — mudança no Rust, fora deste escopo.

## 5. Rollback seguro

A ordem preferida é restaurar o ponto de restauração criado antes do upgrade.
O `downgrade` existe, mas é destrutivo por natureza (remove tabelas):

1. Confirmar que não há escrita do Rust em andamento (janela de manutenção).
2. Exportar os dados Aurora. Exemplo:

   ```bash
   pg_dump --data-only --table='aurora_*' "$DATABASE_URL" > aurora-data.sql
   ```

   Alternativa por tabela: `COPY aurora_messages TO ...`.
3. Conferir a cópia (contagens por empresa iguais às do banco).
4. `alembic downgrade 20261201160000`. Só conclui se todas as nove tabelas
   estiverem vazias; caso contrário, aborta e lista o que ainda tem linhas.
5. Validar que as tabelas sumiram e que `alembic current` voltou a
   `20261201160000`. O Rust recria as tabelas vazias no próximo startup, se
   necessário.

Não encadear `downgrade` abaixo de `20261201160000` sem uma decisão explícita:
o passo seguinte removido é `mcp_write_operations` e, na sequência, voltam as
tabelas de relatórios descartadas.
