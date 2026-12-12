
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class Point(BaseModel):
    """Coordenada de un punto del terreno en metros."""

    x: float
    y: float


class GeometryRequest(BaseModel):
    """Información geométrica enviada por el usuario."""

    shape_type: Literal["rectangle", "polygon"]

    # Dimensiones para terrenos rectangulares
    length: float | None = Field(default=None, gt=0)
    width: float | None = Field(default=None, gt=0)

    # Coordenadas para terrenos irregulares
    points: list[Point] | None = None

    @model_validator(mode="after")
    def validate_geometry(self):

        if self.shape_type == "rectangle":
            if self.length is None or self.width is None:
                raise ValueError(
                    "Un terreno rectangular necesita largo y ancho."
                )

        if self.shape_type == "polygon":
            if self.points is None or len(self.points) < 3:
                raise ValueError(
                    "Un terreno irregular necesita al menos 3 puntos."
                )

        return self


class GeometryResponse(BaseModel):
    """Resultado del análisis geométrico."""

    shape_type: str
    perimeter_m: float
    area_m2: float
    side_lengths: list[float]
