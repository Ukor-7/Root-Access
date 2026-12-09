
from fastapi import FastAPI

app = FastAPI(
    title="ROOT ACCESS API",
    description="Plataforma base para nuestro proyecto Deskathon",
    version="1.0.0"
)

@app.get("/")
def inicio():
    return {
        "equipo": "ROOT ACCESS",
        "estado": "Operativo",
        "mensaje": "Forjados por el conocimiento."
    }

@app.get("/health")
def health():
    return {"status": "online"}
