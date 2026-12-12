
from typing import Literal

from pydantic import BaseModel, Field


class MaterialRequest(BaseModel):
    length: float = Field(gt=0)
    width: float = Field(gt=0)

    fence_height: float = Field(gt=0, le=10)
    post_spacing: float = Field(gt=0, le=10)

    material_type: Literal["mesh", "wood", "stone"]
