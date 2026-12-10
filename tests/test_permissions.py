
from backend.app.core.permissions import (
    PermissionLevel,
    check_permission,
)


def test_public_data_is_allowed():
    assert check_permission("read_public_data") == PermissionLevel.ALLOWED


def test_private_data_requires_approval():
    assert check_permission("read_private_data") == PermissionLevel.APPROVAL_REQUIRED


def test_command_execution_is_denied():
    assert check_permission("execute_command") == PermissionLevel.DENIED


def test_unknown_action_is_denied():
    assert check_permission("unknown_action") == PermissionLevel.DENIED
