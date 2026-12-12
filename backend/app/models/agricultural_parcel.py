
from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    Integer,
    String,
    Text,
    Float,
)

from backend.app.core.database import Base


class AgriculturalParcel(Base):
    __tablename__ = "agricultural_parcels"

    id = Column(Integer, primary_key=True, index=True)

    image_filename = Column(String(255), nullable=False, index=True)
    name = Column(String(150), nullable=False)

    # Coordenadas de los vértices en formato JSON
    points_json = Column(Text, nullable=False)

    # Superficie relativa de la imagen
    area_px2 = Column(Integer, nullable=False)

    # Mediciones geográficas reales
    area_m2 = Column(Float, nullable=True)
    area_hectares = Column(Float, nullable=True)
    measurement_crs = Column(String(30), nullable=True)

    created_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow
    )
