
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class FenceQuoteRequest(BaseModel):
    length: float = Field(gt=0)
    width: float = Field(gt=0)
    fence_height: float = Field(gt=0, le=10)
    post_spacing: float = Field(gt=0, le=10)

    material_type: Literal["mesh", "wood", "stone"]

    # Identificadores de los materiales registrados en el catálogo
    post_material_id: int | None = Field(default=None, gt=0)
    mesh_material_id: int | None = Field(default=None, gt=0)
    wood_material_id: int | None = Field(default=None, gt=0)
    stone_material_id: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_material_selection(self):
        if self.material_type in ["mesh", "wood"]:
            if self.post_material_id is None:
                raise ValueError(
                    "Debes seleccionar el material para los postes."
                )

        if self.material_type == "mesh":
            if self.mesh_material_id is None:
                raise ValueError(
                    "Debes seleccionar la malla del catálogo."
                )

        elif self.material_type == "wood":
            if self.wood_material_id is None:
                raise ValueError(
                    "Debes seleccionar la madera del catálogo."
                )

        elif self.material_type == "stone":
            if self.stone_material_id is None:
                raise ValueError(
                    "Debes seleccionar la piedra del catálogo."
                )

        return self
