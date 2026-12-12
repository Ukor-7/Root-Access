from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from pydantic import BaseModel, Field

from backend.app.schemas.lotification import (
    LotificationRequest,
)

from backend.app.services.lotification_engine import (
    generate_lotification,
)

from backend.app.services.project_pdf import (
    generate_lotification_pdf,
    generate_project_pdf,
)
from backend.app.services.material_engine import moon_material_engine


router = APIRouter(
    prefix="/api/projects",
    tags=["Project Export"],
)


class LotificationExportRequest(BaseModel):

    description: str = Field(
        min_length=5,
        max_length=12000,
    )

    parameters: LotificationRequest


@router.post("/export/lotification/pdf")
def export_lotification_pdf(
    request: LotificationExportRequest,
):

    data = generate_lotification(
        request.parameters
    )

    pdf = generate_lotification_pdf(
        description=request.description,
        data=data,
    )

    return StreamingResponse(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition":
                'attachment; filename="MoonRoot-Residencial.pdf"'
        },
    )

@router.post("/lotification/recalculate")
def recalculate_lotification(
    parameters: LotificationRequest,
):

    data = generate_lotification(parameters)

    return {
        "success": True,
        "parameters": parameters.model_dump(),
        "data": data,
    }


# ---------------------------------------------------------------------------
# Moon Root Studio: recalculo determinista y exportacion conceptual.
# ---------------------------------------------------------------------------

class StudioProjectRequest(BaseModel):

    description: str = Field(default="", max_length=12000)
    project: dict


@router.post("/materials")
def recalculate_materials(request: StudioProjectRequest):
    """Recalcula materiales tras una edicion, sin solicitudes de IA."""
    project = {
        key: request.project.get(key)
        for key in ("scene", "lotification", "fence")
    }

    try:
        return moon_material_engine.build(project, request.description)
    except (TypeError, ValueError, KeyError, AttributeError):
        raise HTTPException(
            status_code=422,
            detail="No fue posible recalcular materiales con los datos enviados.",
        )


@router.post("/export/pdf")
def export_project_pdf(request: StudioProjectRequest):
    project = dict(request.project)
    project["description"] = request.description or project.get(
        "description", ""
    )

    try:
        pdf = generate_project_pdf(project)
    except Exception as error:
        raise HTTPException(
            status_code=422,
            detail="No fue posible generar el PDF con los datos actuales.",
        ) from error

    return StreamingResponse(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition":
                'attachment; filename="MoonRoot-Proyecto.pdf"'
        },
    )
