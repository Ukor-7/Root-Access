
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="ROOT ACCESS API",
    description="Plataforma base para nuestro proyecto Deskathon",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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
