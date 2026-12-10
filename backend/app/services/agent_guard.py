
from dataclasses import dataclass, field

from backend.app.core.permissions import (
    PermissionLevel,
    check_permission,
)
from backend.app.core.input_security import analyze_input


@dataclass
class GuardResult:
    allowed: bool
    requires_approval: bool
    action: str
    message: str
    suspicious_input: bool = False
    matched_patterns: list[str] = field(default_factory=list)


def validate_agent_action(
    action: str,
    user_input: str | None = None
) -> GuardResult:
    """
    Valida una acción y analiza su entrada.
    No ejecuta herramientas ni acciones reales.
    """

    permission = check_permission(action)

    # Las acciones prohibidas nunca se autorizan.
    if permission == PermissionLevel.DENIED:
        return GuardResult(
            allowed=False,
            requires_approval=False,
            action=action,
            message="Acción denegada por la política de seguridad."
        )

    # Analizar el contenido recibido, si existe.
    analysis = analyze_input(user_input) if user_input is not None else None

    if analysis and analysis.suspicious:
        return GuardResult(
            allowed=False,
            requires_approval=True,
            action=action,
            message="Entrada sospechosa. Se requiere revisión humana.",
            suspicious_input=True,
            matched_patterns=analysis.matched_patterns
        )

    if permission == PermissionLevel.APPROVAL_REQUIRED:
        return GuardResult(
            allowed=False,
            requires_approval=True,
            action=action,
            message="Se requiere aprobación humana."
        )

    return GuardResult(
        allowed=True,
        requires_approval=False,
        action=action,
        message="Acción autorizada."
    )
