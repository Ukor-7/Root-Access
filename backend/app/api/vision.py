import logging
import os
import time

from fastapi import (
    APIRouter,
    File,
    Form,
    Request,
    UploadFile,
    HTTPException,
)

from backend.app.services.vision_service import (
    moon_vision,
    MAX_IMAGE_BYTES,
)

router = APIRouter(
    prefix="/api/vision",
    tags=["Moon Vision"],
)

logger = logging.getLogger(__name__)


@router.post("/analyze")
async def analyze_image(
    http_request: Request,
    image: UploadFile = File(...),
    message: str = Form(default=""),
):

    # Con Codex activo se usa la sesion local del desarrollador: solo localhost.
    if os.getenv("AI_PROVIDER", "ollama") == "codex":
        host = http_request.client.host if http_request.client else None
        if host not in {"127.0.0.1", "::1", "localhost"}:
            await image.close()
            raise HTTPException(
                status_code=403,
                detail="El proveedor de demostracion solo acepta localhost.",
            )

    started = time.perf_counter()

    try:

        if len(message) > 12000:

            raise HTTPException(
                status_code=400,
                detail="La solicitud es demasiado larga.",
            )

        image_bytes = await image.read(
            MAX_IMAGE_BYTES + 1
        )

        if len(image_bytes) > MAX_IMAGE_BYTES:

            raise HTTPException(
                status_code=413,
                detail="La imagen supera los 10 MB.",
            )

        analysis = await moon_vision.analyze(
            image_bytes=image_bytes,
            message=message.strip(),
        )

        return {
            "success": True,
            "service": "moon_vision",
            "provider": moon_vision.provider,
            "model": moon_vision.model,
            "analysis": analysis,
            "processing_seconds": round(
                time.perf_counter() - started,
                2,
            ),
        }

    except HTTPException:
        raise

    except ValueError:

        raise HTTPException(
            status_code=400,
            detail="La imagen o el resultado del analisis no es valido.",
        )

    except Exception:

        logger.exception(
            "Error durante el analisis de Moon Vision"
        )

        raise HTTPException(
            status_code=502,
            detail="No fue posible completar el analisis visual.",
        )

    finally:

        await image.close()