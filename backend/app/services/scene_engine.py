import math

from backend.app.schemas.scene import (
    SceneRequest,
    SceneObject,
)


EPSILON = 0.000001


def get_corners(obj: SceneObject):

    half_width = obj.size.width / 2
    half_depth = obj.size.depth / 2

    angle = math.radians(obj.rotation)

    cos_a = math.cos(angle)
    sin_a = math.sin(angle)

    corners = [
        (-half_width, -half_depth),
        (half_width, -half_depth),
        (half_width, half_depth),
        (-half_width, half_depth),
    ]

    return [
        (
            obj.position.x + x * cos_a - y * sin_a,
            obj.position.y + x * sin_a + y * cos_a,
        )
        for x, y in corners
    ]


def is_inside_terrain(corners, terrain):

    return all(
        -EPSILON <= x <= terrain.width + EPSILON
        and
        -EPSILON <= y <= terrain.depth + EPSILON
        for x, y in corners
    )


def get_axes(corners):

    axes = []

    for i in range(2):

        first = corners[i]
        second = corners[i + 1]

        dx = second[0] - first[0]
        dy = second[1] - first[1]

        length = math.hypot(dx, dy)

        axes.append(
            (-dy / length, dx / length)
        )

    return axes


def project_polygon(corners, axis):

    values = [
        x * axis[0] + y * axis[1]
        for x, y in corners
    ]

    return min(values), max(values)


def objects_overlap(first, second):

    axes = get_axes(first) + get_axes(second)

    for axis in axes:

        min_a, max_a = project_polygon(first, axis)
        min_b, max_b = project_polygon(second, axis)

        if (
            max_a <= min_b + EPSILON
            or
            max_b <= min_a + EPSILON
        ):
            return False

    return True


def generate_scene(request: SceneRequest):

    terrain = request.terrain

    errors = []
    ids = set()
    footprints = []

    for obj in request.objects:

        if obj.id in ids:

            errors.append(
                f"Identificador duplicado: {obj.id}"
            )

        ids.add(obj.id)

        corners = get_corners(obj)

        if not is_inside_terrain(corners, terrain):

            errors.append(
                f"{obj.name} esta fuera del terreno."
            )

        footprints.append((obj, corners))

    for i, (first, first_corners) in enumerate(
        footprints
    ):

        for second, second_corners in footprints[i + 1:]:

            if first.type == second.type == "path":
                continue

            if objects_overlap(
                first_corners,
                second_corners,
            ):

                errors.append(
                    f"{first.name} se superpone "
                    f"con {second.name}."
                )

    if errors:

        raise ValueError(
            " | ".join(errors)
        )

    terrain_area = terrain.width * terrain.depth

    construction_types = {
        "house",
        "building",
        "garage",
        "greenhouse",
    }

    construction_area = sum(
        obj.size.width * obj.size.depth
        for obj in request.objects
        if obj.type in construction_types
    )

    return {
        "version": "1.0",
        **request.model_dump(),
        "status": "preliminary",
        "dimensions_verified": False,
        "geometry_validated": True,
        "regulatory_validation": False,
        "summary": {
            "terrain_area_m2": round(
                terrain_area, 2
            ),
            "construction_footprint_m2": round(
                construction_area, 2
            ),
            "total_objects": len(
                request.objects
            ),
            "construction_percentage": round(
                construction_area
                / terrain_area * 100,
                2,
            ),
        },
        "warnings": [
            "Propuesta conceptual.",
            "Las dimensiones requieren confirmacion.",
            "No sustituye un plano arquitectonico "
            "o estructural certificado.",
        ],
    }