
from datetime import datetime, timedelta, timezone
from datetime import datetime, timedelta, timezone
from backend.app.core.approval import ApprovalManager
import pytest

from backend.app.core.approval import (
    ApprovalManager,
    ApprovalStatus,
)


def test_create_approval_request():
    manager = ApprovalManager()
    request = manager.create_request("modify_data", "Modificar registro")

    assert request.status == ApprovalStatus.PENDING
    assert request.request_id
    assert request.expires_at > request.created_at


def test_approve_request():
    manager = ApprovalManager()
    request = manager.create_request("modify_data", "Modificar registro")

    result = manager.approve(request.request_id, "Autorizado")

    assert result.status == ApprovalStatus.APPROVED
    assert result.decision_reason == "Autorizado"


def test_reject_request():
    manager = ApprovalManager()
    request = manager.create_request("modify_data", "Modificar registro")

    result = manager.reject(request.request_id, "No autorizado")

    assert result.status == ApprovalStatus.REJECTED


def test_request_cannot_be_decided_twice():
    manager = ApprovalManager()
    request = manager.create_request("modify_data", "Modificar registro")

    manager.approve(request.request_id, "Autorizado")

    result = manager.reject(request.request_id, "Segundo intento")

    assert result is None


def test_expired_request_cannot_be_approved():
    manager = ApprovalManager(expiration_minutes=10)
    request = manager.create_request("modify_data", "Modificar registro")

    request.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)

    result = manager.approve(request.request_id, "Autorizado")

    assert result is None
    assert request.status == ApprovalStatus.EXPIRED


def test_unknown_request():
    manager = ApprovalManager()

    result = manager.approve("invalid-id", "Autorizado")

    assert result is None


def test_empty_reason_is_rejected():
    manager = ApprovalManager()
    request = manager.create_request("modify_data", "Modificar registro")

    with pytest.raises(ValueError):
        manager.approve(request.request_id, "")


def test_empty_action_is_rejected():
    manager = ApprovalManager()

    with pytest.raises(ValueError):
        manager.create_request("", "Modificar registro")


def test_creation_is_audited():
    manager = ApprovalManager()

    request = manager.create_request(
        action="modify_data",
        description="Modificar un registro"
    )

    events = manager.audit_logger.get_events()

    assert len(events) == 1
    assert events[0].event_type == "approval_created"
    assert events[0].request_id == request.request_id


def test_approval_is_audited():
    manager = ApprovalManager()

    request = manager.create_request(
        action="modify_data",
        description="Modificar un registro"
    )

    manager.approve(request.request_id, "Autorizado")

    events = manager.audit_logger.get_events()

    assert len(events) == 2
    assert events[1].event_type == "approval_approved"
    assert events[1].status == "approved"


def test_rejection_is_audited():
    manager = ApprovalManager()

    request = manager.create_request(
        action="modify_data",
        description="Modificar un registro"
    )

    manager.reject(request.request_id, "No autorizado")

    events = manager.audit_logger.get_events()

    assert len(events) == 2
    assert events[1].event_type == "approval_rejected"
    assert events[1].status == "rejected"


def test_expiration_is_audited():
    manager = ApprovalManager(expiration_minutes=1)

    request = manager.create_request(
        action="modify_data",
        description="Modificar un registro"
    )

    # Simula que la solicitud ya superó su vencimiento.
    request.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)

    manager.get_request(request.request_id)

    events = manager.audit_logger.get_events()

    assert len(events) == 2
    assert events[1].event_type == "approval_expired"
    assert events[1].status == "expired"

