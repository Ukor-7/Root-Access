from types import SimpleNamespace

from backend.app.services.site_context import (
    current_site,
    confirmed_obstacles,
)
from backend.app.schemas.scene import (
    SceneRequest,
    Position,
)

from backend.app.services.scene_engine import (
    get_corners,
    is_inside_terrain,
    objects_overlap,
    generate_scene,
    EPSILON,
)


def _obstacle_entries():
    """Obstaculos confirmados del terreno como objetos ya colocados.
    Nunca se mueven: el layout solo reubica las construcciones nuevas."""
    entries = []
    for ob in confirmed_obstacles(current_site.get()):
        hx, hy = ob["width"] / 2, ob["depth"] / 2
        corners = [
            (ob["x"] - hx, ob["y"] - hy),
            (ob["x"] + hx, ob["y"] - hy),
            (ob["x"] + hx, ob["y"] + hy),
            (ob["x"] - hx, ob["y"] + hy),
        ]
        entries.append(
            (SimpleNamespace(type="existing", name=ob["name"]), corners)
        )
    return entries


def _collides_with_obstacles(request: SceneRequest, obstacles) -> bool:
    return any(
        objects_overlap(get_corners(obj), corners)
        for obj in request.objects
        for _, corners in obstacles
    )


def _try_scene_layout(request: SceneRequest):

    terrain = request.terrain

    ids = [obj.id for obj in request.objects]

    if len(ids) != len(set(ids)):
        raise ValueError(
            "La escena contiene identificadores duplicados."
        )

    obstacles = _obstacle_entries()

    # Si la escena ya es valida, no modificarla.
    try:
        generate_scene(request)
        if not _collides_with_obstacles(request, obstacles):
            return request
    except ValueError:
        pass

    placed = list(obstacles)
    resolved = {}

    # Colocar primero los objetos de mayor superficie.
    ordered = sorted(
        request.objects,
        key=lambda obj: (
            obj.size.width * obj.size.depth
        ),
        reverse=True,
    )

    for obj in ordered:

        corners = get_corners(obj)

        half_x = max(
            abs(x - obj.position.x)
            for x, y in corners
        )

        half_y = max(
            abs(y - obj.position.y)
            for x, y in corners
        )

        min_x = half_x
        max_x = terrain.width - half_x

        min_y = half_y
        max_y = terrain.depth - half_y

        if (
            min_x > max_x + EPSILON
            or min_y > max_y + EPSILON
        ):
            raise ValueError(
                f"{obj.name} no cabe en el terreno."
            )

        max_x = max(min_x, max_x)
        max_y = max(min_y, max_y)

        preferred_x = max(
            min_x,
            min(obj.position.x, max_x),
        )

        preferred_y = max(
            min_y,
            min(obj.position.y, max_y),
        )

        xs = {
            min_x,
            max_x,
            preferred_x,
        }

        ys = {
            min_y,
            max_y,
            preferred_y,
        }

        # Buscar posiciones junto a objetos existentes.
        for other, other_corners in placed:

            left = min(x for x, y in other_corners)
            right = max(x for x, y in other_corners)

            top = min(y for x, y in other_corners)
            bottom = max(y for x, y in other_corners)

            xs.update({
                left - half_x,
                right + half_x,
            })

            ys.update({
                top - half_y,
                bottom + half_y,
            })

        candidates = [
            (x, y)
            for x in xs
            for y in ys
            if min_x <= x <= max_x
            and min_y <= y <= max_y
        ]

        # Priorizar la posicion propuesta por la IA.
        candidates.sort(
            key=lambda p: (
                (p[0] - preferred_x) ** 2
                + (p[1] - preferred_y) ** 2,
                p[1],
                p[0],
            )
        )

        selected = None

        for x, y in candidates:

            candidate = obj.model_copy(
                update={
                    "position": Position(x=x, y=y)
                }
            )

            candidate_corners = get_corners(candidate)

            if not is_inside_terrain(
                candidate_corners,
                terrain,
            ):
                continue

            collision = any(
                objects_overlap(
                    candidate_corners,
                    other_corners,
                )
                for other, other_corners in placed
                if not (
                    candidate.type
                    == other.type
                    == "path"
                )
            )

            if collision:
                continue

            selected = candidate

            placed.append(
                (candidate, candidate_corners)
            )

            resolved[obj.id] = candidate

            break

        if selected is None:
            raise ValueError(
                "No se encontro una posicion valida "
                f"para {obj.name}."
            )

    optimized = SceneRequest(
        terrain=terrain,
        objects=[
            resolved[obj.id]
            for obj in request.objects
        ],
    )

    # Validacion final obligatoria.
    generate_scene(optimized)

    return optimized

def optimize_scene_layout(request: SceneRequest):

    # Primer intento: conservar las posiciones
    # propuestas originalmente por la IA.
    try:
        return _try_scene_layout(request)
    except ValueError:
        pass

    # Intentos alternativos de distribucion.
    strategies = [
        (0, 0),
        (1, 0),
        (0, 1),
        (1, 1),
        (0.5, 0),
        (0.5, 1),
        (0, 0.5),
        (1, 0.5),
    ]

    for x_factor, y_factor in strategies:

        alternative = SceneRequest(
            terrain=request.terrain,
            objects=[
                obj.model_copy(
                    update={
                        "position": Position(
                            x=request.terrain.width * x_factor,
                            y=request.terrain.depth * y_factor,
                        )
                    }
                )
                for obj in request.objects
            ],
        )

        try:
            optimized = _try_scene_layout(alternative)

            generate_scene(optimized)

            return optimized

        except ValueError:
            continue

    raise ValueError(
        "No se encontro una distribucion valida "
        "con las dimensiones propuestas."
    )