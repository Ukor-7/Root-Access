
from enum import Enum


class PermissionLevel(str, Enum):
    DENIED = "denied"
    APPROVAL_REQUIRED = "approval_required"
    ALLOWED = "allowed"


# Acciones que el agente puede solicitar.
# Ninguna acción se ejecuta desde este módulo.
ACTION_POLICIES = {
    "read_public_data": PermissionLevel.ALLOWED,
    "analyze_text": PermissionLevel.ALLOWED,
    "read_private_data": PermissionLevel.APPROVAL_REQUIRED,
    "modify_data": PermissionLevel.APPROVAL_REQUIRED,
    "execute_command": PermissionLevel.DENIED,
    "delete_data": PermissionLevel.DENIED,
}


def check_permission(action: str) -> PermissionLevel:
    """
    Consulta la política de autorización de una acción.
    No ejecuta herramientas ni modifica información.
    """
    return ACTION_POLICIES.get(action, PermissionLevel.DENIED)
