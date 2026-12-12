from fastapi import APIRouter, HTTPException

from backend.app.schemas.scene import SceneRequest

from backend.app.services.scene_engine import (
    generate_scene,
)


router = APIRouter(
    prefix="/api/scene",
    tags=["Moon Scene Engine"],
)


@router.post("/validate")
def validate_scene(request: SceneRequest):

    try:

        scene = generate_scene(request)

        return {
            "success": True,
            "scene": scene,
        }

    except ValueError as error:

        raise HTTPException(
            status_code=422,
            detail=str(error),
        )