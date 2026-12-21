"""Ownership notes and autogenerate guards for the Rust-owned Aurora tables.

The Rust backend creates these tables defensively on every boot:

* ``aurora_channels``, ``aurora_messages``, ``aurora_channel_reads``,
  ``aurora_docs``, ``aurora_tasks``, ``aurora_events`` and
  ``aurora_chart_snapshots`` come from
  ``backend-rust/src/domains/aurora_collab/schema.rs``.
* ``aurora_decisions``, ``aurora_automations`` and
  ``aurora_saved_number_alerts`` come from
  ``backend-rust/src/domains/aurora_intelligence.rs``.

Revision ``20261214120000`` is the canonical, versioned definition of the
original schema (``aurora_channel_reads`` is also Rust-owned and guarded here).
The tables stay out of ``SQLModel.metadata`` on purpose: the Rust services own
the runtime DDL and the Python API does not query them. Because of that,
Alembic autogenerate would treat them as stale leftovers and propose
``DROP TABLE`` for all of them. ``alembic/env.py`` delegates to
:func:`is_rust_owned_object` so autogenerate never emits that destructive
change.
"""

from __future__ import annotations

from typing import Final

#: Tables owned by the Rust backend and provisioned by revision 20261214120000.
AURORA_TABLE_NAMES: Final[frozenset[str]] = frozenset(
    {
        "aurora_automations",
        "aurora_channel_reads",
        "aurora_channels",
        "aurora_chart_snapshots",
        "aurora_decisions",
        "aurora_docs",
        "aurora_events",
        "aurora_messages",
        "aurora_saved_number_alerts",
        "aurora_tasks",
    }
)


def is_rust_owned_object(name: str, type_: str, table_name: str | None = None) -> bool:
    """Return True when autogenerate must ignore a Rust-owned Aurora object.

    ``name``/``type_`` follow the Alembic ``include_object`` signature.
    ``table_name`` is the owning table for index and constraint objects.
    """
    if type_ == "table":
        return name in AURORA_TABLE_NAMES
    if type_ == "index":
        return table_name in AURORA_TABLE_NAMES or name.startswith("aurora_")
    return False
