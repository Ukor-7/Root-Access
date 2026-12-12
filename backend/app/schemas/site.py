from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SiteKind = Literal[
    "fence", "wall", "tree", "vegetation", "access",
    "building", "obstacle", "ground",
]
SiteSide = Literal["left", "right", "back", "front", "center", "unknown"]


class SiteElement(BaseModel):
    """Elemento EXISTENTE del terreno. Coordenadas normalizadas 0-1 en
    planta: x de izquierda a derecha, y del frente (acceso) al fondo."""

    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)

    kind: SiteKind
    label: str = Field(default="", max_length=80)
    material: str = Field(default="", max_length=60)
    color: str = Field(default="#888888", pattern=r"^#[0-9a-fA-F]{6}$")
    side: SiteSide = "unknown"
    x: float = Field(default=0.5, ge=0, le=1)
    y: float = Field(default=0.5, ge=0, le=1)
    width: float = Field(default=0.1, ge=0, le=1)
    depth: float = Field(default=0.1, ge=0, le=1)
    confirmed: bool = False


class SiteContext(BaseModel):

    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)

    photo_type: Literal["aerial", "ground", "unknown"] = "unknown"
    terrain_shape: str = Field(default="", max_length=120)
    ground_color: str = Field(default="#8a8a5c", pattern=r"^#[0-9a-fA-F]{6}$")
    terrain_width: float | None = Field(default=None, gt=1, le=500)
    terrain_depth: float | None = Field(default=None, gt=1, le=500)
    dimensions_confirmed: bool = False
    elements: list[SiteElement] = Field(default_factory=list, max_length=40)
