"""Tests for purchase import operation dispatch fields persistence and schemas."""

import pytest
from app.modules.purchase.schemas import (
    ImportOperationBase,
    ImportOperationUpdate,
    ImportOperationResponse,
)
from app.modules.purchase.router_operation import _operation_audit_snapshot
from app.modules.purchase.models import ImportOperation


def test_import_operation_schemas_dispatch_fields() -> None:
    # 1. Verify ImportOperationBase includes dispatch fields
    base_data = {
        "name": "Operação Teste",
        "dispatch_company": "Allog Logistics",
        "dispatch_assessor": "Ricardo",
        "dispatch_port": "Porto de Itajaí",
        "dispatch_destination": "CD Matriz",
        "container_type": "40_hc",
    }
    op_base = ImportOperationBase(**base_data)
    assert op_base.dispatch_company == "Allog Logistics"
    assert op_base.dispatch_assessor == "Ricardo"
    assert op_base.dispatch_port == "Porto de Itajaí"
    assert op_base.dispatch_destination == "CD Matriz"
    assert op_base.container_type == "40_hc"

    # 2. Verify ImportOperationUpdate parses dispatch fields and allows None
    update_data = {
        "dispatch_company": "GNH",
        "dispatch_destination": None,
    }
    op_update = ImportOperationUpdate(**update_data)
    update_dict = op_update.dict(exclude_unset=True)
    assert update_dict["dispatch_company"] == "GNH"
    assert update_dict["dispatch_destination"] is None
    assert "dispatch_assessor" not in update_dict

    # 3. Verify ImportOperationResponse includes dispatch fields
    response_data = {
        "id": 10,
        "name": "Op 10",
        "dispatch_company": "DHL",
        "dispatch_assessor": "Mariana",
        "dispatch_port": "Santos",
        "dispatch_destination": "CD Sul",
        "created_at": "2026-09-08T10:00:00",
        "updated_at": "2026-09-08T12:00:00",
    }
    op_resp = ImportOperationResponse(**response_data)
    assert op_resp.dispatch_company == "DHL"
    assert op_resp.dispatch_assessor == "Mariana"
    assert op_resp.dispatch_port == "Santos"
    assert op_resp.dispatch_destination == "CD Sul"


def test_operation_audit_snapshot_includes_dispatch() -> None:
    op = ImportOperation(
        id=1,
        company_id=1,
        name="Op Teste",
        dispatch_company="Allog",
        dispatch_assessor="Mariana",
        dispatch_port="Navegantes",
        dispatch_destination="CD Joinville",
    )
    snapshot = _operation_audit_snapshot(op)
    assert snapshot["dispatch_company"] == "Allog"
    assert snapshot["dispatch_assessor"] == "Mariana"
    assert snapshot["dispatch_port"] == "Navegantes"
    assert snapshot["dispatch_destination"] == "CD Joinville"
