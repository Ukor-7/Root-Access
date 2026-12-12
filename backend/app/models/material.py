
from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Integer,
    Numeric,
    String,
    Text,
)

from backend.app.core.database import Base


class Material(Base):
    __tablename__ = "materials"

    id = Column(Integer, primary_key=True, index=True)

    # Identificación del material
    name = Column(String(150), nullable=False, index=True)
    sku = Column(String(60), nullable=True, unique=True)

    # Clasificación y unidad de compra
    category = Column(String(80), nullable=True)
    unit = Column(String(30), nullable=False)

    # Información comercial
    description = Column(Text, nullable=True)
    supplier_name = Column(String(150), nullable=True)
    unit_price = Column(Numeric(12, 2), nullable=False, default=0)
    currency = Column(String(3), nullable=False, default="MXN")

    # Control del catálogo
    is_active = Column(Boolean, nullable=False, default=True)
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
