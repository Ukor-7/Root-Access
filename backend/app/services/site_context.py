"""Contexto del terreno fotografiado durante una ejecucion de proyecto.

Se usa una ContextVar para que Moon Smart Layout conozca los obstaculos
confirmados sin cambiar la firma del orquestador ni de las herramientas.
"""

from contextvars import ContextVar

from backend.app.schemas.site import SiteContext

OBSTACLE_KINDS = {"tree", "building", "obstacle", "vegetation"}
# Igual que siteScene.js (frontend) para que lo dibujado coincida.
MIN_SIZE = {"tree": 1.5, "vegetation": 1, "building": 2, "obstacle": 0.8}

current_site: ContextVar[SiteContext | None] = ContextVar(
    "moon_current_site", default=None
)


def confirmed_obstacles(site: SiteContext | None) -> list[dict]:
    """Rectangulos (metros, centro) de obstaculos confirmados.

    Solo se generan si el usuario confirmo las dimensiones del terreno y
    la ubicacion del elemento. Nunca se deducen medidas de la foto sin
    esa confirmacion.
    """
    if (
        site is None
        or not site.dimensions_confirmed
        or not site.terrain_width
        or not site.terrain_depth
    ):
        return []

    W, D = site.terrain_width, site.terrain_depth
    obstacles = []

    for i, el in enumerate(site.elements):
        if not el.confirmed or el.kind not in OBSTACLE_KINDS:
            continue

        minimum = MIN_SIZE.get(el.kind, 1)
        width = min(W, max(minimum, el.width * W))
        depth = min(D, max(minimum, el.depth * D))
        # Misma convencion que los visores: y normalizada 0 = frente
        # (acceso, abajo en planta), 1 = fondo (arriba en planta).
        x = min(W - width / 2, max(width / 2, el.x * W))
        y = min(D - depth / 2, max(depth / 2, (1 - el.y) * D))

        obstacles.append({
            "id": f"existing_{i}",
            "name": el.label or el.kind,
            "x": round(x, 3),
            "y": round(y, 3),
            "width": round(width, 3),
            "depth": round(depth, 3),
        })

    return obstacles
