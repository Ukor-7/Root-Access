
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class MaterialCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    sku: str | None = Field(default=None, max_length=60)
    category: str | None = Field(default=None, max_length=80)
    unit: str = Field(min_length=1, max_length=30)

    description: str | None = None
    supplier_name: str | None = Field(default=None, max_length=150)

    unit_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    currency: str = Field(default="MXN", min_length=3, max_length=3)


class MaterialResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sku: str | None
    category: str | None
    unit: str
    description: str | None
    supplier_name: str | None
    unit_price: Decimal
    currency: str
    is_active: bool
    updated_at: datetime
