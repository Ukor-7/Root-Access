
from dataclasses import dataclass
from datetime import datetime, timezone


@dataclass(frozen=True)
class AuditEvent:
    event_type: str
    action: str
    timestamp: datetime
    request_id: str | None = None
    status: str | None = None
    reason: str | None = None


class AuditLogger:
    def __init__(self):
        self._events: list[AuditEvent] = []

    def record(
        self,
        event_type: str,
        action: str,
        request_id: str | None = None,
        status: str | None = None,
        reason: str | None = None,
    ) -> AuditEvent:

        if not isinstance(event_type, str) or not event_type.strip():
            raise ValueError("El tipo de evento es obligatorio.")

        if not isinstance(action, str) or not action.strip():
            raise ValueError("La acción es obligatoria.")

        event = AuditEvent(
            event_type=event_type.strip(),
            action=action.strip(),
            timestamp=datetime.now(timezone.utc),
            request_id=request_id,
            status=status,
            reason=reason,
        )

        self._events.append(event)
        return event

    def get_events(self) -> tuple[AuditEvent, ...]:
        return tuple(self._events)

    def count(self) -> int:
        return len(self._events)
