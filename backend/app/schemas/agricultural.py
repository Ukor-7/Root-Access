
from pydantic import BaseModel, Field


class AgriculturalPoint(BaseModel):
    x: float = Field(ge=0)
    y: float = Field(ge=0)


class AgriculturalParcelCreate(BaseModel):
    image_filename: str = Field(min_length=1, max_length=255)
    name: str = Field(min_length=1, max_length=150)
    points: list[AgriculturalPoint] = Field(min_length=3)


class AgriculturalParcelUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    points: list[AgriculturalPoint] = Field(min_length=3)


class AgriculturalParcelResponse(BaseModel):
    id: int
    image_filename: str
    name: str
    points: list[AgriculturalPoint]
    area_px2: int

    # Mediciones geográficas; pueden no estar disponibles
    area_m2: float | None = None
    area_hectares: float | None = None
    measurement_crs: str | None = None
