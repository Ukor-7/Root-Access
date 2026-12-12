
from pathlib import Path
import hashlib
import os
import tempfile

from io import BytesIO

from PIL import Image, UnidentifiedImageError
import rasterio
from rasterio.errors import RasterioIOError


PROJECT_ROOT = Path(__file__).resolve().parents[3]

UPLOAD_DIR = (
    PROJECT_ROOT
    / "backend"
    / "data"
    / "agricultural_uploads"
)

MAX_IMAGE_SIZE = 20 * 1024 * 1024
MAX_GEOTIFF_SIZE = 2 * 1024 * 1024 * 1024
CHUNK_SIZE = 8 * 1024 * 1024

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
}


def save_agricultural_image(image_bytes: bytes) -> dict:
    if not image_bytes:
        raise ValueError("El archivo está vacío.")

    if len(image_bytes) > MAX_IMAGE_SIZE:
        raise ValueError("La imagen supera el límite de 20 MB.")

    try:
        image = Image.open(BytesIO(image_bytes))
        image.verify()

        image = Image.open(BytesIO(image_bytes))

    except (UnidentifiedImageError, OSError):
        raise ValueError("El archivo no es una imagen válida.")

    image_format = image.format

    if image_format not in ALLOWED_FORMATS:
        raise ValueError("Solo se permiten imágenes JPG y PNG.")

    width, height = image.size

    if width < 100 or height < 100:
        raise ValueError("La imagen tiene dimensiones demasiado pequeñas.")

    image_hash = hashlib.sha256(image_bytes).hexdigest()
    filename = f"{image_hash}{ALLOWED_FORMATS[image_format]}"

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    destination = UPLOAD_DIR / filename
    destination.write_bytes(image_bytes)

    return {
        "filename": filename,
        "image_path": f"/uploads/agricultural/{filename}",
        "width_px": width,
        "height_px": height,
        "format": image_format,
        "size_bytes": len(image_bytes),
    }


def save_agricultural_geotiff_stream(upload_file) -> dict:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    temporary_path = None
    file_hash = hashlib.sha256()
    total_size = 0

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=UPLOAD_DIR,
            prefix="upload_",
            suffix=".tmp",
            delete=False,
        ) as destination:

            temporary_path = Path(destination.name)

            while True:
                chunk = upload_file.file.read(CHUNK_SIZE)

                if not chunk:
                    break

                total_size += len(chunk)

                if total_size > MAX_GEOTIFF_SIZE:
                    raise ValueError(
                        "El GeoTIFF supera el límite de 2 GB."
                    )

                file_hash.update(chunk)
                destination.write(chunk)

        if total_size == 0:
            raise ValueError("El archivo GeoTIFF está vacío.")

        with rasterio.open(temporary_path) as dataset:

            if dataset.driver != "GTiff":
                raise ValueError("El archivo no es un GeoTIFF válido.")

            if dataset.crs is None:
                raise ValueError(
                    "El GeoTIFF no contiene un sistema de coordenadas."
                )

            if dataset.width < 100 or dataset.height < 100:
                raise ValueError(
                    "El GeoTIFF tiene dimensiones demasiado pequeñas."
                )

            if dataset.transform.is_identity:
                raise ValueError(
                    "El GeoTIFF no contiene una transformación geográfica válida."
                )

            bounds = dataset.bounds
            transform = dataset.transform

            metadata = {
                "width_px": dataset.width,
                "height_px": dataset.height,
                "band_count": dataset.count,
                "crs": dataset.crs.to_string(),
                "bounds": {
                    "left": bounds.left,
                    "bottom": bounds.bottom,
                    "right": bounds.right,
                    "top": bounds.top,
                },
                "pixel_size": {
                    "x": abs(transform.a),
                    "y": abs(transform.e),
                },
                "pixel_units": (
                    "degrees"
                    if dataset.crs.is_geographic
                    else "crs_units"
                ),
            }

        filename = f"{file_hash.hexdigest()}.tif"
        destination_path = UPLOAD_DIR / filename

        os.replace(temporary_path, destination_path)
        temporary_path = None

        return {
            "filename": filename,
            "image_path": f"/uploads/agricultural/{filename}",
            "format": "GTiff",
            "size_bytes": total_size,
            **metadata,
        }

    except RasterioIOError:
        raise ValueError(
            "No se pudo interpretar el archivo GeoTIFF."
        )

    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()
