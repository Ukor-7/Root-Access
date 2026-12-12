
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.app.core.database import get_db
from backend.app.models.material import Material
from backend.app.schemas.material_catalog import (
    MaterialCreate,
    MaterialResponse,
)

from io import BytesIO
from decimal import Decimal, InvalidOperation

from fastapi import File, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook



router = APIRouter(
    prefix="/api/catalog/materials",
    tags=["Material Catalog"],
)


@router.post(
    "",
    response_model=MaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_material(
    material_data: MaterialCreate,
    db: Session = Depends(get_db),
):
    material = Material(**material_data.model_dump())

    db.add(material)

    try:
        db.commit()
        db.refresh(material)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El SKU ya está registrado.",
        )

    return material


@router.get("", response_model=list[MaterialResponse])
def list_materials(
    db: Session = Depends(get_db),
):
    return (
        db.query(Material)
        .order_by(Material.name.asc())
        .all()
    )

@router.get("/template")
def download_material_template():
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Materiales"

    headers = [
        "name",
        "sku",
        "category",
        "unit",
        "description",
        "supplier_name",
        "unit_price",
        "currency",
    ]

    sheet.append(headers)

    # Ejemplo para orientar al usuario
    sheet.append([
        "Malla galvanizada",
        "MALLA-001",
        "Cercados",
        "metro",
        "Malla galvanizada para cercado",
        "Proveedor de ejemplo",
        125.50,
        "MXN",
    ])

    output = BytesIO()
    workbook.save(output)
    output.seek(0)

    return StreamingResponse(
        output,
        media_type=(
            "application/vnd.openxmlformats-officedocument."
            "spreadsheetml.sheet"
        ),
        headers={
            "Content-Disposition":
                'attachment; filename="plantilla_materiales.xlsx"'
        },
    )


@router.post("/import")
async def import_materials(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=400,
            detail="Debes cargar un archivo Excel .xlsx.",
        )

    # Lectura acotada: maximo 5 MB + 1 byte en memoria.
    content = await file.read(5 * 1024 * 1024 + 1)

    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="El archivo no debe superar los 5 MB.",
        )

    try:
        workbook = load_workbook(
            BytesIO(content),
            read_only=True,
            data_only=True,
        )
        sheet = workbook.active
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="No se pudo leer el archivo Excel.",
        )

    rows = list(sheet.iter_rows(values_only=True))
    workbook.close()

    if not rows:
        raise HTTPException(
            status_code=400,
            detail="El archivo está vacío.",
        )

    headers = [
        str(value).strip().lower() if value is not None else ""
        for value in rows[0]
    ]

    required_columns = {
        "name",
        "unit",
        "unit_price",
    }

    missing = required_columns - set(headers)

    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Faltan columnas obligatorias: {', '.join(sorted(missing))}",
        )

    column_index = {
        name: index
        for index, name in enumerate(headers)
    }

    imported = []
    errors = []
    seen_skus = set()

    for row_number, row in enumerate(rows[1:], start=2):
        if not row or all(value is None for value in row):
            continue

        def get_value(column):
            index = column_index.get(column)

            if index is None or index >= len(row):
                return None

            return row[index]

        name = get_value("name")
        unit = get_value("unit")
        raw_price = get_value("unit_price")
        sku = get_value("sku")

        name = str(name).strip() if name is not None else ""
        unit = str(unit).strip() if unit is not None else ""
        sku = str(sku).strip() if sku is not None else ""

        if not name or not unit or raw_price is None:
            errors.append(
                f"Fila {row_number}: nombre, unidad y precio son obligatorios."
            )
            continue

        try:
            price = Decimal(str(raw_price))
            if not price.is_finite() or price < 0:
                raise InvalidOperation
            price = price.quantize(Decimal("0.01"))
        except (InvalidOperation, ValueError):
            errors.append(
                f"Fila {row_number}: el precio no es válido."
            )
            continue

        if sku:
            if sku in seen_skus:
                errors.append(
                    f"Fila {row_number}: SKU repetido en el archivo ({sku})."
                )
                continue

            seen_skus.add(sku)

            existing = (
                db.query(Material)
                .filter(Material.sku == sku)
                .first()
            )

            if existing:
                errors.append(
                    f"Fila {row_number}: el SKU {sku} ya existe en el catálogo."
                )
                continue

        imported.append(
            Material(
                name=name,
                sku=sku or None,
                category=get_value("category"),
                unit=unit,
                description=get_value("description"),
                supplier_name=get_value("supplier_name"),
                unit_price=price,
                currency=str(get_value("currency") or "MXN").strip().upper(),
            )
        )

    if errors:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "No se importó ningún material. Corrige los errores.",
                "errors": errors,
            },
        )

    if not imported:
        raise HTTPException(
            status_code=400,
            detail="No se encontraron materiales para importar.",
        )

    try:
        db.add_all(imported)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Ocurrió un error al guardar los materiales.",
        )

    return {
        "message": "Importación completada.",
        "imported_count": len(imported),
    }

