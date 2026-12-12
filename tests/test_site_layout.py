from backend.app.ai.tool_registry import tool_registry
from backend.app.schemas.scene import SceneRequest
from backend.app.schemas.site import SiteContext
from backend.app.services.scene_engine import get_corners, objects_overlap
from backend.app.services.site_context import confirmed_obstacles, current_site


def _site(confirmed=True, dims=True):
    return SiteContext(
        terrain_width=20 if dims else None, terrain_depth=20 if dims else None,
        dimensions_confirmed=dims,
        elements=[{"kind": "tree", "label": "Arbol", "x": 0.5, "y": 0.5,
                   "width": 0.2, "depth": 0.2, "confirmed": confirmed},
                  {"kind": "fence", "label": "Cerca", "side": "left", "x": 0, "y": 0.5,
                   "width": 0, "depth": 1, "confirmed": True}],
    )


def _scene():
    return SceneRequest.model_validate({
        "terrain": {"width": 20, "depth": 20},
        "objects": [{"id": "casa", "type": "house", "name": "Casa",
                     "position": {"x": 10, "y": 10}, "size": {"width": 6, "depth": 6}}],
    })


def test_only_confirmed_obstacles_with_confirmed_dimensions():
    assert len(confirmed_obstacles(_site())) == 1          # la cerca no es obstaculo
    assert confirmed_obstacles(_site(confirmed=False)) == []
    assert confirmed_obstacles(_site(dims=False)) == []


def test_layout_moves_new_building_off_confirmed_obstacle():
    token = current_site.set(_site())
    try:
        scene = tool_registry._generate_scene(_scene())
    finally:
        current_site.reset(token)
    obstacle = scene["existing_obstacles"][0]
    assert (obstacle["x"], obstacle["y"]) == (10, 10)      # el existente no se mueve
    house = scene["objects"][0]
    req = _scene().objects[0].model_copy(update={"position": type(_scene().objects[0].position)(**house["position"])})
    hx, hy = obstacle["width"] / 2, obstacle["depth"] / 2
    corners = [(10 - hx, 10 - hy), (10 + hx, 10 - hy), (10 + hx, 10 + hy), (10 - hx, 10 + hy)]
    assert not objects_overlap(get_corners(req), corners)
    assert scene["layout_optimized"] is True


def test_without_site_scene_is_unchanged():
    scene = tool_registry._generate_scene(_scene())
    assert scene["objects"][0]["position"] == {"x": 10, "y": 10}
    assert scene["existing_obstacles"] == []
