
import math

from backend.app.schemas.geometry import (
    GeometryRequest,
    GeometryResponse,
)


def calculate_geometry(
    geometry: GeometryRequest,
) -> GeometryResponse:
    """
    Calcula perímetro, área y longitud de los lados
    de un terreno rectangular o irregular.
    """

    if geometry.shape_type == "rectangle":
        length = geometry.length
        width = geometry.width

        perimeter = 2 * (length + width)
        area = length * width

        side_lengths = [
            length,
            width,
            length,
            width,
        ]

    elif geometry.shape_type == "polygon":
        points = geometry.points

        side_lengths = []

        # Calculamos la distancia entre cada vértice.
        # El último punto se conecta automáticamente
        # con el primero para cerrar el terreno.
        for index in range(len(points)):
            current = points[index]
            following = points[(index + 1) % len(points)]

            distance = math.hypot(
                following.x - current.x,
                following.y - current.y,
            )

            side_lengths.append(distance)

        perimeter = sum(side_lengths)

        # Fórmula del área de Gauss (Shoelace).
        area = 0.0

        for index in range(len(points)):
            current = points[index]
            following = points[(index + 1) % len(points)]

            area += (
                current.x * following.y
                - following.x * current.y
            )

        area = abs(area) / 2

    else:
        raise ValueError("Tipo de terreno no compatible.")

    return GeometryResponse(
        shape_type=geometry.shape_type,
        perimeter_m=round(perimeter, 2),
        area_m2=round(area, 2),
        side_lengths=[
            round(side, 2)
            for side in side_lengths
        ],
    )
