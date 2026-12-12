
import math


def calculate_fence_materials(
    length: float,
    width: float,
    fence_height: float,
    post_spacing: float,
    material_type: str,
):
    if length <= 0 or width <= 0:
        raise ValueError("Las dimensiones deben ser mayores que cero.")

    if fence_height <= 0 or post_spacing <= 0:
        raise ValueError("La altura y separación deben ser mayores que cero.")

    if material_type not in ["mesh", "wood", "stone"]:
        raise ValueError("Material no compatible.")

    # Perímetro del terreno
    perimeter = 2 * (length + width)

    # Número de intervalos por cada lado
    length_segments = math.ceil(length / post_spacing)
    width_segments = math.ceil(width / post_spacing)

    # Se comparten los postes de las esquinas
    post_count = (
        2 * length_segments
        + 2 * width_segments
    )

    result = {
        "material_type": material_type,
        "perimeter_m": round(perimeter, 2),
        "fence_height_m": fence_height,
        "post_spacing_m": post_spacing,
        "post_count": post_count,
    }

    if material_type == "mesh":
        result["mesh_length_m"] = round(perimeter, 2)

    elif material_type == "wood":
        board_rows = 5

        result["board_rows"] = board_rows
        result["wood_length_m"] = round(
            perimeter * board_rows,
            2,
        )

    elif material_type == "stone":
        wall_thickness = 0.25

        result["wall_thickness_m"] = wall_thickness
        result["stone_volume_m3"] = round(
            perimeter * fence_height * wall_thickness,
            2,
        )

    return result
