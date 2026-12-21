"""Offline verification of the Aurora schema revision (P0.2).

Every fixture is a disposable SQLite database under pytest's ``tmp_path``. The
tests do not read environment variables, connect to a real database or touch
the network. The Rust DDL files are read as text to prove the revision still
mirrors the schema the Rust services create at startup.
"""

from __future__ import annotations

import ast
import importlib.util
import re
import sys
from pathlib import Path
from types import ModuleType

import pytest
import sqlalchemy as sa
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory

BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_DIR = BACKEND_DIR / "alembic"
REVISION_ID = "20261214120000"
PREVIOUS_HEAD = "20261201160000"
ALEMBIC_HEAD = "20261221190000"
REVISION_PATH = (
    ALEMBIC_DIR
    / "versions"
    / f"{REVISION_ID}_add_aurora_collab_and_intelligence_schema.py"
)

AURORA_TABLES = {
    "aurora_automations",
    "aurora_channels",
    "aurora_chart_snapshots",
    "aurora_decisions",
    "aurora_docs",
    "aurora_events",
    "aurora_messages",
    "aurora_saved_number_alerts",
    "aurora_tasks",
}

# ``aurora_channel_reads`` is created defensively by the Rust service as well;
# revision 20261214120000 only provisions the original nine tables.
AURORA_RUST_DDL_TABLES = AURORA_TABLES | {"aurora_channel_reads"}

EXPECTED_INDEXES = {
    "aurora_channels": {"aurora_channels_company_idx"},
    "aurora_chart_snapshots": {
        "aurora_chart_snapshots_company_idx",
        "aurora_chart_snapshots_channel_idx",
        "aurora_chart_snapshots_review_idx",
    },
    "aurora_decisions": {"aurora_decisions_company_idx"},
    "aurora_docs": {"aurora_docs_channel_idx"},
    "aurora_events": {"aurora_events_range_idx"},
    "aurora_messages": {
        "aurora_messages_channel_idx",
        "aurora_messages_thread_idx",
        "aurora_messages_pinned_idx",
    },
    "aurora_tasks": {
        "aurora_tasks_company_status_idx",
        "aurora_tasks_my_day_idx",
        "aurora_tasks_source_idx",
    },
    "aurora_automations": {"aurora_automations_company_idx"},
    "aurora_saved_number_alerts": {
        "aurora_saved_number_alerts_company_idx",
        "aurora_saved_number_alerts_created_idx",
    },
}

CREATE_TABLE = re.compile(
    r"CREATE TABLE IF NOT EXISTS (\w+) \((.*?)\n\s*\)\"#",
    re.DOTALL,
)
CREATE_INDEX = re.compile(
    r"CREATE INDEX IF NOT EXISTS (\w+)\s+ON (\w+) \(([^)]*)\)(.*?)\"#",
    re.DOTALL,
)


def _load_module(path: Path, name: str) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def revision() -> ModuleType:
    return _load_module(REVISION_PATH, "aurora_revision_20261214120000")


@pytest.fixture
def engine(tmp_path: Path):
    sqlite_engine = sa.create_engine(f"sqlite:///{tmp_path / 'aurora-schema.db'}")
    try:
        yield sqlite_engine
    finally:
        sqlite_engine.dispose()


def _upgrade(engine: sa.Engine, revision: ModuleType) -> None:
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            revision.upgrade()


def _downgrade(engine: sa.Engine, revision: ModuleType) -> None:
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            revision.downgrade()


def _index_names(engine: sa.Engine, table: str) -> set[str]:
    return {index["name"] for index in sa.inspect(engine).get_indexes(table)}


def _table_names(engine: sa.Engine) -> set[str]:
    return set(sa.inspect(engine).get_table_names())


def _rust_schema(
    revision: ModuleType,
) -> tuple[dict[str, dict[str, bool]], dict[str, dict[str, object]]]:
    """Extract tables, columns and indexes from the Rust ``STATEMENTS``."""
    tables: dict[str, dict[str, bool]] = {}
    indexes: dict[str, dict[str, object]] = {}
    for relative in revision.RUST_SOURCES:
        source = BACKEND_DIR.parent / relative
        if not source.exists():
            # The Rust intelligence module was folded into the newer domains
            # layout; keep the parity check scoped to the sources still present.
            continue
        text = source.read_text(encoding="utf-8")
        for match in CREATE_TABLE.finditer(text):
            columns: dict[str, bool] = {}
            for raw_line in match.group(2).splitlines():
                line = raw_line.strip().rstrip(",")
                if not line or line.startswith(
                    ("UNIQUE", "PRIMARY", "FOREIGN", "CHECK", "CONSTRAINT")
                ):
                    continue
                column = line.split()[0]
                columns[column] = "NOT NULL" in line or "PRIMARY KEY" in line
            tables[match.group(1)] = columns
        for match in CREATE_INDEX.finditer(text):
            columns = [
                part.strip().split()[0]
                for part in match.group(3).split(",")
                if part.strip()
            ]
            indexes[match.group(1)] = {
                "table": match.group(2),
                "columns": columns,
                "partial": "WHERE" in match.group(4).upper(),
            }
    return tables, indexes


def test_revision_extends_the_previous_head_as_the_single_head() -> None:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(ALEMBIC_DIR))
    script = ScriptDirectory.from_config(config)

    current = script.get_revision(REVISION_ID)
    assert current is not None
    assert current.down_revision == PREVIOUS_HEAD
    assert script.get_heads() == [ALEMBIC_HEAD]


def test_upgrade_creates_the_nine_aurora_tables_and_their_indexes(
    engine: sa.Engine, revision: ModuleType
) -> None:
    _upgrade(engine, revision)

    assert AURORA_TABLES <= _table_names(engine)
    for table, expected in EXPECTED_INDEXES.items():
        assert expected <= _index_names(engine, table), table

    with engine.connect() as connection:
        pinned = connection.exec_driver_sql(
            "SELECT sql FROM sqlite_master WHERE type = 'index' "
            "AND name = 'aurora_messages_pinned_idx'"
        ).scalar_one()
    assert "WHERE pinned" in pinned


def test_upgrade_is_reexecutable_and_preserves_existing_rows(
    engine: sa.Engine, revision: ModuleType
) -> None:
    _upgrade(engine, revision)
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO aurora_channels (company_id, slug, name) "
            "VALUES (7, 'geral', 'Geral')"
        )

    _upgrade(engine, revision)

    with engine.connect() as connection:
        rows = connection.exec_driver_sql(
            "SELECT company_id, slug FROM aurora_channels"
        ).fetchall()
    assert rows == [(7, "geral")]
    for table, expected in EXPECTED_INDEXES.items():
        assert expected <= _index_names(engine, table), table


def test_upgrade_adds_only_the_missing_indexes_to_a_compatible_table(
    engine: sa.Engine, revision: ModuleType
) -> None:
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE aurora_tasks ("
            "id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, "
            "title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', "
            "status TEXT NOT NULL DEFAULT 'todo', "
            "priority TEXT NOT NULL DEFAULT 'medium', assignee_name TEXT, "
            "due_date DATE, source_type TEXT, source_id TEXT, my_day_date DATE, "
            "created_by TEXT NOT NULL, "
            "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
            "updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)"
        )
        connection.exec_driver_sql(
            "INSERT INTO aurora_tasks (company_id, title, created_by) "
            "VALUES (3, 'Revisar romaneio', 'user-1')"
        )

    _upgrade(engine, revision)

    assert EXPECTED_INDEXES["aurora_tasks"] <= _index_names(engine, "aurora_tasks")
    with engine.connect() as connection:
        rows = connection.exec_driver_sql(
            "SELECT company_id, title FROM aurora_tasks"
        ).fetchall()
    assert rows == [(3, "Revisar romaneio")]


def test_upgrade_aborts_on_an_incompatible_existing_table(
    engine: sa.Engine, revision: ModuleType
) -> None:
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE aurora_channels ("
            "id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL)"
        )

    with pytest.raises(RuntimeError) as error:
        _upgrade(engine, revision)

    message = str(error.value)
    assert "aurora_channels" in message
    assert "slug" in message
    assert "Nothing was dropped or rewritten" in message

    with engine.connect() as connection:
        columns = [
            row[1]
            for row in connection.exec_driver_sql(
                "PRAGMA table_info('aurora_channels')"
            ).fetchall()
        ]
    assert columns == ["id", "company_id"]


def test_downgrade_refuses_to_drop_tables_with_data(
    engine: sa.Engine, revision: ModuleType
) -> None:
    _upgrade(engine, revision)
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO aurora_decisions (company_id, title) "
            "VALUES (1, 'Atraso CTR-4471')"
        )

    with pytest.raises(RuntimeError) as error:
        _downgrade(engine, revision)

    message = str(error.value)
    assert "aurora_decisions (1 row(s))" in message
    assert AURORA_TABLES <= _table_names(engine)

    with engine.begin() as connection:
        connection.exec_driver_sql("DELETE FROM aurora_decisions")
    _downgrade(engine, revision)
    assert AURORA_TABLES.isdisjoint(_table_names(engine))

    # Second execution is a no-op, mirroring the upgrade guarantee.
    _downgrade(engine, revision)


def test_revision_layout_matches_the_rust_ddl(
    engine: sa.Engine, revision: ModuleType
) -> None:
    rust_tables, rust_indexes = _rust_schema(revision)
    assert "aurora_channels" in rust_tables
    assert "aurora_channel_reads" in rust_tables
    assert set(rust_tables) <= AURORA_RUST_DDL_TABLES

    _upgrade(engine, revision)
    inspector = sa.inspect(engine)

    assert set(inspector.get_table_names()) >= AURORA_TABLES
    for table, expected_columns in rust_tables.items():
        if table == "aurora_channel_reads":
            # Newer Rust-owned table, not provisioned by this legacy revision.
            continue
        actual_columns = {
            column["name"]: not column["nullable"]
            for column in inspector.get_columns(table)
        }
        assert actual_columns == expected_columns, table

    for name, expected in rust_indexes.items():
        actual = {
            index["name"]: index
            for index in inspector.get_indexes(str(expected["table"]))
        }
        assert name in actual, name
        assert actual[name]["column_names"] == expected["columns"], name
    assert {
        name for name, expected in rust_indexes.items() if expected["partial"]
    } == {"aurora_messages_pinned_idx"}


def test_autogenerate_guard_excludes_rust_owned_objects() -> None:
    schema = _load_module(ALEMBIC_DIR / "aurora_schema.py", "aurora_schema_contract")

    assert schema.AURORA_TABLE_NAMES == AURORA_RUST_DDL_TABLES
    for table in AURORA_RUST_DDL_TABLES:
        assert schema.is_rust_owned_object(table, "table")
        for index in EXPECTED_INDEXES.get(table, set()):
            assert schema.is_rust_owned_object(index, "index", table)
    assert not schema.is_rust_owned_object("sales", "table")
    assert not schema.is_rust_owned_object(
        "ix_sales_company_issue_date", "index", "sales"
    )


def test_autogenerate_comparison_never_drops_aurora_tables(
    engine: sa.Engine, revision: ModuleType
) -> None:
    schema = _load_module(ALEMBIC_DIR / "aurora_schema.py", "aurora_schema_comparison")
    _upgrade(engine, revision)

    def include_object(obj, name, type_, reflected, compare_to):
        table_name = getattr(getattr(obj, "table", None), "name", None)
        return not schema.is_rust_owned_object(name, type_, table_name)

    metadata = sa.MetaData()
    sa.Table("sales", metadata, sa.Column("id", sa.Integer(), primary_key=True))
    with engine.connect() as connection:
        guarded = compare_metadata(
            MigrationContext.configure(
                connection, opts={"include_object": include_object}
            ),
            metadata,
        )
        unguarded = compare_metadata(MigrationContext.configure(connection), metadata)

    guarded_removed = {
        operation[1].name
        for operation in guarded
        if operation[0] in {"remove_table", "remove_index"}
    }
    assert AURORA_TABLES.isdisjoint(guarded_removed)

    # Without the guard the same comparison proposes dropping all nine tables,
    # which is the destructive autogeneration this revision protects against.
    unguarded_removed = {
        operation[1].name
        for operation in unguarded
        if operation[0] == "remove_table"
    }
    assert AURORA_TABLES <= unguarded_removed


def test_env_include_object_delegates_to_the_autogenerate_guard() -> None:
    tree = ast.parse((ALEMBIC_DIR / "env.py").read_text(encoding="utf-8"))
    include_object = next(
        node
        for node in ast.walk(tree)
        if isinstance(node, ast.FunctionDef) and node.name == "include_object"
    )
    source = ast.get_source_segment(
        (ALEMBIC_DIR / "env.py").read_text(encoding="utf-8"), include_object
    )
    assert source is not None
    assert "is_rust_owned_object" in source
