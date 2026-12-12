
from fastapi import APIRouter, UploadFile, File, HTTPException

from backend.app.services.agricultural_image_service import (
    save_agricultural_image,
    save_agricultural_geotiff_stream,
    MAX_IMAGE_SIZE,
)


router = APIRouter(
    prefix="/api/agricultural",
    tags=["Agricultural 3D"],
)


@router.post("/images/upload")
async def upload_agricultural_image(file: UploadFile = File(...)):
    try:
        # Lectura acotada: nunca se carga en memoria mas del limite + 1 byte.
        image_bytes = await file.read(MAX_IMAGE_SIZE + 1)
        result = save_agricultural_image(image_bytes)

        return {
            "success": True,
            "message": "Imagen agrícola cargada correctamente.",
            **result,
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    finally:
        await file.close()


@router.post("/geotiff/upload")
def upload_agricultural_geotiff(file: UploadFile = File(...)):
    try:
        result = save_agricultural_geotiff_stream(file)

        return {
            "success": True,
            "message": "GeoTIFF agrícola cargado correctamente.",
            **result,
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    finally:
        file.file.close()
