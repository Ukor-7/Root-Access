
from dataclasses import FrozenInstanceError

import pytest

from backend.app.services.audit import AuditLogger


def test_record_event():
    logger = AuditLogger()

    event = logger.record(
        event_type="approval_created",
        action="modify_data",
        status="pending",
    )

    assert event.event_type == "approval_created"
    assert event.action == "modify_data"
    assert event.status == "pending"


def test_event_has_utc_timestamp():
    logger = AuditLogger()

    event = logger.record(
        event_type="action_denied",
        action="execute_command",
    )

    assert event.timestamp.tzinfo is not None
    assert event.timestamp.utcoffset().total_seconds() == 0


def test_events_are_immutable():
    logger = AuditLogger()

    event = logger.record(
        event_type="approval_created",
        action="modify_data",
    )

    with pytest.raises(FrozenInstanceError):
        event.action = "delete_data"


def test_get_events_returns_read_only_collection():
    logger = AuditLogger()

    logger.record("approval_created", "modify_data")

    events = logger.get_events()

    assert isinstance(events, tuple)
    assert len(events) == 1


def test_event_count():
    logger = AuditLogger()

    logger.record("approval_created", "modify_data")
    logger.record("approval_rejected", "modify_data")

    assert logger.count() == 2


def test_empty_event_type_is_rejected():
    logger = AuditLogger()

    with pytest.raises(ValueError):
        logger.record("", "modify_data")


def test_empty_action_is_rejected():
    logger = AuditLogger()

    with pytest.raises(ValueError):
        logger.record("approval_created", "")
