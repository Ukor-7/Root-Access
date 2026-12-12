from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class SceneBase(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )


class Position(SceneBase):

    x: float = Field(ge=0, le=500)
    y: float = Field(ge=0, le=500)


class ObjectSize(SceneBase):

    width: float = Field(ge=0.5, le=500)
    depth: float = Field(ge=0.5, le=500)


class SceneTerrain(SceneBase):

    name: str = Field(
        default="Terreno",
        max_length=100,
    )

    width: float = Field(ge=2, le=500)
    depth: float = Field(ge=2, le=500)

    units: Literal["m"] = "m"


class SceneObject(SceneBase):

    id: str = Field(
        min_length=1,
        max_length=60,
    )

    type: Literal[
        "house",
        "building",
        "garage",
        "pool",
        "garden",
        "path",
        "crop",
        "greenhouse",
        "corral",
    ]

    name: str = Field(
        min_length=1,
        max_length=100,
    )

    position: Position
    size: ObjectSize

    height: float = Field(
        default=3,
        gt=0,
        le=60,
    )

    levels: int = Field(
        default=1,
        ge=1,
        le=20,
    )

    rotation: float = Field(
        default=0,
        ge=0,
        lt=360,
    )


class SceneRequest(SceneBase):

    terrain: SceneTerrain

    objects: list[SceneObject] = Field(
        min_length=1,
        max_length=20,
    )