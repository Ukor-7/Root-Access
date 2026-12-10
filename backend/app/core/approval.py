
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum
from uuid import uuid4

from backend.app.services.audit import AuditLogger


class ApprovalStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPIRED = "expired"


@dataclass
class ApprovalRequest:
    request_id: str
    action: str
    description: str
    status: ApprovalStatus
    created_at: datetime
    expires_at: datetime
    decision_at: datetime | None = None
    decision_reason: str | None = None


class ApprovalManager:
    def __init__(
        self,
        expiration_minutes: int = 10,
        audit_logger: AuditLogger | None = None,
    ):
        if expiration_minutes <= 0:
            raise ValueError("La expiración debe ser mayor que cero.")

        self.expiration_minutes = expiration_minutes
        self._requests: dict[str, ApprovalRequest] = {}
        self.audit_logger = audit_logger or AuditLogger()

    def create_request(
        self,
        action: str,
        description: str
    ) -> ApprovalRequest:

        if not isinstance(action, str) or not action.strip():
            raise ValueError("La acción es obligatoria.")

        if not isinstance(description, str) or not description.strip():
            raise ValueError("La descripción es obligatoria.")

        now = datetime.now(timezone.utc)

        request = ApprovalRequest(
            request_id=str(uuid4()),
            action=action.strip(),
            description=description.strip(),
            status=ApprovalStatus.PENDING,
            created_at=now,
            expires_at=now + timedelta(
                minutes=self.expiration_minutes
            ),
        )

        self._requests[request.request_id] = request

        self.audit_logger.record(
            event_type="approval_created",
            action=request.action,
            request_id=request.request_id,
            status=request.status.value,
        )

        return request

    def get_request(self, request_id: str) -> ApprovalRequest | None:
        request = self._requests.get(request_id)

        if request is None:
            return None

        self._expire_if_needed(request)
        return request

    def approve(
        self,
        request_id: str,
        reason: str
    ) -> ApprovalRequest | None:
        return self._decide(
            request_id,
            ApprovalStatus.APPROVED,
            reason
        )

    def reject(
        self,
        request_id: str,
        reason: str
    ) -> ApprovalRequest | None:
        return self._decide(
            request_id,
            ApprovalStatus.REJECTED,
            reason
        )

    def _decide(
        self,
        request_id: str,
        status: ApprovalStatus,
        reason: str
    ) -> ApprovalRequest | None:

        if not isinstance(reason, str) or not reason.strip():
            raise ValueError("El motivo de la decisión es obligatorio.")

        request = self._requests.get(request_id)

        if request is None:
            return None

        self._expire_if_needed(request)

        if request.status != ApprovalStatus.PENDING:
            return None

        request.status = status
        request.decision_at = datetime.now(timezone.utc)
        request.decision_reason = reason.strip()

        self.audit_logger.record(
            event_type=f"approval_{status.value}",
            action=request.action,
            request_id=request.request_id,
            status=request.status.value,
            reason=request.decision_reason,
        )

        return request

    def _expire_if_needed(self, request: ApprovalRequest) -> None:
        now = datetime.now(timezone.utc)

        if (
            request.status == ApprovalStatus.PENDING
            and now >= request.expires_at
        ):
            request.status = ApprovalStatus.EXPIRED
            request.decision_at = now
            request.decision_reason = "Solicitud caducada."

            self.audit_logger.record(
                event_type="approval_expired",
                action=request.action,
                request_id=request.request_id,
                status=request.status.value,
                reason=request.decision_reason,
            )
