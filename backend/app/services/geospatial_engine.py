
import math
from pathlib import Path

import rasterio
from pyproj import Transformer


TARGET_CRS = "EPSG:6372"


def transform_coordinates(longitude: float, latitude: float) -> dict:
    transformer = Transformer.from_crs(
        "EPSG:6365",
        TARGET_CRS,
        always_xy=True,
    )

    x, y = transformer.transform(longitude, latitude)

    return {
        "source_crs": "EPSG:6365",
        "target_crs": TARGET_CRS,
        "x_m": round(x, 3),
        "y_m": round(y, 3),
    }


def calculate_polygon_area(points: list[tuple[float, float]]) -> float:
    area = 0.0

    for index in range(len(points)):
        x1, y1 = points[index]
        x2, y2 = points[(index + 1) % len(points)]
        area += x1 * y2 - x2 * y1

    return abs(area) / 2


def analyze_geotiff(geotiff_path: str | Path) -> dict:
    with rasterio.open(geotiff_path) as dataset:
        if dataset.crs is None:
            raise ValueError("El GeoTIFF no tiene un sistema de coordenadas.")

        if dataset.width < 2 or dataset.height < 2:
            raise ValueError("El GeoTIFF tiene dimensiones insuficientes.")

        transformer = Transformer.from_crs(
            dataset.crs,
            TARGET_CRS,
            always_xy=True,
        )

        # Esquinas exteriores reales del raster.
        pixel_corners = [
            (0, 0),
            (dataset.width, 0),
            (dataset.width, dataset.height),
            (0, dataset.height),
        ]

        geographic_corners = [
            dataset.transform * point
            for point in pixel_corners
        ]

        projected_corners = [
            transformer.transform(x, y)
            for x, y in geographic_corners
        ]

        # Superficie de cobertura en metros cuadrados.
        area_m2 = calculate_polygon_area(projected_corners)

        # Resolución local en el centro de la imagen.
        center_col = dataset.width / 2
        center_row = dataset.height / 2

        pixel_center = dataset.transform * (
            center_col,
            center_row,
        )

        pixel_right = dataset.transform * (
            center_col + 1,
            center_row,
        )

        pixel_down = dataset.transform * (
            center_col,
            center_row + 1,
        )

        center_m = transformer.transform(*pixel_center)
        right_m = transformer.transform(*pixel_right)
        down_m = transformer.transform(*pixel_down)

        resolution_x = math.dist(center_m, right_m)
        resolution_y = math.dist(center_m, down_m)

        return {
            "source_crs": dataset.crs.to_string(),
            "target_crs": TARGET_CRS,
            "width_px": dataset.width,
            "height_px": dataset.height,
            "area_m2": round(area_m2, 2),
            "area_hectares": round(area_m2 / 10000, 4),
            "resolution_m_per_pixel": {
                "x": round(resolution_x, 4),
                "y": round(resolution_y, 4),
            },
            "projected_corners_m": [
                {
                    "x": round(x, 3),
                    "y": round(y, 3),
                }
                for x, y in projected_corners
            ],
        }


def calculate_georeferenced_parcel_area(
    geotiff_path: str | Path,
    pixel_points: list[tuple[float, float]],
) -> dict:
    if len(pixel_points) < 3:
        raise ValueError("La parcela necesita al menos 3 puntos.")

    with rasterio.open(geotiff_path) as dataset:
        if dataset.crs is None:
            raise ValueError("El GeoTIFF no tiene CRS.")

        transformer = Transformer.from_crs(
            dataset.crs,
            TARGET_CRS,
            always_xy=True,
        )

        projected_points = []

        for pixel_x, pixel_y in pixel_points:
            if not (0 <= pixel_x <= dataset.width):
                raise ValueError("Un punto excede el ancho de la imagen.")

            if not (0 <= pixel_y <= dataset.height):
                raise ValueError("Un punto excede el alto de la imagen.")

            map_x, map_y = dataset.transform * (pixel_x, pixel_y)

            x_m, y_m = transformer.transform(map_x, map_y)

            projected_points.append((x_m, y_m))

        area_m2 = calculate_polygon_area(projected_points)

        if area_m2 <= 0:
            raise ValueError("La parcela tiene una superficie inválida.")

        return {
            "area_m2": round(area_m2, 2),
            "area_hectares": round(area_m2 / 10000, 4),
            "crs": TARGET_CRS,
            "measurement_unit": "meters",
            "vertex_count": len(projected_points),
        }
