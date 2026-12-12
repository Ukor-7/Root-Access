
import json
import logging
from pathlib import Path

import rasterio
from PIL import Image

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.models.agricultural_parcel import AgriculturalParcel
from backend.app.schemas.agricultural import (
    AgriculturalParcelCreate,
    AgriculturalParcelResponse,
    AgriculturalParcelUpdate,
)
from backend.app.services.agricultural_image_service import UPLOAD_DIR
from backend.app.services.geospatial_engine import (
    calculate_georeferenced_parcel_area,
)


router = APIRouter(
    prefix="/api/agricultural/parcels",
    tags=["Agricultural Parcels"],
)


def calculate_polygon_area(points):
    area = 0

    for index, point in enumerate(points):
        next_point = points[(index + 1) % len(points)]
        area += (
            point.x * next_point.y
            - next_point.x * point.y
        )

    return round(abs(area) / 2)


def orientation(a, b, c, epsilon=1e-9):
    value = (
        (b.x - a.x) * (c.y - a.y)
        - (b.y - a.y) * (c.x - a.x)
    )

    if abs(value) <= epsilon:
        return 0

    return 1 if value > 0 else -1


def point_on_segment(a, b, p, epsilon=1e-9):
    return (
        min(a.x, b.x) - epsilon <= p.x <= max(a.x, b.x) + epsilon
        and min(a.y, b.y) - epsilon <= p.y <= max(a.y, b.y) + epsilon
    )


def segments_intersect(a, b, c, d):
    o1 = orientation(a, b, c)
    o2 = orientation(a, b, d)
    o3 = orientation(c, d, a)
    o4 = orientation(c, d, b)

    if o1 != o2 and o3 != o4:
        return True

    if o1 == 0 and point_on_segment(a, b, c):
        return True
    if o2 == 0 and point_on_segment(a, b, d):
        return True
    if o3 == 0 and point_on_segment(c, d, a):
        return True
    if o4 == 0 and point_on_segment(c, d, b):
        return True

    return False


def validate_polygon(points):
    if len(points) < 3:
        raise HTTPException(
            status_code=400,
            detail="La parcela necesita al menos tres vértices."
        )

    epsilon = 1e-6

    for i in range(len(points)):
        for j in range(i + 1, len(points)):
            dx = points[i].x - points[j].x
            dy = points[i].y - points[j].y

            if dx * dx + dy * dy <= epsilon * epsilon:
                raise HTTPException(
                    status_code=400,
                    detail="La delimitación contiene vértices duplicados o demasiado cercanos."
                )

    count = len(points)

    for i in range(count):
        a = points[i]
        b = points[(i + 1) % count]

        for j in range(i + 1, count):
            if j == i or j == (i + 1) % count:
                continue

            if i == 0 and j == count - 1:
                continue

            c = points[j]
            d = points[(j + 1) % count]

            if segments_intersect(a, b, c, d):
                raise HTTPException(
                    status_code=400,
                    detail="La delimitación tiene líneas cruzadas. Corrige los vértices."
                )

    area = calculate_polygon_area(points)

    if area <= 0:
        raise HTTPException(
            status_code=400,
            detail="La delimitación no tiene una superficie válida."
        )

    return area


def get_image_dimensions(image_path):
    try:
        if image_path.suffix.lower() in [".tif", ".tiff"]:
            with rasterio.open(image_path) as dataset:
                return dataset.width, dataset.height

        with Image.open(image_path) as image:
            return image.size

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="No se pudo leer la imagen asociada."
        )


def validate_points_within_image(points, image_path):
    width, height = get_image_dimensions(image_path)

    for index, point in enumerate(points):
        if not (0 <= point.x <= width and 0 <= point.y <= height):
            raise HTTPException(
                status_code=400,
                detail=f"El vértice {index + 1} está fuera de los límites de la imagen."
            )


def calculate_real_area(points, image_path):
    if image_path.suffix.lower() not in [".tif", ".tiff"]:
        return {
            "area_m2": None,
            "area_hectares": None,
            "measurement_crs": None,
        }

    try:
        result = calculate_georeferenced_parcel_area(
            geotiff_path=image_path,
            pixel_points=[(point.x, point.y) for point in points],
        )

        return {
            "area_m2": result["area_m2"],
            "area_hectares": result["area_hectares"],
            "measurement_crs": result["crs"],
        }

    except Exception:
        logging.getLogger(__name__).exception("Error calculando area geografica")
        raise HTTPException(
            status_code=400,
            detail="No se pudo calcular el área geográfica de la parcela."
        )


def parcel_response(parcel):
    return {
        "id": parcel.id,
        "image_filename": parcel.image_filename,
        "name": parcel.name,
        "points": json.loads(parcel.points_json),
        "area_px2": parcel.area_px2,
        "area_m2": parcel.area_m2,
        "area_hectares": parcel.area_hectares,
        "measurement_crs": parcel.measurement_crs,
    }


@router.post("/", response_model=AgriculturalParcelResponse)
def create_parcel(
    request: AgriculturalParcelCreate,
    db: Session = Depends(get_db),
):
    filename = request.image_filename

    if Path(filename).name != filename:
        raise HTTPException(
            status_code=400,
            detail="Nombre de archivo no válido."
        )

    image_path = UPLOAD_DIR / filename

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="No se encontró la imagen asociada."
        )

    validate_points_within_image(request.points, image_path)

    area_px2 = validate_polygon(request.points)
    real_area = calculate_real_area(request.points, image_path)

    parcel = AgriculturalParcel(
        image_filename=filename,
        name=request.name.strip(),
        points_json=json.dumps(
            [point.model_dump() for point in request.points]
        ),
        area_px2=area_px2,
        area_m2=real_area["area_m2"],
        area_hectares=real_area["area_hectares"],
        measurement_crs=real_area["measurement_crs"],
    )

    db.add(parcel)
    db.commit()
    db.refresh(parcel)

    return parcel_response(parcel)


@router.get("/", response_model=list[AgriculturalParcelResponse])
def list_parcels(
    image_filename: str,
    db: Session = Depends(get_db),
):
    if Path(image_filename).name != image_filename:
        raise HTTPException(
            status_code=400,
            detail="Nombre de archivo no válido."
        )

    parcels = (
        db.query(AgriculturalParcel)
        .filter(AgriculturalParcel.image_filename == image_filename)
        .order_by(AgriculturalParcel.id.asc())
        .all()
    )

    return [parcel_response(parcel) for parcel in parcels]


@router.put("/{parcel_id}", response_model=AgriculturalParcelResponse)
def update_parcel(
    parcel_id: int,
    request: AgriculturalParcelUpdate,
    db: Session = Depends(get_db),
):
    parcel = (
        db.query(AgriculturalParcel)
        .filter(AgriculturalParcel.id == parcel_id)
        .first()
    )

    if not parcel:
        raise HTTPException(
            status_code=404,
            detail="No se encontró la parcela."
        )

    image_path = UPLOAD_DIR / parcel.image_filename

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="No se encontró la imagen asociada."
        )

    # Validar todo antes de modificar el registro.
    validate_points_within_image(request.points, image_path)

    area_px2 = validate_polygon(request.points)
    real_area = calculate_real_area(request.points, image_path)

    parcel.name = request.name.strip()
    parcel.points_json = json.dumps(
        [point.model_dump() for point in request.points]
    )
    parcel.area_px2 = area_px2
    parcel.area_m2 = real_area["area_m2"]
    parcel.area_hectares = real_area["area_hectares"]
    parcel.measurement_crs = real_area["measurement_crs"]

    db.commit()
    db.refresh(parcel)

    return parcel_response(parcel)


@router.delete("/{parcel_id}")
def delete_parcel(
    parcel_id: int,
    db: Session = Depends(get_db),
):
    parcel = (
        db.query(AgriculturalParcel)
        .filter(AgriculturalParcel.id == parcel_id)
        .first()
    )

    if not parcel:
        raise HTTPException(
            status_code=404,
            detail="No se encontró la parcela."
        )

    db.delete(parcel)
    db.commit()

    return {
        "success": True,
        "message": "Parcela eliminada correctamente.",
        "id": parcel_id,
    }
