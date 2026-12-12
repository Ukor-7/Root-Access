
import math
import unicodedata
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy.orm import Session

from backend.app.models.material import Material
from backend.app.schemas.quotation import FenceQuoteRequest


def normalize_unit(unit: str) -> str:
    """Normaliza nombres de unidades para compararlas."""
    value = unicodedata.normalize("NFKD", unit.strip().lower())
    value = "".join(
        char for char in value
        if not unicodedata.combining(char)
    )
    value = value.replace("²", "2").replace("³", "3")
    value = " ".join(value.split())

    aliases = {
        "pieza": "pieza",
        "piezas": "pieza",
        "pza": "pieza",
        "pzas": "pieza",
        "unidad": "pieza",
        "unidades": "pieza",

        "m": "metro_lineal",
        "ml": "metro_lineal",
        "metro": "metro_lineal",
        "metros": "metro_lineal",
        "metro lineal": "metro_lineal",
        "metros lineales": "metro_lineal",

        "m3": "metro_cubico",
        "metro cubico": "metro_cubico",
        "metros cubicos": "metro_cubico",
    }

    return aliases.get(value, value)


def money(value: Decimal) -> Decimal:
    return value.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )


def get_material(
    db: Session,
    material_id: int,
    expected_unit: str,
) -> Material:
    material = db.query(Material).filter(
        Material.id == material_id
    ).first()

    if material is None:
        raise ValueError(
            f"No existe el material con ID {material_id}."
        )

    if not material.is_active:
        raise ValueError(
            f"El material '{material.name}' está inactivo."
        )

    actual_unit = normalize_unit(material.unit)

    if actual_unit != expected_unit:
        raise ValueError(
            f"El material '{material.name}' utiliza la unidad "
            f"'{material.unit}', pero el cálculo necesita "
            f"'{expected_unit}'."
        )

    return material


def build_quote_line(
    material: Material,
    quantity: float,
    calculation_unit: str,
) -> dict:
    quantity_decimal = Decimal(str(quantity))
    unit_price = Decimal(str(material.unit_price))

    subtotal = money(quantity_decimal * unit_price)

    return {
        "material_id": material.id,
        "material": material.name,
        "sku": material.sku,
        "supplier": material.supplier_name,
        "quantity": float(quantity_decimal),
        "unit": calculation_unit,
        "unit_price": money(unit_price),
        "currency": material.currency,
        "subtotal": subtotal,
    }


def generate_fence_quote(
    db: Session,
    request: FenceQuoteRequest,
) -> dict:
    perimeter = 2 * (request.length + request.width)

    lines = []

    # Postes: únicamente para cercados de malla o madera.
    if request.material_type in ["mesh", "wood"]:
        length_segments = math.ceil(
            request.length / request.post_spacing
        )
        width_segments = math.ceil(
            request.width / request.post_spacing
        )

        post_count = (
            2 * length_segments +
            2 * width_segments
        )

        post_material = get_material(
            db,
            request.post_material_id,
            "pieza",
        )

        lines.append(
            build_quote_line(
                post_material,
                post_count,
                "pieza",
            )
        )

    # Malla: metros lineales de perímetro.
    if request.material_type == "mesh":
        mesh_material = get_material(
            db,
            request.mesh_material_id,
            "metro_lineal",
        )

        lines.append(
            build_quote_line(
                mesh_material,
                perimeter,
                "metro_lineal",
            )
        )

    # Madera: cinco filas de tablas por cada lado.
    elif request.material_type == "wood":
        wood_rows = 5
        wood_quantity = perimeter * wood_rows

        wood_material = get_material(
            db,
            request.wood_material_id,
            "metro_lineal",
        )

        lines.append(
            build_quote_line(
                wood_material,
                wood_quantity,
                "metro_lineal",
            )
        )

    # Piedra: volumen estimado de un muro perimetral.
    elif request.material_type == "stone":
        wall_thickness = 0.25
        stone_volume = (
            perimeter *
            request.fence_height *
            wall_thickness
        )

        stone_material = get_material(
            db,
            request.stone_material_id,
            "metro_cubico",
        )

        lines.append(
            build_quote_line(
                stone_material,
                round(stone_volume, 2),
                "metro_cubico",
            )
        )

    total = money(
        sum(
            (line["subtotal"] for line in lines),
            Decimal("0.00"),
        )
    )

    return {
        "project": "Cercado perimetral",
        "material_type": request.material_type,
        "length_m": request.length,
        "width_m": request.width,
        "perimeter_m": round(perimeter, 2),
        "fence_height_m": request.fence_height,
        "items": lines,
        "total": total,
        "currency": lines[0]["currency"],
        "observations": [
            "Cotización preliminar basada en los precios del catálogo.",
            "No incluye desperdicio, mano de obra, transporte ni impuestos.",
            "No contempla portones ni descuentos por accesos.",
            "Las cantidades deben validarse con las condiciones reales del terreno.",
        ],
    }
