
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker


# Ubicación de la base de datos
PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATABASE_DIR = PROJECT_ROOT / "backend" / "data"
DATABASE_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_PATH = DATABASE_DIR / "root_access.db"

# Conexión SQLite
DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)

# Sesiones para consultar y guardar información
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

# Clase base para los modelos de la base de datos
Base = declarative_base()


def get_db():
    """Proporciona una sesión de base de datos por petición."""

    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()
