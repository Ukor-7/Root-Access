
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from backend.app.schemas.geometry import (
    GeometryRequest,
    GeometryResponse,
)
from fastapi import Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db


from backend.app.services.geometry_engine import calculate_geometry
from backend.app.schemas.materials import MaterialRequest

from backend.app.services.material_calculator import (
    calculate_fence_materials,
)

from backend.app.core.database import Base, engine
from backend.app.models.material import Material
from backend.app.api.material_catalog import router as material_catalog_router
from backend.app.schemas.quotation import FenceQuoteRequest
from backend.app.services.quotation_service import generate_fence_quote

# Conexion con agricola #
from fastapi.staticfiles import StaticFiles
from backend.app.api.agricultural import router as agricultural_router
from backend.app.services.agricultural_image_service import UPLOAD_DIR

#Guardar Imagen#
from backend.app.models.agricultural_parcel import AgriculturalParcel

from backend.app.api.agricultural_parcels import router as agricultural_parcels_router

from backend.app.ai.registry import initialize_providers
from backend.app.api.ai import router as ai_router
from backend.app.api.project_export import router as project_export_router
from backend.app.api.vision import router as vision_router
from backend.app.api.scene import router as scene_router

app = FastAPI(
    title="ROOT ACCESS API",
    description="Plataforma base para nuestro proyecto Deskathon",
    version="1.0.0"
    
)
initialize_providers()

app.include_router(agricultural_parcels_router)
app.include_router(ai_router)
app.include_router(vision_router)
app.include_router(scene_router)
app.include_router(project_export_router)

Base.metadata.create_all(bind=engine)

#Agricoltor#
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads/agricultural",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="agricultural_uploads",
)

app.include_router(agricultural_router)
app.include_router(material_catalog_router)
# Crear las tablas que todavía no existan
Base.metadata.create_all(bind=engine)


# Limite global del cuerpo de la solicitud (la carga de GeoTIFF se procesa
# por partes con su propio limite).
MAX_REQUEST_BYTES = 30 * 1024 * 1024
STREAMED_UPLOADS = {"/api/agricultural/geotiff/upload"}


@app.middleware("http")
async def limit_request_size(request, call_next):
    length = request.headers.get("content-length")
    if (
        request.url.path not in STREAMED_UPLOADS
        and length
        and length.isdigit()
        and int(length) > MAX_REQUEST_BYTES
    ):
        return JSONResponse(
            status_code=413,
            content={"detail": "La solicitud supera el tamano permitido."},
        )
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def inicio():
    return {
        "equipo": "ROOT ACCESS",
        "estado": "Operativo",
        "mensaje": "Forjados por el conocimiento."
    }

@app.get("/health")
def health():
    return {"status": "online"}

@app.post(
    "/api/geometry/calculate",
    response_model=GeometryResponse,
    tags=["Geometry"],
)
def calculate_project_geometry(
    geometry: GeometryRequest,
):
    """
    Recibe las dimensiones de un terreno
    y devuelve su área y perímetro.
    """

    return calculate_geometry(geometry)

@app.post("/api/materials/calculate", tags=["Materials"])
def calculate_project_materials(request: MaterialRequest):
    """
    Calcula las cantidades estimadas de materiales
    para un cercado perimetral.
    """

    return calculate_fence_materials(
        length=request.length,
        width=request.width,
        fence_height=request.fence_height,
        post_spacing=request.post_spacing,
        material_type=request.material_type,
    )

@app.post("/api/quotations/fence", tags=["Quotations"])
def create_fence_quotation(
    request: FenceQuoteRequest,
    db: Session = Depends(get_db),
):
    try:
        return generate_fence_quote(
            db=db,
            request=request,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    