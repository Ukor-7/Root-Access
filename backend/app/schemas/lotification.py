from pydantic import BaseModel, ConfigDict, Field, model_validator


class LotificationRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )

    length: float = Field(gt=0, le=100000)
    width: float = Field(gt=0, le=100000)

    lot_width: float = Field(ge=1, le=1000)
    lot_depth: float = Field(ge=1, le=1000)

    road_width: float = Field(gt=0, le=1000)

    @model_validator(mode="after")
    def validate_layout(self):

        if self.road_width >= self.width:
            raise ValueError(
                "La vialidad supera el ancho disponible."
            )

        if self.lot_width > self.length:
            raise ValueError(
                "El frente del lote supera el largo del terreno."
            )

        if self.lot_depth * 2 + self.road_width > self.width:
            raise ValueError(
                "No hay espacio para dos filas de lotes y una vialidad."
            )

        if int(self.length / self.lot_width) * 2 > 5000:
            raise ValueError(
                "El proyecto supera el limite de 5000 lotes."
            )

        return self
